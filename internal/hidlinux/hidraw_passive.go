//go:build linux

// Package hidlinux: HidrawBackend implements the passive status transport
// entirely over sysfs and kernel-backed /dev/hidraw nodes. It never claims a
// USB interface, so it never detaches usbhid and never interrupts mouse input.
package hidlinux

import (
	"context"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"syscall"
	"time"
	"unsafe"

	"github.com/blak0p/attack-shark-linux/internal/mouse"
	"github.com/blak0p/attack-shark-linux/internal/transport"
)

type hidrawNode interface {
	io.ReadCloser
	// SendFeatureReport writes one feature report (report ID first byte) via
	// the HIDIOCSFEATURE ioctl. It returns the number of bytes transferred.
	SendFeatureReport(report []byte) (int, error)
}

type hidrawNodeOpener interface {
	OpenNode(path string) (hidrawNode, error)
}

type osHidrawNodeOpener struct{}

// OpenNode opens the hidraw node read-write: feature reports require a writable
// fd. Opening a kernel usbhid-backed node never claims the interface.
func (osHidrawNodeOpener) OpenNode(path string) (hidrawNode, error) {
	file, err := os.OpenFile(path, os.O_RDWR, 0)
	if err != nil {
		return nil, err
	}
	return &osHidrawNode{file: file}, nil
}

// osHidrawNode wraps *os.File so feature reports reach the node through
// HIDIOCSFEATURE while reads and close stay on the kernel file.
type osHidrawNode struct{ file *os.File }

func (n *osHidrawNode) Read(p []byte) (int, error) { return n.file.Read(p) }

func (n *osHidrawNode) Close() error { return n.file.Close() }

// SendFeatureReport issues HIDIOCSFEATURE(len) with the report buffer. buf[0]
// is the report ID, so the ioctl size includes the ID byte, matching the kernel
// hidraw_ioctl contract (buf[0] passed as report_number, size as report length).
func (n *osHidrawNode) SendFeatureReport(report []byte) (int, error) {
	if len(report) == 0 {
		return 0, errors.New("hidraw feature report is empty")
	}
	request := hidrawFeatureReportRequest(len(report))
	count, _, errno := syscall.Syscall(syscall.SYS_IOCTL, n.file.Fd(), uintptr(request), uintptr(unsafe.Pointer(&report[0])))
	if errno != 0 {
		return 0, errno
	}
	return int(count), nil
}

// hidrawFeatureReportRequest builds the HIDIOCSFEATURE(len) ioctl number:
// _IOC(_IOC_WRITE|_IOC_READ, 'H', 0x06, len) = (3<<30) | ('H'<<8) | 0x06 | (len<<16).
func hidrawFeatureReportRequest(length int) int {
	return (3 << 30) | ('H' << 8) | 0x06 | (length << 16)
}

// HidrawBackend discovers the X6 through sysfs and reads its status reports
// from the matching /dev/hidraw node. sysRoot and devRoot are injectable so
// tests run against fixture trees instead of the live system.
type HidrawBackend struct {
	mu             sync.Mutex
	sources        map[string]Candidate
	sourceIndexes  map[string]int
	registry       *mouse.ProfileRegistry
	sysRoot        string
	devRoot        string
	readTimeout    time.Duration
	resendDelay    time.Duration
	maxAttempts    int
	silenceDelay   time.Duration
	opener         hidrawNodeOpener
	ioOnce         sync.Once
	ioMu           sync.Mutex
	ioBusy         bool
	commandPending bool
	ioWake         chan struct{}
	activeNode     hidrawNode
	activePath     string
	listener       func([]byte) bool
}

func NewHidrawBackend(registry *mouse.ProfileRegistry) *HidrawBackend {
	return &HidrawBackend{
		registry:     registry,
		sources:      make(map[string]Candidate),
		sysRoot:      "/sys",
		devRoot:      "/dev",
		readTimeout:  statusReadDeadline,
		resendDelay:  defaultResendDelay,
		maxAttempts:  defaultMaxAttempts,
		silenceDelay: defaultSilenceDelay,
		opener:       osHidrawNodeOpener{},
	}
}

// Enumerate scans sysfs for registered USB devices without opening or claiming them.
func (b *HidrawBackend) Enumerate(ctx context.Context, match transport.Match) ([]transport.Candidate, error) {
	return b.enumerateMatches(ctx, match)
}

