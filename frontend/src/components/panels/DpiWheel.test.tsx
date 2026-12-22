import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { DpiWheel } from "./DpiWheel";

afterEach(cleanup);

function renderWheel(overrides: Partial<Parameters<typeof DpiWheel>[0]> = {}) {
  const onChange = vi.fn();
  const view = render(<DpiWheel label="Stage 2 DPI" value={1200} color="#ff0000" onChange={onChange} {...overrides} />);
  const canvas = view.container.querySelector("canvas")!;
  return { onChange, canvas };
}

const pointer = (target: Element, type: string, clientX: number) =>
  fireEvent(target, new MouseEvent(type, { bubbles: true, clientX, button: 0 }));

it("keeps the native range as the accessible control", () => {
  const { onChange } = renderWheel();
  const slider = screen.getByRole("slider", { name: "Stage 2 DPI" });
  expect(slider).toHaveAttribute("min", "50");
  expect(slider).toHaveAttribute("max", "26000");
  expect(slider).toHaveAttribute("step", "50");
  expect(slider).toHaveValue("1200");
  fireEvent.change(slider, { target: { value: "2400" } });
  expect(onChange).toHaveBeenCalledExactlyOnceWith(2400);
});

it("steps by 50 DPI with the buttons", () => {
  const { onChange } = renderWheel();
  fireEvent.click(screen.getByRole("button", { name: "Increase by 50 DPI" }));
  expect(onChange).toHaveBeenLastCalledWith(1250);
  cleanup();
  const second = renderWheel();
  fireEvent.click(screen.getByRole("button", { name: "Decrease by 50 DPI" }));
  expect(second.onChange).toHaveBeenLastCalledWith(1150);
});

it("does not step past the limits", () => {
  const low = renderWheel({ value: 50 });
  fireEvent.click(screen.getByRole("button", { name: "Decrease by 50 DPI" }));
  expect(low.onChange).not.toHaveBeenCalled();
  cleanup();
  const high = renderWheel({ value: 26000 });
  fireEvent.click(screen.getByRole("button", { name: "Increase by 50 DPI" }));
  expect(high.onChange).not.toHaveBeenCalled();
});

it("steps with the mouse wheel and keeps the page from scrolling", () => {
  const { onChange, canvas } = renderWheel();
  expect(fireEvent.wheel(canvas, { deltaY: -1 })).toBe(false);
  expect(onChange).toHaveBeenLastCalledWith(1250);
  fireEvent.wheel(canvas, { deltaY: 1 });
  expect(onChange).toHaveBeenLastCalledWith(1200);
});

it("stages a drag only when the stepped value changes", () => {
  const { onChange, canvas } = renderWheel();
  // jsdom only captures pointers it created, and synthetic events have none.
  (canvas as HTMLElement).setPointerCapture = () => {};
  pointer(canvas, "pointerdown", 300);
  pointer(canvas, "pointermove", 300);
  expect(onChange).not.toHaveBeenCalled();
  pointer(canvas, "pointermove", 176); // one octave to the left doubles the value
  expect(onChange).toHaveBeenCalledExactlyOnceWith(2400);
  pointer(canvas, "pointermove", 176);
  expect(onChange).toHaveBeenCalledOnce();
  pointer(canvas, "pointerup", 176);
  pointer(canvas, "pointermove", 0);
  expect(onChange).toHaveBeenCalledOnce();
});

it("ignores every input while disabled", () => {
  const { onChange, canvas } = renderWheel({ disabled: true });
  expect(screen.getByRole("slider", { name: "Stage 2 DPI" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Increase by 50 DPI" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Decrease by 50 DPI" })).toBeDisabled();
  expect(fireEvent.wheel(canvas, { deltaY: -1 })).toBe(true);
  pointer(canvas, "pointerdown", 300);
  pointer(canvas, "pointermove", 100);
  expect(onChange).not.toHaveBeenCalled();
});
