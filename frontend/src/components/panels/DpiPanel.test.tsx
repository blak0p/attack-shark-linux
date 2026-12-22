import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { DpiPanel } from "./DpiPanel";

afterEach(cleanup);

const stages = [
  { index: 0, dpi: 800 },
  { index: 1, dpi: 1200 },
  { index: 2, dpi: 1600 },
];

function renderPanel(overrides: Partial<Parameters<typeof DpiPanel>[0]> = {}) {
  const onStageDPI = vi.fn();
  render(
    <DpiPanel
      stages={stages}
      activeIndex={1}
      activeDPI={1200}
      ready
      onStageDPI={onStageDPI}
      {...overrides}
    />,
  );
  return { onStageDPI };
}

const numberInput = () => screen.getByRole("spinbutton", { name: "Stage 2 DPI" });

it("stages the typed value exactly on Enter", () => {
  const { onStageDPI } = renderPanel();
  const input = numberInput();
  fireEvent.change(input, { target: { value: "1650" } });
  expect(onStageDPI).not.toHaveBeenCalled();
  fireEvent.keyDown(input, { key: "Enter" });
  expect(onStageDPI).toHaveBeenCalledExactlyOnceWith(1, 1650);
});

it("commits on blur instead of per keystroke", () => {
  const { onStageDPI } = renderPanel();
  const input = numberInput();
  fireEvent.change(input, { target: { value: "1" } });
  fireEvent.change(input, { target: { value: "16" } });
  expect(onStageDPI).not.toHaveBeenCalled();
  fireEvent.blur(input);
  expect(onStageDPI).toHaveBeenCalledExactlyOnceWith(1, 50);
});

it("snaps off-step entries to the nearest multiple of 50 and shows the adjusted value", () => {
  const { onStageDPI } = renderPanel();
  const input = numberInput();
  fireEvent.change(input, { target: { value: "1234" } });
  fireEvent.keyDown(input, { key: "Enter" });
  expect(onStageDPI).toHaveBeenCalledExactlyOnceWith(1, 1250);
  expect(screen.getByRole("status")).toHaveTextContent("Adjusted to 1250 DPI");
});

it("clamps out-of-range entries and shows the adjusted value", () => {
  const { onStageDPI } = renderPanel();
  const input = numberInput();
  fireEvent.change(input, { target: { value: "30000" } });
  fireEvent.keyDown(input, { key: "Enter" });
  expect(onStageDPI).toHaveBeenCalledExactlyOnceWith(1, 26000);
  expect(screen.getByRole("status")).toHaveTextContent("Adjusted to 26000 DPI");

  fireEvent.change(input, { target: { value: "10" } });
  fireEvent.keyDown(input, { key: "Enter" });
  expect(onStageDPI).toHaveBeenCalledWith(1, 50);
  expect(screen.getByRole("status")).toHaveTextContent("Adjusted to 50 DPI");
});

it("does not stage empty or invalid entries and restores the current value", () => {
  const { onStageDPI } = renderPanel();
  const input = numberInput();
  fireEvent.change(input, { target: { value: "" } });
  fireEvent.keyDown(input, { key: "Enter" });
  fireEvent.blur(input);
  expect(onStageDPI).not.toHaveBeenCalled();
  expect(input).toHaveValue(1200);
});

it("does not show an adjustment note for an exact in-range entry", () => {
  renderPanel();
  const input = numberInput();
  fireEvent.change(input, { target: { value: "800" } });
  fireEvent.keyDown(input, { key: "Enter" });
  expect(screen.queryByRole("status")).not.toBeInTheDocument();
});

it("keeps the slider and sends its value once it settles", async () => {
  const { onStageDPI } = renderPanel();
  const slider = screen.getByRole("slider", { name: "Stage 2 DPI" });
  expect(slider).toHaveAttribute("min", "50");
  expect(slider).toHaveAttribute("max", "26000");
  expect(slider).toHaveAttribute("step", "50");
  fireEvent.change(slider, { target: { value: "2400" } });
  expect(numberInput()).toHaveValue(2400);
  expect(onStageDPI).not.toHaveBeenCalled();
  await waitFor(() => expect(onStageDPI).toHaveBeenCalledExactlyOnceWith(1, 2400));
});

it("disables the number input when the panel is not ready", () => {
  renderPanel({ ready: false });
  expect(numberInput()).toBeDisabled();
});