// EnumerateMatches refreshes every requested USB identity together, retaining
// every source for validation. It implements transport.MultiEnumerator.
func (b *HidrawBackend) EnumerateMatches(ctx context.Context, matches ...transport.Match) ([]transport.Candidate, error) {
	return b.enumerateMatches(ctx, matches...)
}

func (b *HidrawBackend) enumerateMatches(ctx context.Context, matches ...transport.Match) ([]transport.Candidate, error) {
	if err := ctx.Err(); err != nil {
		return nil, err
	}
	dirs, err := filepath.Glob(filepath.Join(b.sysRoot, "bus/usb/devices/*"))
	if err != nil {
		return nil, classify(err)
	}

	b.mu.Lock()
	b.sources = make(map[string]Candidate)
	b.sourceIndexes = make(map[string]int)
	b.mu.Unlock()

	result := make([]transport.Candidate, 0, len(dirs))
	candidateIndex := 0
	for _, dir := range dirs {
		name := filepath.Base(dir)
		if !strings.Contains(name, "-") || strings.Contains(name, ":") {
			continue
		}
		candidate, ok := candidateFromSysfs(b.sysRoot, name)
		if !ok {
			continue
		}
		index := candidateIndex
		candidateIndex++
		profileMatch := false
		for _, match := range matches {
			if candidate.VendorID == match.VendorID && candidate.ProductID == match.ProductID {
				profileMatch = true
				break
			}
		}
		interfaceNumber, endpoint := inventoryInterfaceFacts(candidate, statusEndpoints(b.registry, candidate))
		if !profileMatch {
			inventoryDiagnosticf("event=enumeration candidate_index=%d vid_pid=%04x:%04x interface_number=%d endpoint=0x%02x hid_usage=unknown serial_present=%t hidraw_basename=unknown profile_match=false profile_validation=not_applicable eligibility=false warning=vid_pid_mismatch selected_binding_present=false", index, candidate.VendorID, candidate.ProductID, interfaceNumber, endpoint, candidate.Serial != "")
			continue
		}
		key := candidateKey(candidate)
		if key == "" {
			inventoryDiagnosticf("event=enumeration candidate_index=%d vid_pid=%04x:%04x interface_number=%d endpoint=0x%02x hid_usage=unknown serial_present=%t hidraw_basename=%s profile_match=true profile_validation=not_checked eligibility=false warning=invalid_physical_path selected_binding_present=false", index, candidate.VendorID, candidate.ProductID, interfaceNumber, endpoint, candidate.Serial != "", "unknown")
			continue
		}
		b.mu.Lock()
		b.sources[key] = candidate
		b.sourceIndexes[key] = index
		b.mu.Unlock()
		result = append(result, transport.Candidate{Path: key, VendorID: candidate.VendorID, ProductID: candidate.ProductID, Serial: candidate.Serial, Connection: candidateConnection(b.registry, candidate)})
		inventoryDiagnosticf("event=enumeration candidate_index=%d vid_pid=%04x:%04x interface_number=%d endpoint=0x%02x hid_usage=unknown serial_present=%t hidraw_basename=%s profile_match=true profile_validation=not_checked eligibility=pending warning=none selected_binding_present=false", index, candidate.VendorID, candidate.ProductID, interfaceNumber, endpoint, candidate.Serial != "", b.inventoryHidrawBasename(candidate))
	}
	if len(result) == 0 {
		return nil, &Error{Kind: NotFound, Err: errors.New("validated X6 VID:PID was not found")}
	}
	return result, nil
}

