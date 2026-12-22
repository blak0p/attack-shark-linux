import { useCallback, useEffect, useRef, useState } from "react";

/** Pause after the last movement before the value is sent. */
export const SETTLE_MS = 500;
/** How long the sent value stays visible while the workspace accepts it. */
const ACCEPT_MS = 2000;

/**
 * Lets a control move freely and commits one value once it stops. Every commit writes to the
 * mouse and blocks the workspace, so committing each step would interrupt the gesture.
 * `scope` names what the value belongs to (for example the DPI stage).
 */
export function useSettledValue<T extends string | number, S>(value: T, scope: S, commit: (value: T, scope: S) => void, disabled = false) {
  const [draft, setDraft] = useState<T | null>(null);
  const pending = useRef<{ value: T; scope: S } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const release = useRef<(() => void) | undefined>(undefined);
  const latest = useRef({ value, commit });
  latest.current = { value, commit };

  const flush = useCallback(() => {
    clearTimeout(timer.current);
    const next = pending.current;
    pending.current = null;
    if (!next || next.value === latest.current.value) { setDraft(null); return; }
    timer.current = setTimeout(() => setDraft(null), ACCEPT_MS);
    latest.current.commit(next.value, next.scope);
  }, []);
  const settle = useCallback(() => {
    clearTimeout(timer.current);
    if (!release.current) timer.current = setTimeout(flush, SETTLE_MS);
  }, [flush]);

  const change = useCallback((next: T) => {
    if (disabled) return;
    pending.current = { value: next, scope };
    setDraft(next);
    settle();
  }, [disabled, scope, settle]);

  /** Call on pointerdown: nothing is sent until that pointer is released. */
  const hold = useCallback(() => {
    if (release.current) return;
    const events = ["pointerup", "pointercancel", "mouseup", "blur"];
    const end = () => {
      events.forEach((name) => window.removeEventListener(name, end));
      release.current = undefined;
      if (pending.current) settle();
    };
    release.current = end;
    events.forEach((name) => window.addEventListener(name, end));
    clearTimeout(timer.current);
  }, [settle]);

  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    // The pending value belongs to the previous scope, whose current value is no longer known here.
    const next = pending.current;
    pending.current = null;
    clearTimeout(timer.current);
    setDraft(null);
    if (next) latest.current.commit(next.value, next.scope);
  }, [scope]);
  const seen = useRef(value);
  useEffect(() => {
    // Nothing changed on mount, and a movement may already be pending by then.
    if (seen.current === value) return;
    seen.current = value;
    // Set elsewhere (a profile, the mouse, or this commit accepted): that value wins.
    pending.current = null;
    clearTimeout(timer.current);
    setDraft(null);
  }, [value]);
  useEffect(() => {
    if (!disabled) return;
    pending.current = null;
    clearTimeout(timer.current);
    setDraft(null);
  }, [disabled]);
  useEffect(() => () => {
    release.current?.();
    clearTimeout(timer.current);
    const next = pending.current;
    pending.current = null;
    if (next && next.value !== latest.current.value) latest.current.commit(next.value, next.scope);
  }, []);

  return { value: draft ?? value, change, hold };
}
