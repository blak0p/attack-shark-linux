package desktop

import (
	"context"
	"errors"
	"testing"
	"time"

	"github.com/blak0p/attack-shark-linux/internal/device"
)

type pointerListenerFake struct {
	*listenerFake
	starts chan func(device.PointerInput)
	err    error
	ended  chan struct{}
}

func (f *pointerListenerFake) ListenPointer(ctx context.Context, onInput func(device.PointerInput)) error {
	defer func() { f.ended <- struct{}{} }()
	f.starts <- onInput
	if f.err != nil {
		return f.err
	}
	<-ctx.Done()
	return nil
}

type pointerSink chan any

func (s pointerSink) Emit(name string, payload any) {
	if name == "mouse:pointer" {
		s <- payload
	}
}

func TestWatchPointerReadsOnceAndForwardsInput(t *testing.T) {
	fake := &pointerListenerFake{listenerFake: newListenerFake(), starts: make(chan func(device.PointerInput), 2), ended: make(chan struct{}, 2)}
	sink := make(pointerSink, 1)
	s := (&Service{listenerComponent: &listenerComponent{}}).AttachListener(fake, sink)
	if !s.WatchPointer() || !s.WatchPointer() {
		t.Fatal("reader not available")
	}
	emit := <-fake.starts
	emit(device.PointerInput{Buttons: 0x10})
	if got := <-sink; got != (device.PointerInput{Buttons: 0x10}) {
		t.Fatalf("event = %+v", got)
	}
	if len(fake.starts) != 0 {
		t.Fatal("renewing started a second reader")
	}
	// Without a renewal the lease ends the reader.
	s.pointerComponent.mu.Lock()
	s.pointerComponent.expiry.Reset(time.Millisecond)
	s.pointerComponent.mu.Unlock()
	select {
	case <-fake.ended:
	case <-time.After(2 * time.Second):
		t.Fatal("reader outlived its lease")
	}
}

func TestWatchPointerReportsUnavailableInput(t *testing.T) {
	if (&Service{listenerComponent: &listenerComponent{}}).AttachListener(newListenerFake(), nil).WatchPointer() {
		t.Fatal("listener without pointer support reported available")
	}
	fake := &pointerListenerFake{listenerFake: newListenerFake(), starts: make(chan func(device.PointerInput), 4), ended: make(chan struct{}, 4), err: errors.New("no mouse")}
	s := (&Service{listenerComponent: &listenerComponent{}}).AttachListener(fake, nil)
	s.WatchPointer()
	<-fake.ended
	deadline := time.Now().Add(2 * time.Second)
	for s.WatchPointer() {
		if time.Now().After(deadline) {
			t.Fatal("failure never reported")
		}
		time.Sleep(time.Millisecond)
	}
}