// ProfileValid checks the profile's HID facts from sysfs without opening a
// hidraw node. Inventory can therefore expose incompatible receivers safely.
func (b *HidrawBackend) ProfileValid(ctx context.Context, source transport.Candidate, facts mouse.HIDFacts) bool {
	if ctx.Err() != nil {
		return false
	}
	b.mu.Lock()
	candidate, ok := b.sources[source.Path]
	index := b.sourceIndexes[source.Path]
	b.mu.Unlock()
	interfaceNumber, endpoint := inventoryInterfaceFacts(candidate, statusEndpoints(b.registry, candidate))
	hidrawBasename := "unknown"
	if ok {
		hidrawBasename = b.inventoryHidrawBasename(candidate)
	}
	profile, registered := profileFor(b.registry, candidate.VendorID, candidate.ProductID)
	if !ok || (registered && facts.StatusInput != profile.HIDFacts().StatusInput) {
		inventoryDiagnosticf("event=profile_validation candidate_index=%d vid_pid=%04x:%04x interface_number=%d endpoint=0x%02x hid_usage=0x%04x/0x%02x serial_present=%t hidraw_basename=%s profile_match=%t profile_validation=rejected eligibility=false warning=profile_interface_mismatch selected_binding_present=false", index, candidate.VendorID, candidate.ProductID, interfaceNumber, endpoint, facts.StatusInput.UsagePage, facts.StatusInput.Usage, candidate.Serial != "", hidrawBasename, ok && registered)
		return false
	}
	if !registered || !hasPhysicalPath(candidate) || !hasValidatedInterface(candidate.Interfaces, profile.HIDFacts().StatusInput) {
		inventoryDiagnosticf("event=profile_validation candidate_index=%d vid_pid=%04x:%04x interface_number=%d endpoint=0x%02x hid_usage=0x%04x/0x%02x serial_present=%t hidraw_basename=%s profile_match=false profile_validation=rejected eligibility=false warning=profile_interface_mismatch selected_binding_present=false", index, candidate.VendorID, candidate.ProductID, interfaceNumber, endpoint, facts.StatusInput.UsagePage, facts.StatusInput.Usage, candidate.Serial != "", hidrawBasename)
		return false
	}
	descriptor, err := b.reportDescriptor(candidate)
	valid := err == nil && hasTopLevelUsage(descriptor, profile.HIDFacts().StatusInput)
	warning := "none"
	if !valid {
		warning = "hid_usage_mismatch"
	}
	usagePage, usageID := facts.StatusInput.UsagePage, facts.StatusInput.Usage
	if valid {
		usagePage, usageID = profile.HIDFacts().StatusInput.UsagePage, profile.HIDFacts().StatusInput.Usage
	}
	inventoryDiagnosticf("event=profile_validation candidate_index=%d vid_pid=%04x:%04x interface_number=%d endpoint=0x%02x hid_usage=0x%04x/0x%02x serial_present=%t hidraw_basename=%s profile_match=true profile_validation=%t eligibility=%t warning=%s selected_binding_present=false", index, candidate.VendorID, candidate.ProductID, interfaceNumber, endpoint, usagePage, usageID, candidate.Serial != "", hidrawBasename, valid, valid, warning)
	return valid
}

