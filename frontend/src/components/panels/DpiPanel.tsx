import { useState } from "react";
import type { CSSProperties, ReactNode } from "react";
import { useTranslation } from "react-i18next";

export type DpiStage = {
  index: number;
  dpi: number;
};

export type DpiPanelProps = {
  stages?: DpiStage[];
  activeIndex?: number;
  activeDPI?: number | null;
  activeColor?: number[] | null;
  colorFor?: (index: number) => string | null;
  ready?: boolean;
  onSelectStage?: (index: number) => void;
  onStageDPI?: (index: number, dpi: number) => void;
  stageColor?: string | null;
  onStageColor?: (index: number, color: number[]) => void;
  children?: ReactNode;
};

const DPI_MIN = 50;
const DPI_MAX = 26000;
const DPI_STEP = 50;

const hexToRGB = (hex: string) => [1, 3, 5].map((offset) => parseInt(hex.slice(offset, offset + 2), 16));

const position = (value: number) =>
  Math.round(Math.max(0, Math.min(1, (value - DPI_MIN) / (DPI_MAX - DPI_MIN))) * 1000) / 10;

export function DpiPanel({
  stages,
  activeIndex = 0,
  activeDPI,
  activeColor,
  colorFor,
  ready = true,
  onSelectStage,
  onStageDPI,
  stageColor,
  onStageColor,
  children,
}: DpiPanelProps) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState<string | null>(null);
  const [adjusted, setAdjusted] = useState<number | null>(null);
  if (children) {
    return (
      <section id="dpi" className="card panel" aria-labelledby="dpi-title">
        {children}
      </section>
    );
  }

  const displayStages = (stages ?? []).slice(0, 6);
  const activeStage = displayStages.find((s) => s.index === activeIndex) ?? displayStages[0];

  // Typed entries commit on Enter/blur, never per keystroke. Off-step values
  // snap to the nearest multiple of DPI_STEP and out-of-range values clamp to
  // [DPI_MIN, DPI_MAX]; the adjusted value is always surfaced, never silent.
  const commitDraft = () => {
    if (draft == null || !activeStage) return;
    const typed = draft.trim() === "" ? Number.NaN : Number(draft);
    setDraft(null);
    if (!Number.isFinite(typed)) {
      setAdjusted(null);
      return;
    }
    const clamped = Math.min(DPI_MAX, Math.max(DPI_MIN, typed));
    const snapped = Math.round(clamped / DPI_STEP) * DPI_STEP;
    setAdjusted(snapped === typed ? null : snapped);
    onStageDPI?.(activeStage.index, snapped);
  };

  return (
    <article id="dpi" className="card" aria-labelledby="dpi-title">
      <div className="card-head">
        <div>
          <h2 id="dpi-title">{t("dpi.title")}</h2>
          <p className="hint">
            {activeIndex >= 0 ? (
              activeDPI != null ? (
                <>
                  {t("dpi.active", { dpi: activeDPI })}
                  {activeColor && (
                    <span
                      className="color-swatch"
                      style={{ background: `rgb(${activeColor.join(", ")})`, marginLeft: 6 }}
                    />
                  )}
                </>
              ) : (
                t("dpi.unknown")
              )
            ) : (
              t("dpi.none")
            )}
          </p>
        </div>
        <div className="value">
          {activeDPI != null ? activeDPI : "—"} <small>DPI</small>
        </div>
      </div>

      <div className="stages" role="group" aria-label={t("dpi.activeStage")}>
        {displayStages.map(({ index, dpi }) => {
          const isSelected = index === activeIndex;
          const color = colorFor ? colorFor(index) : null;
          return (
            <button
              key={index}
              type="button"
              className={`stage${isSelected ? " selected active" : ""}`}
              aria-pressed={isSelected}
              aria-label={isSelected ? t("dpi.stageActive", { n: index + 1 }) : t("dpi.stage", { n: index + 1 })}
              disabled={!ready}
              onClick={() => {
                setDraft(null);
                setAdjusted(null);
                onSelectStage?.(index);
              }}
              style={{ "--dot-color": color ?? "#3b82f6" } as CSSProperties}
            >
              {t("dpi.stage", { n: index + 1 })}
              <b>{dpi}</b>
            </button>
          );
        })}
      </div>

      {activeStage && (
        <div className="range-row">
          <span>{DPI_MIN}</span>
          <input
            type="range"
            className="stage-slider"
            aria-label={t("dpi.stageDpi", { n: activeStage.index + 1 })}
            min={DPI_MIN}
            max={DPI_MAX}
            step={DPI_STEP}
            value={activeStage.dpi}
            disabled={!ready}
            onChange={(event) => onStageDPI?.(activeStage.index, Number(event.target.value))}
            style={
              {
                "--fill": `${position(activeStage.dpi)}%`,
                "--stage-color": colorFor ? colorFor(activeStage.index) ?? "#3b82f6" : "#3b82f6",
              } as CSSProperties
            }
          />
          <span>26,000</span>
        </div>
      )}

      {activeStage && (
        <div className="dpi-input-row">
          <div className="dpi-input-wrap">
            <input
              className="dpi-number"
              type="number"
              aria-label={t("dpi.stageDpi", { n: activeStage.index + 1 })}
              aria-describedby="dpi-range-hint"
              min={DPI_MIN}
              max={DPI_MAX}
              step={DPI_STEP}
              value={draft ?? String(activeStage.dpi)}
              disabled={!ready}
              onChange={(event) => {
                setDraft(event.target.value);
                setAdjusted(null);
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") commitDraft();
              }}
              onBlur={commitDraft}
            />
            <span className="dpi-unit" aria-hidden="true">
              DPI
            </span>
          </div>
          <span id="dpi-range-hint" className="dpi-range-hint">
            {DPI_MIN}–{DPI_MAX.toLocaleString("en-US")}
          </span>
        </div>
      )}

      {adjusted != null && (
        <p className="dpi-adjusted" role="status">
          {t("dpi.adjusted", { dpi: adjusted })}
        </p>
      )}

      {activeStage && stageColor && onStageColor && (
        <label className="lighting-custom-color">
          <span>{t("dpi.stageColor", { n: activeStage.index + 1 })}</span>
          <span className="lighting-custom-picker">
            {/* WebKitGTK does not paint the native color input, so a swatch shows it. */}
            <span className="lighting-custom-swatch" aria-hidden="true" style={{ backgroundColor: stageColor }} />
            <input
              type="color"
              aria-label={t("dpi.stageColor", { n: activeStage.index + 1 })}
              value={stageColor}
              disabled={!ready}
              onChange={(event) => onStageColor(activeStage.index, hexToRGB(event.target.value))}
            />
          </span>
        </label>
      )}
      {activeStage && stageColor && onStageColor && <p className="hint">{t("dpi.stageColorHint")}</p>}
    </article>
  );
}
