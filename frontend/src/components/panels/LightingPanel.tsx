import { useContext, useId } from "react";
import { useTranslation } from "react-i18next";
import type { LightingEffect, LightingSnapshot } from "../../desktop-contract";
import { WorkspaceViewContext } from "../workspace/workspace-view-context";
import { LightingEffectSelect } from "./LightingEffectSelect";
import { StageStrip, type StageStripProps } from "./StageStrip";

type LightingSlot = { label: string; color: string; templateID: string };

// Only capture-backed templates are selectable, so only those are shown.
const lightingSlots = (effect: LightingEffect | undefined): LightingSlot[] =>
  (effect?.ColorTemplates ?? []).map((template) => ({
    label: template.CSSColor,
    color: template.CSSColor,
    templateID: template.TemplateID,
  }));

const selectedEffect = (lighting: LightingSnapshot) =>
  lighting.Effects.find((effect) => effect.Mode === lighting.Pending.Mode);

export const lightingColor = (lighting: LightingSnapshot) => {
  const slots = lightingSlots(selectedEffect(lighting));
  return (
    lighting.Pending.Color ??
    slots.find((slot) => slot.templateID === lighting.Pending.TemplateID)?.color ??
    slots[0]?.color ??
    "#ffffff"
  ).toLowerCase();
};

export const lightingSpeed = (lighting: LightingSnapshot) =>
  Math.max(
    0,
    selectedEffect(lighting)?.SpeedVariants.findIndex((variant) => variant.TemplateID === lighting.Pending.TemplateID) ?? 0,
  );

const STATIC_DPI = 0x50;
const BREATHING_DPI = 0x60;

const noteKeys: Record<number, string> = {
  0x00: "off",
  0x10: "fixed",
  0x20: "breathing",
  0x30: "neon",
  0x40: "colorBreathing",
  [STATIC_DPI]: "staticDpi",
  [BREATHING_DPI]: "breathingDpi",
};

const speedNames: Record<number, string[]> = { 2: ["slow", "fast"], 3: ["slow", "medium", "fast"] };

const hexToRGB = (hex: string) => [1, 3, 5].map((offset) => parseInt(hex.slice(offset, offset + 2), 16));