// ValidateDescriptor checks every identity field against sysfs before any hidraw access.
func (b *HidrawBackend) ValidateDescriptor(ctx context.Context, source transport.Candidate, wanted transport.InputDescriptor) (transport.InputSource, error) {
	if err := ctx.Err(); err != nil {
		return transport.InputSource{}, err
	}
	b.mu.Lock()
	candidate, ok := b.sources[source.Path]
	index := b.sourceIndexes[source.Path]
	b.mu.Unlock()
	if !ok {
		inventoryDiagnosticf("event=descriptor_validation candidate_index=%d vid_pid=unknown interface_number=%d endpoint=0x%02x hid_usage=0x%04x/0x%02x serial_present=false hidraw_basename=unknown profile_match=false profile_validation=rejected eligibility=false warning=unknown_candidate selected_binding_present=false", index, wanted.InterfaceNumber, wanted.EndpointAddress, wanted.UsagePage, wanted.Usage)
		return transport.InputSource{}, &Error{Kind: NotFound, Err: errors.New("discovered device is no longer present")}
	}
	interfaceNumber, endpoint := inventoryInterfaceFacts(candidate, statusEndpoints(b.registry, candidate))
	hidrawBasename := b.inventoryHidrawBasename(candidate)
	profile, registered := profileFor(b.registry, candidate.VendorID, candidate.ProductID)
	if registered && wanted != profile.HIDFacts().StatusInput {
		inventoryDiagnosticf("event=descriptor_validation candidate_index=%d vid_pid=%04x:%04x interface_number=%d endpoint=0x%02x hid_usage=0x%04x/0x%02x serial_present=%t hidraw_basename=%s profile_match=true profile_validation=rejected eligibility=false warning=descriptor_mismatch selected_binding_present=false", index, candidate.VendorID, candidate.ProductID, interfaceNumber, endpoint, wanted.UsagePage, wanted.Usage, candidate.Serial != "", hidrawBasename)
		return transport.InputSource{}, &Error{Kind: Mismatch, Err: errors.New("unsupported status descriptor request")}
	}
	if !registered || !hasPhysicalPath(candidate) || !hasValidatedInterface(candidate.Interfaces, profile.HIDFacts().StatusInput) {
		inventoryDiagnosticf("event=descriptor_validation candidate_index=%d vid_pid=%04x:%04x interface_number=%d endpoint=0x%02x hid_usage=0x%04x/0x%02x serial_present=%t hidraw_basename=%s profile_match=false profile_validation=rejected eligibility=false warning=profile_interface_mismatch selected_binding_present=false", index, candidate.VendorID, candidate.ProductID, interfaceNumber, endpoint, wanted.UsagePage, wanted.Usage, candidate.Serial != "", hidrawBasename)
		return transport.InputSource{}, &Error{Kind: Mismatch, Err: errors.New("candidate does not match the validated X6 path")}
	}
	descriptor, err := b.reportDescriptor(candidate)
	if err != nil {
		return transport.InputSource{}, classify(err)
	}
	if !hasTopLevelUsage(descriptor, profile.HIDFacts().StatusInput) {
		inventoryDiagnosticf("event=descriptor_validation candidate_index=%d vid_pid=%04x:%04x interface_number=%d endpoint=0x%02x hid_usage=0x%04x/0x%02x serial_present=%t hidraw_basename=%s profile_match=true profile_validation=rejected eligibility=false warning=hid_usage_mismatch selected_binding_present=false", index, candidate.VendorID, candidate.ProductID, interfaceNumber, endpoint, wanted.UsagePage, wanted.Usage, candidate.Serial != "", hidrawBasename)
		return transport.InputSource{}, &Error{Kind: Mismatch, Err: errors.New("HID report descriptor does not expose usage 1/0x80")}
	}
	inventoryDiagnosticf("event=descriptor_validation candidate_index=%d vid_pid=%04x:%04x interface_number=%d endpoint=0x%02x hid_usage=0x%04x/0x%02x serial_present=%t hidraw_basename=%s profile_match=true profile_validation=valid eligibility=true warning=none selected_binding_present=false", index, candidate.VendorID, candidate.ProductID, interfaceNumber, endpoint, wanted.UsagePage, wanted.Usage, candidate.Serial != "", hidrawBasename)
	return transport.InputSource{Path: source.Path}, nil
}

// ReadInterruptIN performs one bounded, passive status read through hidraw.
func (b *HidrawBackend) ReadInterruptIN(ctx context.Context, source transport.InputSource, use func([]byte) bool) (resultErr error) {
	b.mu.Lock()
	candidate, ok := b.sources[source.Path]
	b.mu.Unlock()
	if !ok {
		return &Error{Kind: NotFound, Err: errors.New("validated device is no longer present")}
	}
	path, err := b.hidrawPath(candidate)
	if err != nil {
		return err
	}
	operation, reports := "open", 0
	defer func() {
		outcome, kind := "ok", ErrorKind("none")
		if resultErr != nil {
			outcome, kind = "error", IO
			var typed *Error
			if errors.As(classify(resultErr), &typed) {
				kind = typed.Kind
			}
		}
		// Log metadata only: never report bytes, serials, or physical paths.
		inventoryDiagnosticf("event=status_read vid_pid=%04x:%04x hidraw_basename=%s operation=%s reports=%d outcome=%s error_kind=%q", candidate.VendorID, candidate.ProductID, filepath.Base(path), operation, reports, outcome, kind)
	}()
	node, err := b.opener.OpenNode(path)
	if err != nil {
		return classify(err)
	}
	operation = "read"
	b.mu.Lock()
	b.activeNode = node
	b.activePath = source.Path
	b.listener = use
	b.mu.Unlock()
	defer func() {
		b.mu.Lock()
		sameNode := b.activeNode == node
		if sameNode {
			b.activeNode = nil
			b.activePath = ""
			b.listener = nil
		}
		b.mu.Unlock()
		_ = node.Close()
	}()

	bounded, cancel := context.WithTimeout(ctx, b.readTimeout)
	defer cancel()
	buffer := make([]byte, 64)
	for {
		release, acquireErr := b.acquireIO(bounded, false)
		if acquireErr != nil {
			return acquireErr
		}
		count, readErr := b.readNode(bounded, node, buffer)
		if readErr != nil {
			release()
			return readErr
		}
		if count == 0 {
			release()
			continue
		}
		reports++
		if !use(buffer[:count]) {
			release()
			return nil
		}
		release()
	}
}

