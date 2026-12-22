import { useEffect, useRef, useState } from "react";
import type { MacroDraft, PointerService, RemapAction, RemapSnapshot } from "../../desktop-contract";

const DEFAULT_ACTIONS: RemapAction[] = ["left", "right", "middle", "forward", "backward", "dpi_plus", "dpi_minus"];
// DOM `button` order, and the `buttons` bit of each.
const DOM_ACTIONS: RemapAction[] = ["left", "middle", "right", "backward", "forward"];
const DOM_BITS = [1, 4, 2, 8, 16];
// The macro event of each DOM button.
const MACRO_TYPES = ["mouse_left", "mouse_middle", "mouse_right", "mouse_back", "mouse_forward"];
// Playback holds a click for about 9 ms; the quickest measured finger, for about 70 ms.
const MACRO_CLICK_MS = 25;
// Lit entries from here on are physical buttons running a macro, not DOM buttons.
const MACRO_ENTRY = 100;
// Shorter than the backend lease, so the buttons stay readable while the window is in use.
const WATCH_MS = 2000;
const MIN_LIT_MS = 120;
const FLASH_MS = 250;
// A stage change this soon after input inside the window was chosen in the app.
const APP_INPUT_MS = 1500;

const appliedMacros = (remap?: RemapSnapshot | null): MacroDraft[] => {
  const drafts = Object.entries(remap?.MacroAppliedDrafts ?? {}).map(([button, draft]) => ({ ...draft, Button: Number(button) }));
  return drafts.length || !remap?.MacroApplied ? drafts : [remap.MacroApplied];
};

/**
 * Held buttons, each kept at least MIN_LIT_MS so a quick click is visible. They come from the mouse
 * itself when the backend can read it: WebKitGTK reports the side buttons as left clicks.
 */
function useHeldButtons(macros: MacroDraft[], service?: Partial<PointerService>, onWheel?: (steps: number) => void): number[] {
  const [lit, setLit] = useState<number[]>([]);
  const latestMacros = useRef(macros);
  latestMacros.current = macros;
  const latestWheel = useRef(onWheel);
  latestWheel.current = onWheel;

  useEffect(() => {
    const since = new Map<number, number>();
    const releases = new Map<number, ReturnType<typeof setTimeout>>();
    const publish = () => setLit([...since.keys()]);
    const drop = (button: number) => { since.delete(button); releases.delete(button); publish(); };
    const press = (button: number) => {
      clearTimeout(releases.get(button));
      releases.delete(button);
      if (!since.has(button)) { since.set(button, Date.now()); publish(); }
    };
    const release = (button: number) => {
      if (!since.has(button) || releases.has(button)) return;
      const left = since.get(button)! + MIN_LIT_MS - Date.now();
      if (left <= 0) drop(button);
      else releases.set(button, setTimeout(() => drop(button), left));
    };
    // A running macro clicks many times per second: its button stays lit until the clicks stop.
    const pulse = (button: number) => {
      press(button);
      releases.set(button, setTimeout(() => drop(button), MIN_LIT_MS));
    };
    const sync = (mask: number) => DOM_BITS.forEach((bit, button) => (mask & bit ? press(button) : release(button)));

    // A click a macro can also send waits until its length tells which button it came from.
    const undecided = new Map<number, ReturnType<typeof setTimeout>>();
    let hardware = false;
    let held = 0;
    const onHardware = (mask: number) => {
      // Either source may miss the release of a press the other one saw.
      if (!hardware) { clear(); hardware = true; }
      if (!document.hasFocus()) mask = 0;
      DOM_BITS.forEach((bit, button) => {
        const down = !!(mask & bit);
        if (down === !!(held & bit)) return;
        const sources = latestMacros.current.filter((macro) => macro.Events?.some((event) => event.type === MACRO_TYPES[button]));
        if (down && sources.length) {
          undecided.set(button, setTimeout(() => { undecided.delete(button); press(button); }, MACRO_CLICK_MS));
        } else if (down) {
          press(button);
        } else if (undecided.has(button)) {
          clearTimeout(undecided.get(button));
          undecided.delete(button);
          sources.forEach((macro) => pulse(MACRO_ENTRY + macro.Button));
        } else {
          release(button);
        }
      });
      held = mask;
    };
    const lose = () => { if (hardware) { clear(); hardware = false; } };
    const watch = () => {
      if (!service?.WatchPointer || document.visibilityState === "hidden" || !document.hasFocus()) return;
      service.WatchPointer().then((available) => { if (!available) lose(); }, lose);
    };
    const unsubscribe = service?.OnPointerInput?.((input) => {
      onHardware(input.Buttons);
      if (input.Wheel && document.hasFocus()) latestWheel.current?.(input.Wheel);
    });
    const onPageWheel = (event: Event) => {
      const { deltaY } = event as WheelEvent;
      if (!hardware && deltaY) latestWheel.current?.(-Math.sign(deltaY));
    };
    const renewal = setInterval(watch, WATCH_MS);
    watch();

    const clear = () => {
      undecided.forEach(clearTimeout);
      undecided.clear();
      held = 0;
      releases.forEach(clearTimeout);
      releases.clear();
      since.clear();
      publish();
    };
    // Capture also delivers every element's blur; only the window losing focus releases the buttons.
    const onBlur = (event: Event) => { if (!(event.target instanceof Node)) clear(); };
    const onFocus = (event: Event) => { if (!(event.target instanceof Node)) watch(); };
    const onPointer = (event: Event) => {
      const { pointerType, button, buttons, type } = event as PointerEvent;
      if (pointerType !== "mouse" || hardware) return;
      const changed = DOM_BITS[button] ?? 0;
      // Some engines omit the side buttons from `buttons` on the event that changes them.
      sync(type === "pointerdown" ? buttons | changed : type === "pointerup" ? buttons & ~changed : buttons);
    };
    const options = { capture: true, passive: true };
    const listeners: [EventTarget, string, EventListener][] = [
      [window, "pointerdown", onPointer], [window, "pointerup", onPointer], [window, "pointermove", onPointer],
      [window, "wheel", onPageWheel], [window, "pointercancel", clear], [window, "blur", onBlur], [window, "focus", onFocus], [document, "visibilitychange", clear],
    ];
    listeners.forEach(([target, type, listener]) => target.addEventListener(type, listener, options));
    return () => {
      listeners.forEach(([target, type, listener]) => target.removeEventListener(type, listener, options));
      releases.forEach(clearTimeout);
      undecided.forEach(clearTimeout);
      clearInterval(renewal);
      unsubscribe?.();
    };
  }, [service]);

  return lit;
}