export function LightingPanel({ lighting, ready, onStageLighting, stage }: {
  lighting: LightingSnapshot;
  ready: boolean;
  onStageLighting(next: { Mode: number; TemplateID: string; Color?: string }): void;
  /** Data for the stage strip shown with the DPI effects. */
  stage?: StageStripProps & {
    stageColor: string | null;
    onStageColor?(index: number, color: number[]): void;
  };
}) {
  const { t } = useTranslation();
  const { activeView } = useContext(WorkspaceViewContext);
  const speedName = useId();
  const lightingEffect = selectedEffect(lighting);
  const speedIndex = lightingSpeed(lighting);
  const slots = lightingSlots(lightingEffect);
  const customColor = lightingEffect?.CustomColor === true;
  // Effects that accept any color show only the picker; presets are redundant.
  const presetSlots = customColor ? [] : slots;
  const pickerColor = lightingColor(lighting);
  const hasSpeed = !!lightingEffect && lightingEffect.SpeedVariants.length > 1;
  const noteKey = lightingEffect && noteKeys[lightingEffect.Mode];
  const dpiEffect = lightingEffect?.Mode === STATIC_DPI || lightingEffect?.Mode === BREATHING_DPI;
  // Mounted only while visible, so stage buttons are not duplicated with Performance.
  const strip = dpiEffect && activeView === "lighting" ? stage : undefined;

  return (
    <div id="lighting" className="stack">
      <article className="card lighting-list">
        <h2 id="lighting-title" className="sr-only">{t("lighting.effect")}</h2>
        <LightingEffectSelect
          effects={lighting.Effects}
          value={lighting.Pending.Mode}
          color={customColor ? pickerColor : undefined}
          disabled={!ready}
          onChange={(effect) =>
            onStageLighting({
              Mode: effect.Mode,
              TemplateID: effect.DefaultTemplateID,
            })
          }
        />
      </article>

      <article className="card lighting-options-panel">
        {(presetSlots.length > 0 || customColor) && <h2 id="lighting-color-title">{t("lighting.color")}</h2>}

        {presetSlots.length > 0 && (
        <fieldset className="lighting-colors" disabled={!ready} aria-labelledby="lighting-color-title">
          <div
            className="lighting-options"
            role="radiogroup"
            aria-labelledby="lighting-color-title"
          >
            {presetSlots.map((slot, index) => (
              <label
                className="lighting-option"
                key={`${slot.label}-${index}`}
              >
                <input
                  type="radio"
                  name="lighting-color"
                  aria-label={slot.label}
                  checked={!lighting.Pending.Color && lighting.Pending.TemplateID === slot.templateID}
                  onChange={() =>
                    lightingEffect &&
                    onStageLighting({
                      Mode: lightingEffect.Mode,
                      TemplateID: slot.templateID,
                    })
                  }
                />
                <span
                  className="lighting-color-swatch"
                  aria-hidden="true"
                  style={{ backgroundColor: slot.color }}
                />
              </label>
            ))}
          </div>
        </fieldset>
        )}

        {lightingEffect && customColor && (
          <label className="lighting-custom-color">
            <span>{t("lighting.customColor")}</span>
            <span className="lighting-custom-picker">
            {/* WebKitGTK does not paint the native color input, so a swatch shows it. */}
            <span className="lighting-custom-swatch" aria-hidden="true" style={{ backgroundColor: pickerColor }} />
            <input
              type="color"
              aria-label={t("lighting.customColor")}
              value={pickerColor}
              disabled={!ready}
              onChange={(event) =>
                onStageLighting({
                  Mode: lightingEffect.Mode,
                  TemplateID: lightingEffect.DefaultTemplateID,
                  Color: event.target.value.toUpperCase(),
                })
              }
            />
            </span>
          </label>
        )}

        {lightingEffect && hasSpeed && (
          <div className="lighting-speed">
            <h2 aria-hidden="true">{t("lighting.speed", { label: lightingEffect.Label })}</h2>
            <div className="segmented seg-radio" role="radiogroup" aria-label={t("lighting.speed", { label: lightingEffect.Label })}>
              {lightingEffect.SpeedVariants.map((variant, index, variants) => (
                <label key={variant.TemplateID}>
                  <input
                    type="radio"
                    name={speedName}
                    checked={index === speedIndex}
                    disabled={!ready}
                    onChange={() => onStageLighting({ Mode: lightingEffect.Mode, TemplateID: variant.TemplateID })}
                  />
                  <span>{speedNames[variants.length] ? t(`lighting.${speedNames[variants.length][index]}`) : index + 1}</span>
                </label>
              ))}
            </div>
          </div>
        )}

        {noteKey && <p className="hint lighting-note">{t(`lighting.notes.${noteKey}`)}</p>}

        {strip?.stageColor && strip.onStageColor && (
          <label className="lighting-custom-color">
            <span>{t("dpi.stageColor", { n: strip.activeIndex + 1 })}</span>
            <span className="lighting-custom-picker">
              <span className="lighting-custom-swatch" aria-hidden="true" style={{ backgroundColor: strip.stageColor }} />
              <input
                type="color"
                aria-label={t("dpi.stageColor", { n: strip.activeIndex + 1 })}
                value={strip.stageColor}
                disabled={!ready}
                onChange={(event) => strip.onStageColor?.(strip.activeIndex, hexToRGB(event.target.value))}
              />
            </span>
          </label>
        )}
      </article>

      {strip && (
        <StageStrip
          stages={(strip.stages ?? []).slice(0, 6)}
          activeIndex={strip.activeIndex}
          colorFor={strip.colorFor}
          ready={ready}
          onSelectStage={strip.onSelectStage}
        />
      )}
    </div>
  );
}