// ReadPointer passively forwards the mouse-interface reports of a validated
// device until ctx ends or the node fails. It writes nothing and shares no node
// with status or commands; the kernel keeps delivering the same input to the
// desktop. opened runs once the node is ready.
func (b *HidrawBackend) ReadPointer(ctx context.Context, source transport.InputSource, input transport.InputDescriptor, opened func(), use func([]byte)) error {
	b.mu.Lock()
	candidate, ok := b.sources[source.Path]
	b.mu.Unlock()
	if !ok {
		return &Error{Kind: NotFound, Err: errors.New("validated device is no longer present")}
	}
	hidDir, err := b.hidrawDeviceDir(candidate, input.InterfaceNumber)
	if err != nil {
		return err
	}
	descriptor, err := os.ReadFile(filepath.Join(hidDir, "report_descriptor"))
	if err != nil {
		return classify(err)
	}
	if !hasTopLevelUsage(descriptor, input) {
		return &Error{Kind: Mismatch, Err: errors.New("HID report descriptor does not expose the mouse usage")}
	}
	path, err := b.hidrawInterfacePath(candidate, input.InterfaceNumber)
	if err != nil {
		return err
	}
	node, err := b.opener.OpenNode(path)
	if err != nil {
		return classify(err)
	}
	defer node.Close()
	stop := context.AfterFunc(ctx, func() { _ = node.Close() })
	defer stop()
	opened()
	buffer := make([]byte, 64)
	for {
		count, err := node.Read(buffer)
		if ctx.Err() != nil {
			return nil
		}
		if err != nil {
			return classify(err)
		}
		use(buffer[:count])
	}
}

// SendAndAwait implements transport.CommandTransport entirely through the
// validated vendor hidraw node. Command ownership is granted before feature
// write and ACK read; the listener cannot start another read until ownership is
// released. Reports consumed while Apply owns the node are synchronously sent
// to the listener callback, so status events are not silently discarded.
func (b *HidrawBackend) SendAndAwait(ctx context.Context, payload []byte, continueReading func([]byte) bool) (err error) {
	started := time.Now()
	defer func() {
		outcome := "ok"
		if err != nil {
			outcome = "error"
		}
		inventoryDiagnosticf("event=command_unbound report_id=%#02x len=%d operation=%s duration_ms=%d outcome=%s error=%q", payloadID(payload), len(payload), DiagnosticOperation(err), time.Since(started).Milliseconds(), outcome, errorText(err))
	}()
	if want, ok := reportLengthAccepted(b.registry, len(payload)); !ok {
		return &Error{Kind: Mismatch, Err: fmt.Errorf("DPI feature report length = %d, want %d", len(payload), want)}
	}
	if err := ctx.Err(); err != nil {
		return classify(err)
	}
	if _, err := b.enumerateMatches(ctx, registeredMatches(b.registry)...); err != nil {
		return &diagnosticError{operation: "discovery", err: err}
	}
	candidate, err := b.commandCandidate(ctx)
	if err != nil {
		return &diagnosticError{operation: "discovery", err: err}
	}
	if _, err := b.ValidateDescriptor(ctx, transport.Candidate{Path: candidateKey(candidate)}, statusInputFor(b.registry, candidate.VendorID, candidate.ProductID)); err != nil {
		return &diagnosticError{operation: "discovery", err: err}
	}
	if profile, registered := profileFor(b.registry, candidate.VendorID, candidate.ProductID); registered && len(payload) != profile.HIDFacts().ConfigurationReportSize {
		return &Error{Kind: Mismatch, Err: fmt.Errorf("DPI feature report length = %d, want %d", len(payload), profile.HIDFacts().ConfigurationReportSize)}
	}
	path, err := b.hidrawPath(candidate)
	if err != nil {
		return &diagnosticError{operation: "discovery", err: err}
	}

	release, err := b.beginCommand(ctx)
	if err != nil {
		return &diagnosticError{operation: "ack_failure", err: err}
	}
	defer release()

	bounded, cancel := context.WithTimeout(ctx, b.readTimeout)
	defer cancel()
	// Commands own a separate node from the always-on listener. The listener
	// may close its node while its bounded read shuts down.
	node, err := b.opener.OpenNode(path)
	if err != nil {
		return &diagnosticError{operation: "transfer", err: classify(err)}
	}
	defer node.Close()

	count, err := node.SendFeatureReport(payload)
	if err != nil {
		return &diagnosticError{operation: "transfer", err: classify(err)}
	}
	if count != len(payload) {
		return &diagnosticError{operation: "transfer", err: fmt.Errorf("DPI feature report wrote %d bytes, want %d", count, len(payload))}
	}

	buffer := make([]byte, 64)
	for {
		count, err := b.readNode(bounded, node, buffer)
		if err != nil {
			return &diagnosticError{operation: "ack_failure", err: err}
		}
		report := append([]byte(nil), buffer[:count]...)
		b.dispatchListenerReport(candidateKey(candidate), report)
		if !continueReading(report) {
			return nil
		}
	}
}

