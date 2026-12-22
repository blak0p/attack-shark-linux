import type { CSSProperties } from "react";
import { useTranslation } from "react-i18next";
import type { LightingEffect, LightingSnapshot } from "../../desktop-contract";
import { LightingEffectSelect } from "./LightingEffectSelect";
import type { StageStripProps } from "./StageStrip";

type LightingSlot = { label: string; color: string; templateID: string };

// Only capture-backed templates are selectable, so only those are shown.
const lightingSlots = (effect: LightingEffect | undefined): LightingSlot[] =>
  (effect?.ColorTemplates ?? []).map((template) => ({
    label: template.CSSColor,
    color: template.CSSColor,
    templateID: template.TemplateID,
  }));

const speedFill = (index: number, count: number) =>
  count > 1 ? `${Math.round((index / (count - 1)) * 100)}%` : "0%";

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

export function LightingPanel({ lighting, ready, onStageLighting }: {
  lighting: LightingSnapshot;
  ready: boolean;
  onStageLighting(next: { Mode: number; TemplateID: string; Color?: string }): void;
  /** Data for the stage strip shown with the DPI effects. */
  stage?: StageStripProps & {
    stageColor: string | null;
    onStageColor(index: number, color: number[]): void;
  };
}) {
  const { t } = useTranslation();
  const lightingEffect = selectedEffect(lighting);
  const speedIndex = lightingSpeed(lighting);
  const slots = lightingSlots(lightingEffect);
  const customColor = lightingEffect?.CustomColor === true;
  // Effects that accept any color show only the picker; presets are redundant.
  const presetSlots = customColor ? [] : slots;
  const pickerColor = lightingColor(lighting);
  const hasSpeed = !!lightingEffect && lightingEffect.SpeedVariants.length > 1;

  return (
    <div id="lighting" className="stack">
      <article className="card">
        <h2 id="lighting-title">{t("lighting.effect")}</h2>
        <label className="lighting-effect-select">
          <span className="sr-only">{t("lighting.effect")}</span>
          <LightingEffectSelect
            effects={lighting.Effects}
            value={lighting.Pending.Mode}
            disabled={!ready}
            onChange={(effect) =>
              onStageLighting({
                Mode: effect.Mode,
                TemplateID: effect.DefaultTemplateID,
              })
            }
          />
        </label>
      </article>

      {(presetSlots.length > 0 || hasSpeed || customColor) && (
      <article className="card">
        {(presetSlots.length > 0 || customColor) && <h2 id="lighting-color-title">{t("lighting.color")}</h2>}

        {lightingEffect && hasSpeed && (
          <div className="range-row" style={{ marginBottom: 14 }}>
            <span>{t("lighting.speed", { label: lightingEffect.Label })}</span>
            <input
              type="range"
              aria-label={t("lighting.speed", { label: lightingEffect.Label })}
              min={0}
              max={lightingEffect.SpeedVariants.length - 1}
              step={1}
              value={speedIndex}
              disabled={!ready}
              style={
                {
                  "--fill": speedFill(speedIndex, lightingEffect.SpeedVariants.length),
                } as CSSProperties
              }
              onChange={(event) => {
                const variant =
                  lightingEffect.SpeedVariants[Number(event.target.value)];
                if (variant)
                  onStageLighting({
                    Mode: lightingEffect.Mode,
                    TemplateID: variant.TemplateID,
                  });
              }}
            />
            <span>
              {speedIndex + 1} / {lightingEffect.SpeedVariants.length}
            </span>
          </div>
        )}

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
      </article>
      )}
    </div>
  );
}
