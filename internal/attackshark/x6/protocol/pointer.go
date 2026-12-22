package protocol

// PointerReportLength is the X6 mouse-interface input report: buttons, X and Y
// (16-bit little-endian), wheel and pan. The interface declares no report ID.
const PointerReportLength = 7

// DecodePointerReport returns the held buttons and the wheel step (positive is
// up). Bits 0 to 4 are left, right, middle, backward and forward, after any
// remapping done by the mouse. Movement is deliberately not decoded.
func DecodePointerReport(report []byte) (buttons uint8, wheel int, ok bool) {
	if len(report) != PointerReportLength {
		return 0, 0, false
	}
	return report[0] & 0x1f, int(int8(report[5])), true
}