func (b *HidrawBackend) commandCandidate(ctx context.Context) (Candidate, error) {
	b.mu.Lock()
	sources := make([]transport.Candidate, 0, len(b.sources))
	for key, c := range b.sources {
		sources = append(sources, transport.Candidate{Path: key, VendorID: c.VendorID, ProductID: c.ProductID, Serial: c.Serial, Connection: candidateConnection(b.registry, c)})
	}
	b.mu.Unlock()
	eligible := make([]transport.Candidate, 0, len(sources))
	var validationErr error
	for _, c := range sources {
		if _, err := b.ValidateDescriptor(ctx, c, statusInputFor(b.registry, c.VendorID, c.ProductID)); err == nil {
			eligible = append(eligible, c)
		} else {
			validationErr = err
		}
	}
	preferred := transport.PreferWired(eligible, registeredWiredPairs(b.registry)...)
	if len(preferred) == 0 {
		if validationErr != nil {
			return Candidate{}, validationErr
		}
		return Candidate{}, &Error{Kind: NotFound, Err: errors.New("no validated X6 device is available for DPI Apply")}
	}
	if len(preferred) != 1 {
		return Candidate{}, &Error{Kind: Mismatch, Err: errors.New("multiple validated X6 devices are available for DPI Apply")}
	}
	b.mu.Lock()
	defer b.mu.Unlock()
	candidate, ok := b.sources[preferred[0].Path]
	if !ok {
		return Candidate{}, &Error{Kind: NotFound, Err: errors.New("validated X6 device is no longer present")}
	}
	return candidate, nil
}

func (b *HidrawBackend) dispatchListenerReport(path string, report []byte) {
	b.mu.Lock()
	listener := b.listener
	activePath := b.activePath
	b.mu.Unlock()
	if listener != nil && activePath == path {
		listener(report)
	}
}

func (b *HidrawBackend) initIO() {
	b.ioOnce.Do(func() { b.ioWake = make(chan struct{}) })
}

// acquireIO grants one serialized hidraw I/O turn. Command priority is set by
// beginCommand before waiting, preventing the listener from consuming the ACK
// between the feature write and the command's read.
func (b *HidrawBackend) acquireIO(ctx context.Context, command bool) (func(), error) {
	b.initIO()
	for {
		b.ioMu.Lock()
		if !b.ioBusy && (command || !b.commandPending) {
			b.ioBusy = true
			b.ioMu.Unlock()
			return func() { b.releaseIO() }, nil
		}
		wake := b.ioWake
		b.ioMu.Unlock()

		select {
		case <-ctx.Done():
			return nil, classify(ctx.Err())
		case <-wake:
		}
	}
}

func (b *HidrawBackend) releaseIO() {
	b.initIO()
	b.ioMu.Lock()
	b.ioBusy = false
	close(b.ioWake)
	b.ioWake = make(chan struct{})
	b.ioMu.Unlock()
}

