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
    document.body.innerHTML += '<button class="stage"></button>';
    pointer("click", {}, document.querySelector(".stage")!);
    wait(300);
    move(view, 3);
    expect(view.result.current).toEqual([]);
  });

  it("still flashes for a DPI button right after an unrelated click", () => {
    const view = observe(2);
    pointer("click");
    move(view, 3);
    expect(view.result.current).toEqual([6]);
  });

  it("does not flash on first load", () => {
    const view = renderHook(({ stage }) => usePressedButtons(remapWith(), stage), { initialProps: { stage: null as number | null } });
    segments(3);
    view.rerender({ stage: 4 });
    expect(view.result.current).toEqual([]);
  });
});

describe("buttons read from the mouse", () => {
  // Buttons bits as captured: left 1, right 2, middle 4, backward 8, forward 16.
  function mouse(available = true) {
    let send = (_: { Buttons: number; Wheel: number }) => {};
    const service = {
      WatchPointer: vi.fn().mockResolvedValue(available),
      OnPointerInput: vi.fn((callback: typeof send) => { send = callback; return () => {}; }),
    };
    return { service, input: (Buttons: number, Wheel = 0) => act(() => send({ Buttons, Wheel })) };
  }
  const clickMacro = { MacroAppliedDrafts: { 6: { ID: "a", Name: "Click", Button: 6, Repeat: 1, Mode: 1, Events: [
    { type: "mouse_left", action: "down", delay_ms: 0 }, { type: "mouse_left", action: "up", delay_ms: 0 }] } } } as unknown as Partial<RemapSnapshot>;

  beforeEach(() => { vi.spyOn(document, "hasFocus").mockReturnValue(true); });

  it.each([[1, 1], [2, 2], [4, 3], [16, 4], [8, 5]])("buttons %i light physical button %i", (mask, physical) => {
    const { service, input } = mouse();
    const { result } = renderHook(() => usePressedButtons(remapWith(), null, service));
    input(mask);
    expect(result.current).toEqual([physical]);
    wait(200);
    input(0);
    expect(result.current).toEqual([]);
  });

  it("ignores the left click WebKitGTK reports for a side button", () => {
    const { service, input } = mouse();
    const { result } = renderHook(() => usePressedButtons(remapWith(), null, service));
    input(16);
    down(0);
    expect(result.current).toEqual([4]);
  });

  it("lights the macro button, not the left one, while its macro clicks", () => {
    const { service, input } = mouse();
    const { result } = renderHook(() => usePressedButtons(remapWith({}, clickMacro), null, service));
    for (let click = 0; click < 10; click++) {
      input(1); wait(9); input(0);
      expect(result.current).toEqual([6]);
      wait(20);
    }
    wait(150);
    expect(result.current).toEqual([]);
  });

  it("still lights the left button for a finger click while a macro is assigned", () => {
    const { service, input } = mouse();
    const { result } = renderHook(() => usePressedButtons(remapWith({}, clickMacro), null, service));
    input(1); wait(70);
    expect(result.current).toEqual([1]);
    wait(100); input(0);
    expect(result.current).toEqual([]);
  });

  it("asks for the buttons only while the window has focus", () => {
    const { service } = mouse();
    renderHook(() => usePressedButtons(remapWith(), null, service));
    expect(service.WatchPointer).toHaveBeenCalledTimes(1);
    wait(2000);
    expect(service.WatchPointer).toHaveBeenCalledTimes(2);
    vi.mocked(document.hasFocus).mockReturnValue(false);
    wait(6000);
    expect(service.WatchPointer).toHaveBeenCalledTimes(2);
  });

  it("falls back to the window when the mouse cannot be read", async () => {
    const { service } = mouse(false);
    const { result } = renderHook(() => usePressedButtons(remapWith(), null, service));
    await act(async () => {});
    down(1);
    expect(result.current).toEqual([3]);
  });

  it("turns the wheel with the mouse, and with the page once the mouse cannot be read", async () => {
    const { service, input } = mouse();
    let turn = 0;
    const page = (deltaY: number) => act(() => { window.dispatchEvent(new WheelEvent("wheel", { deltaY })); });
    renderHook(() => usePressedButtons(remapWith(), null, service, (steps) => { turn += steps; }));
    page(100);
    expect(turn).toBe(-1);
    input(0, 1); input(0, 1); page(-100);
    expect(turn).toBe(1);
    service.WatchPointer.mockResolvedValue(false);
    await act(async () => { await vi.advanceTimersByTimeAsync(2000); });
    page(-100);
    expect(turn).toBe(2);
  });

  it("releases a press the page saw before the first mouse event", () => {
    const { service, input } = mouse();
    const { result } = renderHook(() => usePressedButtons(remapWith(), null, service));
    down(0); input(0); up(0); wait(200);
    expect(result.current).toEqual([]);
  });

  it("drops held buttons when the mouse stops being readable, and lights them again later", async () => {
    const { service, input } = mouse();
    const { result } = renderHook(() => usePressedButtons(remapWith(), null, service));
    input(2);
    service.WatchPointer.mockResolvedValue(false);
    await act(async () => { await vi.advanceTimersByTimeAsync(2000); });
    expect(result.current).toEqual([]);
    input(2);
    expect(result.current).toEqual([2]);
  });

  it("keeps the macro button steadily lit while its macro clicks", () => {
    const { service, input } = mouse();
    const { result } = renderHook(() => usePressedButtons(remapWith({}, clickMacro), null, service));
    input(1); wait(9); input(0);
    for (let ms = 0; ms < 800; ms++) {
      if (ms % 29 === 20) input(1);
      if (ms % 29 === 0 && ms) input(0);
      wait(1);
      expect(result.current).toEqual([6]);
    }
  });
});
