import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { useSettledValue } from "../../hooks/useSettledValue";

type HSV = [hue: number, saturation: number, brightness: number];

const PRESETS = [
  ["#ff0000", "red"], ["#00ff00", "green"], ["#0000ff", "blue"], ["#ffff00", "yellow"],
  ["#00ffff", "cyan"], ["#ff00ff", "magenta"], ["#ff7f00", "orange"], ["#ffffff", "white"],
] as const;

const unit = (value: number) => Math.min(1, Math.max(0, value));

const toHex = ([hue, saturation, brightness]: HSV) => {
  const channel = (n: number) => {
    const k = (n + hue / 60) % 6;
    return Math.round(255 * (brightness - brightness * saturation * Math.max(0, Math.min(k, 4 - k, 1))));
  };
  return `#${[channel(5), channel(3), channel(1)].map((byte) => byte.toString(16).padStart(2, "0")).join("")}`;
};

const toHSV = (hex: string): HSV => {
  const [r, g, b] = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const range = max - Math.min(r, g, b);
  const sector = !range ? 0 : max === r ? ((g - b) / range) % 6 : max === g ? (b - r) / range + 2 : (r - g) / range + 4;
  return [(sector * 60 + 360) % 360, max ? range / max : 0, max];
};

export type ColorWellProps<S> = {
  label: string;
  /** Lowercase #rrggbb. */
  value: string;
  /** What the color belongs to; returned with it on commit. */
  scope: S;
  disabled?: boolean;
  onCommit(color: string, scope: S): void;
};

/** A color swatch that opens the app's own picker; WebKitGTK would open a system dialog. */
export function ColorWell<S>({ label, value, scope, disabled = false, onCommit }: ColorWellProps<S>) {
  // Remembers what it was opened for, so it closes when that changes or the control is disabled.
  const [openFor, setOpenFor] = useState<{ scope: S } | null>(null);
  const open = !!openFor && !disabled && Object.is(openFor.scope, scope);
  if (openFor && !open) setOpenFor(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const color = useSettledValue(value, scope, onCommit, disabled);

  const close = () => { setOpenFor(null); trigger.current?.focus(); };

  return (
    <>
      <button ref={trigger} type="button" className="color-well" disabled={disabled} aria-haspopup="dialog" aria-expanded={open}
        onClick={() => setOpenFor(open ? null : { scope })}>
        <i aria-hidden="true" style={{ backgroundColor: color.value }} />
        {label}
      </button>
      {open && trigger.current && createPortal(
        <Picker label={label} color={color.value} anchor={trigger.current} onChange={color.change} onHold={color.hold} onClose={close} onDismiss={() => setOpenFor(null)} />,
        document.body,
      )}
    </>
  );
}

function Picker({ label, color, anchor, onChange, onHold, onClose, onDismiss }: {
  label: string; color: string; anchor: HTMLElement;
  onChange(color: string): void; onHold(): void; onClose(): void; onDismiss(): void;
}) {
  const { t } = useTranslation();
  const panel = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLDivElement>(null);
  // Hue survives greys, where the color alone cannot tell it.
  const [hsv, setHSV] = useState<HSV>(() => toHSV(color));
  const [text, setText] = useState(color);
  const [position, setPosition] = useState({ left: 0, top: 0 });

  useEffect(() => {
    if (toHex(hsv) === color) return;
    setHSV(toHSV(color));
    setText(color);
  }, [color]);

  const pick = (next: HSV, typed?: string) => {
    setHSV(next);
    setText(typed ?? toHex(next));
    onChange(toHex(next));
  };

  useLayoutEffect(() => {
    const place = () => {
      const at = anchor.getBoundingClientRect();
      const { offsetWidth: width, offsetHeight: height } = panel.current!;
      const below = at.bottom + 8;
      setPosition({
        left: Math.max(8, Math.min(at.left, window.innerWidth - width - 8)),
        top: below + height <= window.innerHeight - 8 ? below : Math.max(8, at.top - height - 8),
      });
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => { window.removeEventListener("resize", place); window.removeEventListener("scroll", place, true); };
  }, [anchor]);

  useEffect(() => {
    field.current?.focus({ preventScroll: true });
    const outside = (event: Event) => {
      const target = event.target as Node;
      if (!panel.current?.contains(target) && !anchor.contains(target)) onDismiss();
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [anchor]);

  const drag = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    pick([hsv[0], unit((event.clientX - box.left) / box.width), 1 - unit((event.clientY - box.top) / box.height)]);
  };
  const nudge = (event: KeyboardEvent) => {
    const step = ({ ArrowLeft: [-0.05, 0], ArrowRight: [0.05, 0], ArrowUp: [0, 0.05], ArrowDown: [0, -0.05], Home: [-1, 0], End: [1, 0] } as Record<string, number[]>)[event.key];
    if (!step) return;
    event.preventDefault();
    pick([hsv[0], unit(hsv[1] + step[0]), unit(hsv[2] + step[1])]);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); onClose(); }
    if (event.key !== "Tab") return;
    // The panel lives outside the workspace, so Tab stays in it until it closes.
    const stops = [...panel.current!.querySelectorAll<HTMLElement>("[tabindex='0'], input, button")];
    event.preventDefault();
    stops[(stops.indexOf(document.activeElement as HTMLElement) + (event.shiftKey ? -1 : 1) + stops.length) % stops.length].focus();
  };

  const saturation = Math.round(hsv[1] * 100);
  const brightness = Math.round(hsv[2] * 100);
  return (
    <div ref={panel} className="color-picker" role="dialog" aria-label={label} style={position} onKeyDown={onKeyDown} onPointerDown={onHold}>
      <div ref={field} className="color-field" role="slider" tabIndex={0} aria-label={t("color.field")} aria-valuemin={0} aria-valuemax={100}
        aria-valuenow={saturation} aria-valuetext={t("color.fieldValue", { saturation, brightness })}
        style={{ "--hue": `hsl(${hsv[0]} 100% 50%)` } as CSSProperties}
        onKeyDown={nudge}
        onPointerDown={(event) => { event.currentTarget.setPointerCapture?.(event.pointerId); drag(event); }}
        onPointerMove={(event) => { if (event.currentTarget.hasPointerCapture?.(event.pointerId)) drag(event); }}>
        <i style={{ left: `${saturation}%`, top: `${100 - brightness}%`, backgroundColor: toHex(hsv) }} />
      </div>
      <input type="range" className="color-hue" min={0} max={359} step={1} aria-label={t("color.hue")} value={Math.round(hsv[0]) % 360}
        onChange={(event) => pick([Number(event.target.value), hsv[1] || 1, hsv[2] || 1])} />
      <div className="color-presets" role="group" aria-label={t("color.presets")}>
        {PRESETS.map(([hex, name]) => (
          <button key={hex} type="button" aria-label={t(`color.names.${name}`)} aria-pressed={toHex(hsv) === hex}
            style={{ "--c": hex } as CSSProperties} onClick={() => pick(toHSV(hex))} />
        ))}
      </div>
      <div className="color-hex">
        <input type="text" className="input" maxLength={7} spellCheck={false} aria-label={t("color.hex")} value={text}
          onChange={(event) => {
            const typed = event.target.value;
            if (/^#[0-9a-f]{6}$/i.test(typed)) pick(toHSV(typed), typed);
            else setText(typed);
          }} />
        <button type="button" className="button" onClick={onClose}>{t("color.done")}</button>
      </div>
    </div>
  );
}