func (b *HidrawBackend) beginCommand(ctx context.Context) (func(), error) {
	b.initIO()
	b.ioMu.Lock()
	b.commandPending = true
	close(b.ioWake)
	b.ioWake = make(chan struct{})
	b.ioMu.Unlock()

	release, err := b.acquireIO(ctx, true)
	if err != nil {
		b.finishCommand()
		return nil, err
	}
	return func() {
		release()
		b.finishCommand()
	}, nil
}

func (b *HidrawBackend) finishCommand() {
	b.initIO()
	b.ioMu.Lock()
	b.commandPending = false
	close(b.ioWake)
	b.ioWake = make(chan struct{})
	b.ioMu.Unlock()
}

type nodeRead struct {
	count int
	err   error
}

const readWorkerShutdownTimeout = 100 * time.Millisecond

// readNode reads one report, bounded by the context. A blocking hidraw read is
// released on timeout by closing the node, and the read worker is joined before
// returning so it cannot outlive the node owner.
func (b *HidrawBackend) readNode(ctx context.Context, node hidrawNode, buffer []byte) (int, error) {
	result := make(chan nodeRead, 1)
	go func() {
		count, err := node.Read(buffer)
		result <- nodeRead{count: count, err: err}
	}()
	select {
	case read := <-result:
		if read.err != nil {
			return 0, classify(read.err)
		}
		return read.count, nil
	case <-ctx.Done():
		_ = node.Close()
		shutdown := time.NewTimer(readWorkerShutdownTimeout)
		defer shutdown.Stop()
		select {
		case <-result:
		case <-shutdown.C:
			return 0, &Error{Kind: Timeout, Err: fmt.Errorf("hidraw read worker did not stop after close: %w", ctx.Err())}
		}
		return 0, &Error{Kind: Timeout, Err: ctx.Err()}
	}
}

func (b *HidrawBackend) reportDescriptor(candidate Candidate) ([]byte, error) {
	hidDir, err := b.hidrawDeviceDir(candidate, b.statusInterface(candidate))
	if err != nil {
		return nil, err
	}
	return os.ReadFile(filepath.Join(hidDir, "report_descriptor"))
}

// statusInterface is the validated status interface of the candidate's model.
func (b *HidrawBackend) statusInterface(candidate Candidate) int {
	if profile, ok := profileFor(b.registry, candidate.VendorID, candidate.ProductID); ok {
		return profile.HIDFacts().StatusInput.InterfaceNumber
	}
	return -1
}

// hidrawDeviceDir finds the sysfs HID device directory matching one interface of
// a registered candidate.
func (b *HidrawBackend) hidrawDeviceDir(candidate Candidate, interfaceNumber int) (string, error) {
	dirs, err := filepath.Glob(filepath.Join(b.sysRoot, "bus/hid/devices/*"))
	if err != nil {
		return "", classify(err)
	}
	if _, registered := profileFor(b.registry, candidate.VendorID, candidate.ProductID); !registered {
		return "", &Error{Kind: NotFound, Err: fmt.Errorf("HID device for %s was not found", candidateKey(candidate))}
	}
	for _, dir := range dirs {
		uevent, err := os.ReadFile(filepath.Join(dir, "uevent"))
		if err != nil || !hidUEventMatches(uevent, candidate, interfaceNumber) {
			continue
		}
		return dir, nil
	}
	return "", &Error{Kind: NotFound, Err: fmt.Errorf("HID device for %s was not found", candidateKey(candidate))}
}

// hidrawPath resolves the /dev/hidrawN node exposing the candidate's status
// interface by following the class symlink back to the HID device directory.
func (b *HidrawBackend) hidrawPath(candidate Candidate) (string, error) {
	return b.hidrawInterfacePath(candidate, b.statusInterface(candidate))
}

func (b *HidrawBackend) hidrawInterfacePath(candidate Candidate, interfaceNumber int) (string, error) {
	hidDir, err := b.hidrawDeviceDir(candidate, interfaceNumber)
	if err != nil {
		return "", err
	}
	hidTarget, err := filepath.EvalSymlinks(hidDir)
	if err != nil {
		return "", classify(err)
	}
	nodes, err := filepath.Glob(filepath.Join(b.sysRoot, "class/hidraw/hidraw*"))
	if err != nil {
		return "", classify(err)
	}
	for _, node := range nodes {
		resolved, err := filepath.EvalSymlinks(filepath.Join(node, "device"))
		if err != nil || resolved != hidTarget {
			continue
		}
		return filepath.Join(b.devRoot, filepath.Base(node)), nil
	}
	return "", &Error{Kind: NotFound, Err: errors.New("no hidraw node exposes the X6 HID interface")}
}

