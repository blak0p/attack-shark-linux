import { useState } from "react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { DpiWheel } from "./DpiWheel";
import { StageStrip } from "./StageStrip";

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
      <div className="dpi-readout">
        <h2 id="dpi-title" className="sr-only">{t("dpi.title")}</h2>
        {activeStage && (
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
        )}
        <p className="dpi-unit">
          <b>DPI</b>
          {activeStage && (
            <span>{t("dpi.stageOf", { n: activeStage.index + 1, total: displayStages[displayStages.length - 1].index + 1 })}</span>
          )}
        </p>
        <span id="dpi-range-hint" className="sr-only">
          {DPI_MIN}–{DPI_MAX.toLocaleString("en-US")}
        </span>
        {adjusted != null && (
          <p className="dpi-adjusted" role="status">
            {t("dpi.adjusted", { dpi: adjusted })}
          </p>
        )}
        {/* The big number already shows a known DPI. */}
        <p className={activeIndex >= 0 && activeDPI != null ? "sr-only" : "hint"}>
          {activeIndex >= 0 ? (
            activeDPI != null ? (
              <>
                {t("dpi.active", { dpi: activeDPI })}
                {activeColor && (
                  <span className="color-swatch" style={{ background: `rgb(${activeColor.join(", ")})` }} />
                )}
              </>
            ) : (
              t("dpi.unknown")
            )
          ) : (
            t("dpi.none")
          )}
        </p>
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
      </div>

      <StageStrip
        stages={displayStages}
        activeIndex={activeIndex}
        colorFor={colorFor}
        ready={ready}
        onSelectStage={(index) => {
          setDraft(null);
          setAdjusted(null);
          onSelectStage?.(index);
        }}
      />

      {activeStage && (
        <DpiWheel
          key={activeStage.index}
          label={t("dpi.stageDpi", { n: activeStage.index + 1 })}
          value={activeStage.dpi}
          color={colorFor?.(activeStage.index) ?? "#ffffff"}
          disabled={!ready}
          onChange={(dpi) => {
            setDraft(null);
            setAdjusted(null);
            onStageDPI?.(activeStage.index, dpi);
          }}
        />
      )}
    </article>
  );
}
