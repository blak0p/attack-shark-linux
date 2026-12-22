import type { CSSProperties } from "react";
import { useTranslation } from "react-i18next";
import type { DpiStage } from "./DpiPanel";

export type StageStripProps = {
  stages: DpiStage[];
  activeIndex: number;
  colorFor?: (index: number) => string | null;
  ready?: boolean;
  onSelectStage?: (index: number) => void;
};

export function StageStrip({ stages, activeIndex, colorFor, ready = true, onSelectStage }: StageStripProps) {
  const { t } = useTranslation();
  return (
    <div className="stages stage-strip" role="group" aria-label={t("dpi.activeStage")}>
      {stages.map(({ index, dpi }) => {
        const isSelected = index === activeIndex;
        return (
          <button
            key={index}
            type="button"
            className={`stage${isSelected ? " selected active" : ""}`}
            aria-pressed={isSelected}
            aria-label={isSelected ? t("dpi.stageActive", { n: index + 1 }) : t("dpi.stage", { n: index + 1 })}
            disabled={!ready}
            onClick={() => onSelectStage?.(index)}
            style={{ "--dot-color": colorFor?.(index) ?? "#ffffff" } as CSSProperties}
          >
            <b>{dpi.toLocaleString("en-US")}</b> <small>{t("dpi.stage", { n: index + 1 })}</small>
          </button>
        );
      })}
    </div>
  );
}
