import { useEffect, type CSSProperties } from "react";
import photo from "../../assets/x6-top.webp";
import type { WorkspaceViewId } from "./workspace-view-context";

export type SceneLighting = { mode: number; color: string; speed: number };

export type MouseSceneProps = {
  view: WorkspaceViewId;
  stageColors?: string[];
  activeStage?: number;
  lighting?: SceneLighting;
  /** Physical button numbers (1-7) currently held on the real mouse. */
  pressed?: number[];
  /** Wheel steps turned so far, up as positive. */
  wheelTurn?: number;
};

const OFF = 0x00, FIXED = 0x10, BREATHING = 0x20, NEON = 0x30, COLOR_BREATHING = 0x40, BREATHING_DPI = 0x60;
const OWN_HUE = "#b05cff";

// Button anchors in photo pixels (638x1220), in physical button order 1-7.
export const BUTTON_ANCHORS = [[150, 235], [488, 190], [345, 268], [20, 642], [19, 748], [320, 490], [320, 592]] as const;

// Key surfaces in photo pixels, traced on the photo's seams, in the same order.
const BUTTON_SHAPES = [
  "M313 13C230 18 140 52 84 93C52 120 43 155 39 205C33 290 31 360 31 430L33 530Q35 543 52 544L269 549V170Q269 137 300 137H313Z",
  "M325 13C408 18 498 52 554 93C586 120 595 155 599 205C605 290 607 360 607 430L605 530Q603 543 586 544L369 549V170Q369 137 338 137H325Z",
  "M301 137H337Q363 137 363 163V343H275V163Q275 137 301 137Z",
  "M15.5 592.5Q7 594 6.6 603L3.8 681Q4 691 13 692H16Q17 642 15.5 592.5Z",
  "M15.8 698Q4 699 3.8 708L6.4 787Q7 795 10.4 796Q14.5 748 15.8 698Z",
  "M308 445H330Q347 445 347 462V518Q347 535 330 535H308Q291 535 291 518V462Q291 445 308 445Z",
  "M308 547H330Q347 547 347 564V619Q347 636 330 636H308Q291 636 291 619V564Q291 547 308 547Z",
];

export function MouseScene({ view, stageColors = [], activeStage = 0, lighting, pressed = [], wheelTurn = 0 }: MouseSceneProps) {
  const lit = view === "lighting" ? lighting : undefined;
  const hue = lit?.mode === NEON || lit?.mode === COLOR_BREATHING;
  const solid = hue || lit?.mode === FIXED || lit?.mode === BREATHING;
  const breathe = lit?.mode === BREATHING || lit?.mode === COLOR_BREATHING || lit?.mode === BREATHING_DPI;
  const color = (solid ? (hue ? OWN_HUE : lit!.color) : stageColors[activeStage]) ?? "#ffffff";

  // Portaled menus and dialogs share the live color, so it lives on the document.
  useEffect(() => {
    document.documentElement.style.setProperty("--lc", color);
  }, [color]);

  const effects = [lit?.mode === OFF && "is-off", solid && "is-solid", breathe && "is-breathing", hue && "is-hue"]
    .filter(Boolean).join(" ");

  return (
    <div
      className={`mouse-scene ${effects}`}
      aria-hidden="true"
      data-pressed={pressed.join(" ")}
      style={{ "--m": `url("${photo}")`, "--dur": `${[3.6, 2, 1.1][lit?.speed ?? 0] ?? 3.6}s` } as CSSProperties}
    >
      <div className="scene-pool" />
      <div className="scene-mouse">
        <div className="mouse-shadow mouse-mask" />
        <div className="mouse-body"><div className="mouse-photo" /><div className="mouse-shade mouse-mask" /><div className="mouse-under mouse-mask" /></div>
        <div className="mouse-top"><i /></div>
        <div className="mouse-rim"><i /></div>
        <div className="mouse-wheel"><i style={{ backgroundPositionY: `${-wheelTurn * 7}px` }} /></div>
        <div className="mouse-keys">
          <div className="mouse-mask">
            <svg viewBox="0 0 638 1220" preserveAspectRatio="none">
              <radialGradient id="mouse-key-light" r="0.7">
                <stop offset="0" className="key-core" />
                <stop offset="1" className="key-edge" />
              </radialGradient>
              {BUTTON_SHAPES.map((shape, index) => (
                <path
                  key={index}
                  d={shape}
                  className={`mouse-button${pressed.includes(index + 1) ? " is-pressed" : ""}`}
                  data-button={index + 1}
                />
              ))}
            </svg>
          </div>
        </div>
        <div><span className="mouse-led" /></div>
      </div>
      <div className="scene-line">
        <div className="scene-segments">
          {stageColors.map((stageColor, index) => (
            <i
              key={index}
              className={index === activeStage ? "is-active" : ""}
              style={{ "--c": solid ? color : stageColor } as CSSProperties}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
