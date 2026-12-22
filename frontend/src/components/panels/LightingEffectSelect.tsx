import { useId, type CSSProperties } from "react";
import { useTranslation } from "react-i18next";
import type { LightingEffect } from "../../desktop-contract";

type LightingEffectSelectProps = {
  effects: LightingEffect[];
  value: number;
  /** Color shown in the preview of the selected effect. */
  color?: string;
  disabled?: boolean;
  onChange: (effect: LightingEffect) => void;
};

export function LightingEffectSelect({ effects, value, color, disabled = false, onChange }: LightingEffectSelectProps) {
  const { t } = useTranslation();
  const name = useId();
  return (
    <div className="lighting-effects" role="radiogroup" aria-label={t("lighting.effectSelect")}>
      {effects.map((effect) => {
        const selected = effect.Mode === value;
        const preview = (selected ? color : undefined) ?? effect.ColorTemplates?.[0]?.CSSColor;
        return (
          <label className="lighting-effect" key={effect.Mode}>
            {/* click, not change: choosing the current effect again restages its defaults. */}
            <input
              type="radio"
              name={name}
              checked={selected}
              disabled={disabled}
              readOnly
              onClick={() => onChange(effect)}
            />
            <span>{effect.Label}</span>
            <i
              className="effect-preview"
              data-mode={effect.Mode}
              aria-hidden="true"
              style={preview ? ({ "--preview": preview } as CSSProperties) : undefined}
            />
          </label>
        );
      })}
    </div>
  );
}
