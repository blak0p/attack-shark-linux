package x6

import (
	"context"
	"errors"

	protocol "github.com/blak0p/attack-shark-linux/internal/attackshark/x6/protocol"
	"github.com/blak0p/attack-shark-linux/internal/device"
	"github.com/blak0p/attack-shark-linux/internal/transport"
)

// pointerReader is the optional transport seam for the mouse interface.
type pointerReader interface {
	ReadPointer(ctx context.Context, source transport.InputSource, input transport.InputDescriptor, opened func(), use func([]byte)) error
}

// ListenPointer reports button changes and wheel steps of the only connected X6
// until ctx ends. It is passive. An empty input is sent first, once it is reading.
func (s *Service) ListenPointer(ctx context.Context, onInput func(device.PointerInput)) error {
	reader, ok := s.transport.(pointerReader)
	if !ok {
		return &ServiceError{Kind: NoUsableDevice, Err: errors.New("pointer input transport is unavailable")}
	}
	candidates, err := transport.EnumerateAll(ctx, s.transport, dongleMatch, wiredMatch)
	if err != nil {
		return &ServiceError{Kind: NoUsableDevice, Err: err}
	}
	candidates = s.preferredCandidates(ctx, candidates)
	if len(candidates) != 1 {
		return &ServiceError{Kind: NoUsableDevice, Err: errors.New("pointer input needs exactly one X6")}
	}
	source, err := s.transport.ValidateDescriptor(ctx, candidates[0], InputDescriptor{InterfaceNumber: 2, UsagePage: 1, Usage: 0x80, EndpointAddress: 0x83})
	if err != nil {
		return &ServiceError{Kind: NoUsableDevice, Err: err}
	}
	var held uint8
	err = reader.ReadPointer(ctx, source, transport.InputDescriptor{InterfaceNumber: 1, UsagePage: 1, Usage: 2},
		func() { onInput(device.PointerInput{}) },
		func(report []byte) {
			buttons, wheel, ok := protocol.DecodePointerReport(report)
			// Movement alone arrives up to 1000 times per second and is dropped here.
			if !ok || (buttons == held && wheel == 0) {
				return
			}
			held = buttons
			onInput(device.PointerInput{Buttons: buttons, Wheel: wheel})
		})
	if err != nil {
		return &ServiceError{Kind: ReadFailure, Err: err}
	}
	return nil
}
