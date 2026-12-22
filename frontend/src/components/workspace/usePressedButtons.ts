import { useEffect, useRef, useState } from "react";
import type { RemapAction, RemapSnapshot } from "../../desktop-contract";

const DEFAULT_ACTIONS: RemapAction[] = ["left", "right", "middle", "forward", "backward", "dpi_plus", "dpi_minus"];
// DOM `button` order, and the `buttons` bit of each.
const DOM_ACTIONS: RemapAction[] = ["left", "middle", "right", "backward", "forward"];
const DOM_BITS = [1, 4, 2, 8, 16];
const MIN_LIT_MS = 120;
const FLASH_MS = 250;
// A stage change this soon after input inside the window was chosen in the app.
const APP_INPUT_MS = 1500;

/** Held DOM buttons, each kept at least MIN_LIT_MS so a quick click is visible. */
function useHeldButtons(): number[] {
  const [lit, setLit] = useState<number[]>([]);

  useEffect(() => {
    const since = new Map<number, number>();
    const releases = new Map<number, ReturnType<typeof setTimeout>>();
    const publish = () => setLit([...since.keys()]);
    const drop = (button: number) => { since.delete(button); releases.delete(button); publish(); };
    const sync = (mask: number) => {
      DOM_BITS.forEach((bit, button) => {
        if (mask & bit) {
          clearTimeout(releases.get(button));
          releases.delete(button);
          if (!since.has(button)) { since.set(button, Date.now()); publish(); }
        } else if (since.has(button) && !releases.has(button)) {
          const left = since.get(button)! + MIN_LIT_MS - Date.now();
          if (left <= 0) drop(button);
          else releases.set(button, setTimeout(() => drop(button), left));
        }
      });
    };
    const clear = () => {
      releases.forEach(clearTimeout);
      releases.clear();
      since.clear();
      publish();
    };
    // Capture also delivers every element's blur; only the window losing focus releases the buttons.
    const onBlur = (event: Event) => { if (!(event.target instanceof Node)) clear(); };
    const onPointer = (event: Event) => {
      const { pointerType, button, buttons, type } = event as PointerEvent;
      if (pointerType !== "mouse") return;
      const changed = DOM_BITS[button] ?? 0;
      // Some engines omit the side buttons from `buttons` on the event that changes them.
      sync(type === "pointerdown" ? buttons | changed : type === "pointerup" ? buttons & ~changed : buttons);
    };
    const options = { capture: true, passive: true };
    const listeners: [EventTarget, string, EventListener][] = [
      [window, "pointerdown", onPointer], [window, "pointerup", onPointer], [window, "pointermove", onPointer],
      [window, "pointercancel", clear], [window, "blur", onBlur], [document, "visibilitychange", clear],
    ];
    listeners.forEach(([target, type, listener]) => target.addEventListener(type, listener, options));
    return () => {
      listeners.forEach(([target, type, listener]) => target.removeEventListener(type, listener, options));
      releases.forEach(clearTimeout);
    };
  }, []);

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
    const mark = () => { appInput.current = Date.now(); };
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

/** Feeds the scene's pressed-button highlight with physical button numbers 1-7. */
export function usePressedButtons(remap?: RemapSnapshot | null, observedStage?: number | null): number[] {
  const held = useHeldButtons();
  const flash = useStageFlash(observedStage);
  const actions = new Set<RemapAction>(held.map((button) => DOM_ACTIONS[button]));
  if (flash) actions.add(flash);
  const macros = Object.keys(remap?.MacroAppliedDrafts ?? {}).map(Number);
  if (!macros.length && remap?.MacroApplied) macros.push(remap.MacroApplied.Button);
  return DEFAULT_ACTIONS.flatMap((fallback, index) => {
    const button = index + 1;
    const action = remap?.Applied.Buttons.find((candidate) => candidate.Button === button)?.Action ?? fallback;
    return !macros.includes(button) && actions.has(action) ? [button] : [];
  });
}
