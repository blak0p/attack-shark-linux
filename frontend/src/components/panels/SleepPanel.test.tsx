import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { SleepPanel } from "./SleepPanel";

it("offers half-minute normal-sleep steps", async () => {
  const onStage = vi.fn();
  render(<SleepPanel ready snapshot={{ Pending: 30.5, Applied: 30.5, Persisted: 30.5, Revision: 1, Firmware: "success", Persistence: "success", RetryAvailable: false, Error: { Code: "" } }} onStage={onStage} onRetry={vi.fn()} />);

  const slider = screen.getByRole("slider", { name: "Normal sleep duration" });
  expect(slider).toHaveAttribute("min", "0.5");
  expect(slider).toHaveAttribute("max", "60");
  expect(slider).toHaveAttribute("step", "0.5");
  fireEvent.change(slider, { target: { value: "15.5" } });
  await waitFor(() => expect(onStage).toHaveBeenCalledExactlyOnceWith(15.5));
});

it("shows the pending minutes and fills the slider up to them", () => {
  const { container } = render(<SleepPanel ready snapshot={{ Pending: 10, Applied: 10, Persisted: 10, Revision: 1, Firmware: "success", Persistence: "success", RetryAvailable: false, Error: { Code: "" } }} onStage={vi.fn()} onRetry={vi.fn()} feedbackManaged />);

  expect(container).toHaveTextContent("10 min");
  const slider = container.querySelector("input")!;
  expect(slider.style.getPropertyValue("--fill")).toBe("16%");
  expect(slider).toHaveAttribute("aria-valuetext", "Sleep after: 10 minutes");
});