/**
 * The DPI buttons send nothing to the window, so a change of the observed stage stands for them.
 * The direction comes from the scene's enabled-stage segments, already updated when effects run.
 */
function useStageFlash(observedStage?: number | null): RemapAction | null {
  const [flash, setFlash] = useState<{ action: RemapAction } | null>(null);
  const last = useRef<{ stage?: number | null; position: number; count: number }>();
  const appInput = useRef(-Infinity);

  useEffect(() => {
    // Only controls that can change the stage; other clicks must not hide a DPI button press.
    const mark = (event: Event) => {
      if (event.type === "keydown" || (event.target as Element | null)?.closest?.(".stage, [role=menuitem], .reset-confirm")) appInput.current = Date.now();
    };
    const types = ["click", "keydown"];
    types.forEach((type) => window.addEventListener(type, mark, true));
    return () => types.forEach((type) => window.removeEventListener(type, mark, true));
  }, []);

  useEffect(() => {
    const segments = Array.from(document.querySelectorAll(".scene-segments i"));
    const position = segments.findIndex((segment) => segment.classList.contains("is-active"));
    const count = segments.length;
    const previous = last.current;
    last.current = { stage: observedStage, position, count };
    if (observedStage == null || !previous || previous.stage === observedStage) return;
    if (position < 0 || previous.position < 0 || previous.count !== count || previous.position === position) return;
    if (Date.now() - appInput.current < APP_INPUT_MS) return;
    const step = (position - previous.position + count) % count;
    const up = step === 1 || (step !== count - 1 && position > previous.position);
    setFlash({ action: up ? "dpi_plus" : "dpi_minus" });
  });

  useEffect(() => {
    if (!flash) return;
    const timer = setTimeout(() => setFlash(null), FLASH_MS);
    return () => clearTimeout(timer);
  }, [flash]);

  return flash?.action ?? null;
}

/**
 * Feeds the scene's pressed-button highlight with physical button numbers 1-7.
 * onWheel receives wheel steps, up as positive.
 */
export function usePressedButtons(remap?: RemapSnapshot | null, observedStage?: number | null, service?: Partial<PointerService>, onWheel?: (steps: number) => void): number[] {
  const running = appliedMacros(remap);
  const held = useHeldButtons(running, service, onWheel);
  const flash = useStageFlash(observedStage);
  const actions = new Set<RemapAction>(held.filter((entry) => entry < MACRO_ENTRY).map((button) => DOM_ACTIONS[button]));
  if (flash) actions.add(flash);
  const macros = running.map((macro) => macro.Button);
  return DEFAULT_ACTIONS.flatMap((fallback, index) => {
    const button = index + 1;
    const action = remap?.Applied.Buttons.find((candidate) => candidate.Button === button)?.Action ?? fallback;
    return held.includes(MACRO_ENTRY + button) || (!macros.includes(button) && actions.has(action)) ? [button] : [];
  });
}
