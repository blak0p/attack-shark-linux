package protocol

import "testing"

func TestDecodePointerReportUsesCapturedShapes(t *testing.T) {
	for _, test := range []struct {
		name    string
		report  []byte
		buttons uint8
		wheel   int
		ok      bool
	}{
		{"left", []byte{0x01, 0, 0, 0, 0, 0, 0}, 0x01, 0, true},
		{"backward", []byte{0x08, 0, 0, 0, 0, 0, 0}, 0x08, 0, true},
		{"forward while moving", []byte{0x10, 5, 0, 0xfe, 0xff, 0, 0}, 0x10, 0, true},
		{"wheel up", []byte{0, 0, 0, 0, 0, 1, 0}, 0, 1, true},
		{"wheel down", []byte{0, 0, 0, 0, 0, 0xff, 0}, 0, -1, true},
		{"status report", []byte{0x03, 0x10, 0x40, 0x01, 0x09}, 0, 0, false},
		{"empty", nil, 0, 0, false},
	} {
		buttons, wheel, ok := DecodePointerReport(test.report)
		if buttons != test.buttons || wheel != test.wheel || ok != test.ok {
			t.Errorf("%s: got %#x %d %t", test.name, buttons, wheel, ok)
		}
	}
}
