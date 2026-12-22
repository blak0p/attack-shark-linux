import { useEffect, useRef, type CSSProperties } from "react";
import { useTranslation } from "react-i18next";

export type DpiWheelProps = {
  label: string;
  value: number;
  color: string;
  disabled?: boolean;
  onChange: (value: number) => void;
  /** A pointer went down on the wheel; it may stay still for a while. */
  onHold?: () => void;
};

const MIN = 50;
const MAX = 26000;
const STEP = 50;
// Drawing size in design pixels; the canvas is scaled to its displayed width.
const WIDTH = 640;
const HEIGHT = 136;
const PIXELS_PER_OCTAVE = 124;
const MARKS = [50, 100, 200, 400, 800, 1600, 3200, 6400, 12800, 26000];

const position = (value: number) => Math.log2(value / MIN);
const stepped = (value: number) => Math.min(MAX, Math.max(MIN, Math.round(value / STEP) * STEP));
const hex = (color: string) => {
  if (color.startsWith("#")) return color;
  const channels = color.match(/\d+/g) ?? ["255", "255", "255"];
  return `#${channels.slice(0, 3).map((channel) => Number(channel).toString(16).padStart(2, "0")).join("")}`;
};

function draw(canvas: HTMLCanvasElement, shown: number, color: string) {
  // jsdom has no canvas implementation.
  if (!window.CanvasRenderingContext2D) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const k = ((window.devicePixelRatio || 1) * (canvas.clientWidth || WIDTH)) / WIDTH;
  if (canvas.width !== Math.round(WIDTH * k)) {
    canvas.width = Math.round(WIDTH * k);
    canvas.height = Math.round(HEIGHT * k);
  }
  ctx.setTransform(k, 0, 0, k, 0, 0);
  ctx.clearRect(0, 0, WIDTH, HEIGHT);
  const cx = WIDTH / 2;
  const x = (value: number) => cx + (position(value) - shown) * PIXELS_PER_OCTAVE;
  const edge = (at: number) => Math.max(0, Math.min(1, (1 - Math.abs(at - cx) / cx) * 2.4));
  const gradient = (g: CanvasGradient, stops: [number, string][]) => {
    stops.forEach(([at, stop]) => g.addColorStop(at, stop));
    return g;
  };

  for (let octave = MIN; octave < MAX; octave *= 2) {
    for (let i = 0; i < 8; i++) {
      const value = octave * (1 + i / 8);
      const at = x(value);
      if (value > MAX || at < 0 || at > WIDTH) continue;
      ctx.globalAlpha = edge(at) * (i ? 0.4 : 0.85);
      ctx.fillStyle = "#d8d6d2";
      ctx.fillRect(at - 0.5, i ? (i === 4 ? 22 : 25) : 19, 1, i ? (i === 4 ? 11 : 8) : 14);
    }
  }
  ctx.textAlign = "center";
  ctx.font = `500 11.5px ${getComputedStyle(canvas).fontFamily}`;
  for (const value of MARKS) {
    const at = x(value);
    if (at < -30 || at > WIDTH + 30) continue;
    ctx.globalAlpha = edge(at);
    ctx.fillStyle = "#b9b7b2";
    ctx.fillText(value.toLocaleString("en-US"), at, 12);
  }
  ctx.globalAlpha = 1;

  const y = 44;
  const height = 72;
  const radius = (cx - 18) / Math.sin(1.25);
  const drum = () => {
    ctx.beginPath();
    ctx.moveTo(28, y + 9);
    ctx.quadraticCurveTo(cx, y - 8, WIDTH - 28, y + 9);
    ctx.quadraticCurveTo(WIDTH - 10, y + height / 2, WIDTH - 28, y + height - 9);
    ctx.quadraticCurveTo(cx, y + height + 8, 28, y + height - 9);
    ctx.quadraticCurveTo(10, y + height / 2, 28, y + 9);
    ctx.closePath();
  };
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,.8)";
  ctx.shadowBlur = 18 * k;
  ctx.shadowOffsetY = 10 * k;
  drum();
  ctx.fillStyle = "#0a0a0b";
  ctx.fill();
  ctx.restore();

  ctx.save();
  drum();
  ctx.clip();
  const pitch = 10;
  const offset = -shown * PIXELS_PER_OCTAVE;
  for (let n = Math.floor((-1.3 * radius - offset) / pitch); n * pitch + offset < 1.3 * radius; n++) {
    const angle = (n * pitch + offset) / radius;
    if (Math.abs(angle) > 1.27) continue;
    const c = Math.cos(angle);
    const at = cx + radius * Math.sin(angle);
    const width = pitch * c * 0.56;
    const light = Math.round(22 + 68 * c * c);
    ctx.fillStyle = `rgb(${light},${light + 1},${light + 5})`;
    ctx.fillRect(at - width / 2, y - 8, width, height + 16);
    ctx.fillStyle = `rgba(255,255,255,${0.42 * c * c})`;
    ctx.fillRect(at - width / 2, y - 8, 1.2, height + 16);
  }
  ctx.fillStyle = gradient(ctx.createLinearGradient(0, y, 0, y + height), [
    [0, "rgba(0,0,0,.55)"], [0.17, "rgba(255,255,255,.1)"], [0.3, "rgba(255,255,255,.2)"],
    [0.5, "rgba(0,0,0,.08)"], [0.8, "rgba(0,0,0,.6)"], [1, "rgba(0,0,0,.82)"],
  ]);
  ctx.fillRect(0, y - 8, WIDTH, height + 16);
  // Stage light catching the upper ribs.
  ctx.save();
  ctx.translate(cx, y - 10);
  ctx.scale(1, 0.34);
  ctx.globalCompositeOperation = "screen";
  ctx.fillStyle = gradient(ctx.createRadialGradient(0, 0, 0, 0, 0, 260), [
    [0, `${color}bb`], [0.18, `${color}99`], [0.45, `${color}38`], [1, `${color}00`],
  ]);
  ctx.fillRect(-cx, -10, WIDTH, 260);
  ctx.restore();
  ctx.fillStyle = gradient(ctx.createLinearGradient(0, 0, WIDTH, 0), [
    [0, "rgba(0,0,0,.92)"], [0.24, "rgba(0,0,0,0)"], [0.76, "rgba(0,0,0,0)"], [1, "rgba(0,0,0,.92)"],
  ]);
  ctx.fillRect(0, y - 8, WIDTH, height + 16);
  ctx.restore();

  const edgeLight = (from: number, control: number, stroke: string, width: number, blur: number) => {
    ctx.save();
    ctx.strokeStyle = gradient(ctx.createLinearGradient(28, 0, WIDTH - 28, 0), [
      [0, `${stroke}00`], [0.5, stroke], [1, `${stroke}00`],
    ]);
    ctx.lineWidth = width;
    ctx.shadowColor = stroke;
    ctx.shadowBlur = blur * k;
    ctx.beginPath();
    ctx.moveTo(28, from);
    ctx.quadraticCurveTo(cx, control, WIDTH - 28, from);
    ctx.stroke();
    ctx.restore();
  };
  edgeLight(y + 9, y - 8, color, 1.8, 9);
  edgeLight(y + height - 9, y + height + 8, "#8f9096", 1, 0);
  ctx.fillStyle = "#fff";
  ctx.beginPath();
  ctx.moveTo(cx - 7, 28);
  ctx.lineTo(cx + 7, 28);
  ctx.lineTo(cx, 38);
  ctx.fill();
  ctx.fillRect(cx - 1.25, y + 1, 2.5, 14);
  ctx.fillRect(cx - 1.25, y + height - 15, 2.5, 14);
}

