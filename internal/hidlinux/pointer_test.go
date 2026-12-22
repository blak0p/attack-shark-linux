package hidlinux

import (
	"context"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/blak0p/attack-shark-linux/internal/transport"
)

func TestHidrawReadPointerUsesOnlyTheMouseInterface(t *testing.T) {
	mouseInput := transport.InputDescriptor{InterfaceNumber: 1, UsagePage: 1, Usage: 2}
	for _, test := range []struct {
		name       string
		descriptor []byte
		want       int
	}{
		{"mouse", []byte{0x05, 0x01, 0x09, 0x02, 0xa1, 0x01}, 2},
		{"keyboard", []byte{0x05, 0x01, 0x09, 0x06, 0xa1, 0x01}, 0},
	} {
		t.Run(test.name, func(t *testing.T) {
			node := &fakeHidrawNode{reports: [][]byte{{1, 0, 0, 0, 0, 0, 0}, {0, 0, 0, 0, 0, 1, 0}}}
			opener := fakeHidrawOpener{nodes: map[string]hidrawNode{}}
			backend, root := hidrawBackendForFixture(t, opener)
			opener.nodes[filepath.Join(root, "dev/hidraw2")] = node
			hid := filepath.Join(root, "sys/bus/hid/devices/0003:1D57:FA60.0002")
			writeFixtureFile(t, filepath.Join(hid, "uevent"), "HID_NAME=Attack Shark X6\nHID_ID=0003:00001D57:0000FA60\nHID_PHYS=usb-0000:0d:00.0-4/input1\n")
			writeFixtureFile(t, filepath.Join(hid, "report_descriptor"), string(test.descriptor))
			class := filepath.Join(root, "sys/class/hidraw/hidraw2")
			if err := os.MkdirAll(class, 0o755); err != nil {
				t.Fatal(err)
			}
			if err := os.Symlink(hid, filepath.Join(class, "device")); err != nil {
				t.Fatal(err)
			}
			if _, err := backend.Enumerate(context.Background(), fixtureDongleMatch()); err != nil {
				t.Fatal(err)
			}
			opened, reports := false, 0
			err := backend.ReadPointer(context.Background(), transport.InputSource{Path: "1:1-4"}, mouseInput, func() { opened = true }, func([]byte) { reports++ })
			if err == nil || reports != test.want || opened != (test.want > 0) || node.closed != (test.want > 0) {
				t.Fatalf("err=%v reports=%d opened=%t closed=%t", err, reports, opened, node.closed)
			}
		})
	}
}

func TestHidrawReadPointerStopsWhenItsLeaseEnds(t *testing.T) {
	node := &fakeHidrawNode{block: make(chan struct{})}
	opener := fakeHidrawOpener{nodes: map[string]hidrawNode{}}
	backend, root := hidrawBackendForFixture(t, opener)
	opener.nodes[filepath.Join(root, "dev/hidraw3")] = node
	if _, err := backend.Enumerate(context.Background(), fixtureDongleMatch()); err != nil {
		t.Fatal(err)
	}
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	done := make(chan error, 1)
	go func() {
		// The fixture exposes one interface, which is enough to exercise the read.
		done <- backend.ReadPointer(ctx, transport.InputSource{Path: "1:1-4"}, transport.InputDescriptor{InterfaceNumber: 2, UsagePage: 1, Usage: 0x80}, cancel, func([]byte) {})
	}()
	select {
	case err := <-done:
		if err != nil {
			t.Fatalf("ReadPointer() = %v", err)
		}
	case <-time.After(2 * time.Second):
		t.Fatal("a pending read outlived its context")
	}
}
