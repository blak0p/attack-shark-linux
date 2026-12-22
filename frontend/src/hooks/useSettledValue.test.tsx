import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { SETTLE_MS, useSettledValue } from "./useSettledValue";

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

function Harness({ value, scope = 1, disabled, commit }: { value: number; scope?: number; disabled?: boolean; commit(value: number, scope: number): void }) {
  const settled = useSettledValue(value, scope, commit, disabled);
  return <input type="range" min={0} max={100} value={settled.value} onPointerDown={settled.hold} onChange={event => settled.change(Number(event.target.value))} />;
}
const slider = () => screen.getByRole("slider");
const move = (value: number) => fireEvent.change(slider(), { target: { value: String(value) } });
const wait = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });

it("shows every movement at once and commits only the last value after it stops", () => {
  const commit = vi.fn();
  render(<Harness value={10} commit={commit} />);
  for (const value of [20, 30, 40]) { move(value); expect(slider()).toHaveValue(String(value)); wait(SETTLE_MS - 1); }
  expect(commit).not.toHaveBeenCalled();
  wait(1);
  expect(commit).toHaveBeenCalledExactlyOnceWith(40, 1);
  expect(slider()).toHaveValue("40");
});

it("never commits while the pointer is held, however long the pause", () => {
  const commit = vi.fn();
  render(<Harness value={10} commit={commit} />);
  fireEvent.pointerDown(slider());
  move(20); wait(SETTLE_MS * 5);
  expect(commit).not.toHaveBeenCalled();
  fireEvent.pointerUp(window);
  wait(SETTLE_MS);
  expect(commit).toHaveBeenCalledExactlyOnceWith(20, 1);
});

it("sends nothing when the value ends where it started", () => {
  const commit = vi.fn();
  render(<Harness value={10} commit={commit} />);
  move(20); move(10); wait(SETTLE_MS);
  expect(commit).not.toHaveBeenCalled();
});

it("follows a value changed elsewhere instead of overwriting it", () => {
  const commit = vi.fn();
  const view = render(<Harness value={10} commit={commit} />);
  move(20);
  view.rerender(<Harness value={55} commit={commit} />);
  expect(slider()).toHaveValue("55");
  wait(SETTLE_MS);
  expect(commit).not.toHaveBeenCalled();
});

it("commits a pending value for the scope it was set in", () => {
  const commit = vi.fn();
  const view = render(<Harness value={10} scope={1} commit={commit} />);
  move(20);
  view.rerender(<Harness value={70} scope={2} commit={commit} />);
  expect(commit).toHaveBeenCalledExactlyOnceWith(20, 1);
  expect(slider()).toHaveValue("70");
});

it("drops a pending value when the control becomes unavailable", () => {
  const commit = vi.fn();
  const view = render(<Harness value={10} commit={commit} />);
  move(20);
  view.rerender(<Harness value={10} commit={commit} disabled />);
  wait(SETTLE_MS);
  expect(commit).not.toHaveBeenCalled();
  expect(slider()).toHaveValue("10");
});

it("returns to the real value when a commit is not accepted", () => {
  render(<Harness value={10} commit={vi.fn()} />);
  move(20); wait(SETTLE_MS);
  expect(slider()).toHaveValue("20");
  wait(3000);
  expect(slider()).toHaveValue("10");
});