export function DpiWheel({ label, value, color, disabled = false, onChange, onHold }: DpiWheelProps) {
  const { t } = useTranslation();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const shown = useRef(position(value));
  const drag = useRef<{ x: number; from: number } | null>(null);
  const colorRef = useRef(hex(color));
  colorRef.current = hex(color);
  // The last value sent or received, so quick wheel ticks do not wait for a render.
  const latest = useRef(value);

  const send = (next: number) => {
    const clamped = stepped(next);
    if (clamped === latest.current) return;
    latest.current = clamped;
    onChange(clamped);
  };
  const sendRef = useRef(send);
  sendRef.current = send;

  useEffect(() => {
    latest.current = value;
  }, [value]);

  useEffect(() => {
    const canvas = canvasRef.current!;
    const target = position(value);
    const paint = () => draw(canvas, shown.current, colorRef.current);
    if (drag.current || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      if (!drag.current) shown.current = target;
      paint();
      return;
    }
    const from = shown.current;
    const start = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const u = Math.min(1, Math.max(0, (now - start) / 500));
      shown.current = from + (target - from) * (1 - (1 - u) ** 4);
      paint();
      if (u < 1) frame = requestAnimationFrame(step);
    });
    paint();
    return () => cancelAnimationFrame(frame);
  }, [value, color]);

  useEffect(() => {
    const canvas = canvasRef.current!;
    const paint = () => draw(canvas, shown.current, colorRef.current);
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(paint);
    observer?.observe(canvas);
    void document.fonts?.ready.then(paint);
    return () => observer?.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current!;
    // React's wheel listener is passive, so it cannot stop the page from scrolling.
    const onWheel = (event: WheelEvent) => {
      if (disabled || event.deltaY === 0) return;
      event.preventDefault();
      sendRef.current(latest.current + (event.deltaY < 0 ? STEP : -STEP));
    };
    canvas.addEventListener("wheel", onWheel, { passive: false });
    return () => canvas.removeEventListener("wheel", onWheel);
  }, [disabled]);

  const endDrag = () => {
    if (!drag.current) return;
    drag.current = null;
    shown.current = position(latest.current);
    draw(canvasRef.current!, shown.current, colorRef.current);
  };

  return (
    <div className={`dpi-wheel${disabled ? " is-disabled" : ""}`}>
      <button type="button" className="wheel-step" aria-label={t("dpi.decrease")} disabled={disabled} onClick={() => send(latest.current - STEP)}>
        −
      </button>
      <div className="wheel-face" onPointerDown={disabled ? undefined : onHold}>
        <input
          ref={inputRef}
          type="range"
          className="stage-slider"
          aria-label={label}
          min={MIN}
          max={MAX}
          step={STEP}
          value={value}
          disabled={disabled}
          onChange={(event) => onChange(Number(event.target.value))}
          style={{ "--fill": `${Math.round(((value - MIN) / (MAX - MIN)) * 1000) / 10}%`, "--stage-color": color } as CSSProperties}
        />
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          onPointerDown={(event) => {
            if (disabled || event.button !== 0) return;
            event.preventDefault();
            inputRef.current?.focus({ preventScroll: true });
            event.currentTarget.setPointerCapture?.(event.pointerId);
            drag.current = { x: event.clientX, from: shown.current };
          }}
          onPointerMove={(event) => {
            if (disabled || !drag.current) return;
            const scale = WIDTH / (event.currentTarget.clientWidth || WIDTH);
            const moved = ((event.clientX - drag.current.x) * scale) / PIXELS_PER_OCTAVE;
            shown.current = Math.min(position(MAX), Math.max(0, drag.current.from - moved));
            send(MIN * 2 ** shown.current);
            draw(event.currentTarget, shown.current, colorRef.current);
          }}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
        />
      </div>
      <button type="button" className="wheel-step" aria-label={t("dpi.increase")} disabled={disabled} onClick={() => send(latest.current + STEP)}>
        +
      </button>
      <p className="wheel-hint">{t("dpi.wheelHint")}</p>
    </div>
  );
}
