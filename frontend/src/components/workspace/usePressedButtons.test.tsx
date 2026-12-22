// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { RemapSnapshot } from "../../desktop-contract";
import { usePressedButtons } from "./usePressedButtons";

const defaults = ["left", "right", "middle", "forward", "backward", null, null];

function remapWith(applied: Record<number, string> = {}, extra: Partial<RemapSnapshot> = {}): RemapSnapshot {
  const Buttons = defaults.map((action, index) => ({ Button: index + 1, Action: applied[index + 1] ?? action, PreservedDefault: "" }));
  return { Applied: { Buttons }, Pending: { Buttons }, ...extra } as unknown as RemapSnapshot;
}

function pointer(type: string, init: { button?: number; buttons?: number; pointerType?: string } = {}, target: EventTarget = window) {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, button: init.button ?? 0, buttons: init.buttons ?? 0 });
  Object.defineProperty(event, "pointerType", { value: init.pointerType ?? "mouse" });
  act(() => { target.dispatchEvent(event); });
  return event;
}

const bits = [1, 4, 2, 8, 16];
const down = (button: number, buttons = bits[button]) => pointer("pointerdown", { button, buttons });
const up = (button: number, buttons = 0) => pointer("pointerup", { button, buttons });
const wait = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });

/** Stands in for the scene's enabled-stage segments. */
function segments(active: number, count = 6) {
  document.body.innerHTML = `<div class="scene-segments">${Array.from({ length: count },
    (_, index) => `<i class="${index === active ? "is-active" : ""}"></i>`).join("")}</div>`;
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); document.body.innerHTML = ""; });

describe("held buttons", () => {
  it.each([[0, 1], [1, 3], [2, 2], [3, 5], [4, 4]])("DOM button %i lights physical button %i", (dom, physical) => {
    const { result } = renderHook(() => usePressedButtons(remapWith()));
    down(dom);
    expect(result.current).toEqual([physical]);
    wait(200);
    up(dom);
    expect(result.current).toEqual([]);
  });

  it("follows the applied action, not the pending one", () => {
    const remap = remapWith({ 6: "forward", 4: "fire" });
    remap.Pending = remapWith({ 7: "forward" }).Pending;
    const { result } = renderHook(() => usePressedButtons(remap));
    down(4);
    expect(result.current).toEqual([6]);
  });

  it("lights every button that shares the action", () => {
    const { result } = renderHook(() => usePressedButtons(remapWith({ 6: "left" })));
    down(0);
    expect(result.current).toEqual([1, 6]);
  });

  it("does not treat a button with an applied macro as an action", () => {
    const drafts = renderHook(() => usePressedButtons(remapWith({}, { MacroAppliedDrafts: { 1: {} as never } })));
    down(0);
    expect(drafts.result.current).toEqual([]);
    drafts.unmount();
    const single = renderHook(() => usePressedButtons(remapWith({ 6: "left" }, { MacroApplied: { Button: 6 } as never })));
    down(0);
    expect(single.result.current).toEqual([1]);
  });

  it("uses the defaults without a remap snapshot", () => {
    const { result } = renderHook(() => usePressedButtons(undefined));
    down(3);
    expect(result.current).toEqual([5]);
  });

  it("tracks chorded presses and releases reported as pointermove", () => {
    const { result } = renderHook(() => usePressedButtons(remapWith()));
    down(0);
    pointer("pointermove", { button: 2, buttons: 3 });
    expect(result.current).toEqual([1, 2]);
    wait(200);
    pointer("pointermove", { button: 0, buttons: 2 });
    expect(result.current).toEqual([2]);
  });

  it("keeps a quick click lit for 120 ms", () => {
    const { result } = renderHook(() => usePressedButtons(remapWith()));
    down(0);
    wait(10);
    up(0);
    wait(100);
    expect(result.current).toEqual([1]);
    wait(20);
    expect(result.current).toEqual([]);
  });

  it.each(["blur", "pointercancel", "visibilitychange"])("clears on %s", (type) => {
    const { result } = renderHook(() => usePressedButtons(remapWith()));
    down(0);
    if (type === "visibilitychange") act(() => { document.dispatchEvent(new Event(type)); });
    else pointer(type);
    expect(result.current).toEqual([]);
  });

  it("stays lit when the click only moves focus between elements", () => {
    const input = document.body.appendChild(document.createElement("input"));
    input.focus();
    const { result } = renderHook(() => usePressedButtons(remapWith()));
    down(0);
    act(() => input.blur());
    expect(result.current).toEqual([1]);
  });

  it("ignores touch and pen", () => {
    const { result } = renderHook(() => usePressedButtons(remapWith()));
    pointer("pointerdown", { buttons: 1, pointerType: "touch" });
    expect(result.current).toEqual([]);
  });

  it("observes in capture phase without preventing or stopping events", () => {
    const child = document.body.appendChild(document.createElement("div"));
    child.addEventListener("pointerdown", (event) => event.stopPropagation());
    const reached = vi.fn();
    child.addEventListener("pointerdown", reached);
    const { result } = renderHook(() => usePressedButtons(remapWith()));
    const event = pointer("pointerdown", { buttons: 1 }, child);
    expect(result.current).toEqual([1]);
    expect(event.defaultPrevented).toBe(false);
    expect(reached).toHaveBeenCalledOnce();
  });

  it("removes every listener on unmount", () => {
    const spies = [window, document].map((target) => ({ added: vi.spyOn(target, "addEventListener"), removed: vi.spyOn(target, "removeEventListener") }));
    const { unmount } = renderHook(() => usePressedButtons(remapWith()));
    const added = spies.map((spy) => spy.added.mock.calls.map(([type, listener]) => [type, listener]));
    unmount();
    expect(added[0].length).toBeGreaterThan(0);
    spies.forEach((spy, index) => added[index].forEach(([type, listener]) =>
      expect(spy.removed.mock.calls.some((call) => call[0] === type && call[1] === listener)).toBe(true)));
  });
});

describe("observed stage flash", () => {
  function observe(from: number, count = 6) {
    segments(from, count);
    return renderHook(({ stage }) => usePressedButtons(remapWith(), stage), { initialProps: { stage: null as number | null } });
  }
  const move = (view: ReturnType<typeof observe>, position: number, count = 6) => {
    segments(position, count);
    view.rerender({ stage: position + 1 });
  };

  it.each([
    ["up", 2, 3, 6], ["down", 2, 1, 7], ["up wrapping", 5, 0, 6], ["down wrapping", 0, 5, 7],
  ])("flashes going %s", (_, from, to, button) => {
    const view = observe(from);
    move(view, to);
    expect(view.result.current).toEqual([button]);
    wait(400);
    expect(view.result.current).toEqual([]);
  });

  it("wraps over the enabled stages only", () => {
    const view = observe(2, 3);
    move(view, 0, 3);
    expect(view.result.current).toEqual([6]);
  });

  it("does not flash for a stage selected in the app", () => {
    const view = observe(2);
    pointer("click");
    wait(300);
    move(view, 3);
    expect(view.result.current).toEqual([]);
  });

  it("does not flash on first load", () => {
    const view = renderHook(({ stage }) => usePressedButtons(remapWith(), stage), { initialProps: { stage: null as number | null } });
    segments(3);
    view.rerender({ stage: 4 });
    expect(view.result.current).toEqual([]);
  });
});
