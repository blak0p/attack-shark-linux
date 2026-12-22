package desktop

import (
	"context"
	"log/slog"
	"sync"
	"time"

	"github.com/blak0p/attack-shark-linux/internal/device"
)

// pointerLease is how long the mouse buttons are read after the last WatchPointer.
const pointerLease = 5 * time.Second

// PointerListener passively reports the buttons and wheel of the mouse. It is an
// optional ability of the attached StatusListener.
type PointerListener interface {
	ListenPointer(context.Context, func(device.PointerInput)) error
}

// pointerComponent reads the mouse buttons only while a window asks for them.
type pointerComponent struct {
	mu     sync.Mutex
	expiry *time.Timer
	failed bool
}

// WatchPointer keeps "mouse:pointer" events coming for a few seconds; the window
// renews it while it is in use, so nothing is read in the tray or during a game.
// It is false when the last attempt could not read the mouse.
func (s *Service) WatchPointer() bool {
	s.mu.Lock()
	listener, ok := s.listenerComponent.listener.(PointerListener)
	s.mu.Unlock()
	if !ok {
		return false
	}
	c := &s.pointerComponent
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.expiry != nil {
		c.expiry.Reset(pointerLease)
		return true
	}
	ctx, cancel := context.WithCancel(context.Background())
	expiry := time.AfterFunc(pointerLease, cancel)
	c.expiry = expiry
	go func() {
		defer cancel()
		err := listener.ListenPointer(ctx, func(input device.PointerInput) {
			s.listenerComponent.emit(s, "mouse:pointer", input)
		})
		c.mu.Lock()
		expiry.Stop()
		if err != nil && !c.failed {
			slog.Warn("mouse buttons cannot be read; using window input", "error", err)
		}
		c.expiry, c.failed = nil, err != nil
		c.mu.Unlock()
	}()
	return !c.failed
}
