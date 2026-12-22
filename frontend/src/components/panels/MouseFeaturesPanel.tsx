import { useId, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

export type MouseFeaturesPanelProps = {
  angleSnap?: boolean;
  rippleControl?: boolean;
  liftDistance?: number;
  disabled?: boolean;
  onAngleSnapChange?: (enabled: boolean) => void;
  onRippleControlChange?: (enabled: boolean) => void;
  onLiftDistanceChange?: (distance: number) => void;
  children?: ReactNode;
};

export function MouseFeaturesPanel({
  angleSnap = false,
  rippleControl = false,
  liftDistance = 1,
  disabled = false,
  onAngleSnapChange,
  onRippleControlChange,
  onLiftDistanceChange,
  children,
}: MouseFeaturesPanelProps) {
  const { t } = useTranslation();
  const lodName = useId();
  if (children) {
    return (
      <div className="group" role="group" aria-label={t("features.title")}>
        {children}
      </div>
    );
  }

  return (
    <div className="group" role="group" aria-label={t("features.title")}>
      <h2 className="sr-only">{t("features.title")}</h2>
      <p className="features-lead">{t("features.subtitle")}</p>
      <div className="rows">
        <div className="row">
          <label htmlFor="angle-snap-toggle">
            <strong>{t("features.angleSnap")}</strong>
            <span>{t("features.angleSnapHint")}</span>
          </label>
          <input
            id="angle-snap-toggle"
            className="switch"
            type="checkbox"
            aria-label={t("features.angleSnap")}
            checked={angleSnap}
            disabled={disabled}
            onChange={(event) => onAngleSnapChange?.(event.target.checked)}
          />
        </div>
        <div className="row">
          <label htmlFor="ripple-control-toggle">
            <strong>{t("features.ripple")}</strong>
            <span>{t("features.rippleHint")}</span>
          </label>
          <input
            id="ripple-control-toggle"
            className="switch"
            type="checkbox"
            aria-label={t("features.ripple")}
            checked={rippleControl}
            disabled={disabled}
            onChange={(event) => onRippleControlChange?.(event.target.checked)}
          />
        </div>
        <div className="row">
          <div className="row-text">
            <strong>{t("features.lod")}</strong>
            <span>{t("features.lodHint")}</span>
          </div>
          <div className="segmented seg-radio" role="radiogroup" aria-label={t("features.lod")}>
            {/* The firmware encodes 1 mm as 1 and 2 mm as 0. */}
            {[1, 0].map((distance) => (
              <label key={distance}>
                <input
                  type="radio"
                  name={lodName}
                  checked={liftDistance === distance}
                  disabled={disabled}
                  onChange={() => onLiftDistanceChange?.(distance)}
                />
                <span>{distance === 1 ? "1 mm" : "2 mm"}</span>
              </label>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
