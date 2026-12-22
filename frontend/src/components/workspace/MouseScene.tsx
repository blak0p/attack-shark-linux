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
};

const OFF = 0x00, FIXED = 0x10, BREATHING = 0x20, NEON = 0x30, COLOR_BREATHING = 0x40, BREATHING_DPI = 0x60;
const OWN_HUE = "#b05cff";

// Button anchors in photo pixels (638x1220), in physical button order 1-7.
export const BUTTON_ANCHORS = [[150, 235], [488, 190], [345, 268], [20, 642], [19, 748], [320, 490], [320, 592]] as const;

export function MouseScene({ view, stageColors = [], activeStage = 0, lighting, pressed = [] }: MouseSceneProps) {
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
        <div>
          <span className="mouse-led" />
          {BUTTON_ANCHORS.map(([x, y], index) => (
            <span
              key={index}
              className={`mouse-button${pressed.includes(index + 1) ? " is-pressed" : ""}`}
              data-button={index + 1}
              style={{ left: `${(x / 638) * 100}%`, top: `${(y / 1220) * 100}%` }}
            />
          ))}
        </div>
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