func candidateFromSysfs(sysRoot, dir string) (Candidate, bool) {
	base := filepath.Join(sysRoot, "bus/usb/devices", dir)
	vendor, err := readHexFile(filepath.Join(base, "idVendor"))
	if err != nil {
		return Candidate{}, false
	}
	product, err := readHexFile(filepath.Join(base, "idProduct"))
	if err != nil {
		return Candidate{}, false
	}
	bus, ok := busFromDeviceName(dir)
	if !ok {
		return Candidate{}, false
	}
	serial, _ := os.ReadFile(filepath.Join(base, "serial"))
	return Candidate{VendorID: vendor, ProductID: product, Bus: bus, PortPath: dir, Serial: strings.TrimSpace(string(serial)), Interfaces: interfaceDescriptorsFromSysfs(base, dir)}, true
}

func inventoryInterfaceFacts(candidate Candidate, statusEndpoints []uint8) (int, uint8) {
	for _, wanted := range statusEndpoints {
		for _, descriptor := range candidate.Interfaces {
			for _, endpoint := range descriptor.Endpoints {
				if endpoint == wanted {
					return descriptor.Number, endpoint
				}
			}
		}
	}
	if len(candidate.Interfaces) > 0 {
		return candidate.Interfaces[0].Number, firstEndpoint(candidate.Interfaces[0].Endpoints)
	}
	return -1, 0
}

func firstEndpoint(endpoints []uint8) uint8 {
	if len(endpoints) == 0 {
		return 0
	}
	return endpoints[0]
}

func (b *HidrawBackend) inventoryHidrawBasename(candidate Candidate) string {
	path, err := b.hidrawPath(candidate)
	if err != nil {
		return "unknown"
	}
	return filepath.Base(path)
}

func interfaceDescriptorsFromSysfs(base, dir string) []InterfaceDescriptor {
	entries, err := filepath.Glob(filepath.Join(base, dir+":*"))
	if err != nil {
		return nil
	}
	descriptors := make([]InterfaceDescriptor, 0, len(entries))
	for _, entry := range entries {
		number, err := readUintFile(filepath.Join(entry, "bInterfaceNumber"))
		if err != nil {
			continue
		}
		class, err := readHexFile(filepath.Join(entry, "bInterfaceClass"))
		if err != nil {
			continue
		}
		endpoints := make([]uint8, 0, 2)
		endpointDirs, err := filepath.Glob(filepath.Join(entry, "ep_*"))
		if err == nil {
			for _, endpointDir := range endpointDirs {
				if endpoint, err := readHexFile(filepath.Join(endpointDir, "bEndpointAddress")); err == nil {
					endpoints = append(endpoints, uint8(endpoint))
				}
			}
		}
		descriptors = append(descriptors, InterfaceDescriptor{Number: number, AlternateSetting: 0, Class: uint8(class), Endpoints: endpoints})
	}
	return descriptors
}

// busFromDeviceName extracts the USB bus number from a sysfs device name like
// "1-4" or "1-6.4".
func busFromDeviceName(name string) (uint8, bool) {
	dash := strings.IndexByte(name, '-')
	if dash <= 0 {
		return 0, false
	}
	bus, err := strconv.ParseUint(name[:dash], 10, 8)
	if err != nil {
		return 0, false
	}
	return uint8(bus), true
}

func readHexFile(path string) (uint16, error) {
	data, err := os.ReadFile(path)
	if err != nil {
		return 0, err
	}
	value := strings.TrimSpace(string(data))
	value = strings.TrimPrefix(value, "0x")
	parsed, err := strconv.ParseUint(value, 16, 32)
	return uint16(parsed), err
}

func readUintFile(path string) (int, error) {
	data, err := os.ReadFile(path)
	if err != nil {
		return 0, err
	}
	return strconv.Atoi(strings.TrimSpace(string(data)))
}
