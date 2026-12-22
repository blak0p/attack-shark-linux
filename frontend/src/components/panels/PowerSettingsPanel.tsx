import type { CSSProperties } from "react";
import { useTranslation } from "react-i18next";
import { useSettledValue } from "../../hooks/useSettledValue";

export type PowerSettingsPanelProps = {
  feedbackManaged?: boolean;
  value: number;
  appliedValue?: number;
  firmwareStatus?: string;
  persistenceStatus?: string;
  retryAvailable?: boolean;
  errorCode?: string;
  feedbackFor?: (code: string) => string;
  disabled?: boolean;
  onChange: (value: number) => void;
  onRetry?: () => void;
};

export function PowerSettingsPanel({
  feedbackManaged = false,
  value,
  appliedValue,
  firmwareStatus,
  persistenceStatus,
  retryAvailable,
  errorCode,
  feedbackFor,
  disabled = false,
  onChange,
  onRetry,
}: PowerSettingsPanelProps) {
  const { t } = useTranslation();
  const response = useSettledValue(value, "response", (next: number) => onChange(next), disabled);
  return (
    <div className="group power-settings">
      <h2>{t("power.title")}</h2>
      <div className="range-row">
        <input
          type="range"
          aria-label={t("power.title")}
          min="2"
          max="25"
          step="1"
          value={response.value}
          disabled={disabled}
          style={{ "--fill": `${Math.round(((response.value - 2) / 23) * 100)}%` } as CSSProperties}
          onPointerDown={response.hold}
          onChange={(event) => response.change(Number(event.target.value))}
        />
        <span className="power-value" aria-label={t("power.value")}>{response.value} ms</span>
      </div>
      <p className="hint">{t("power.hint")}</p>
      {!feedbackManaged && <div className="power-settings-state status" role="status" aria-label={t("power.status")}>
        {firmwareStatus === "pending"
          ? t("common.applying")
          : firmwareStatus === "failed"
          ? <>
              {t("power.failed")}
              {errorCode && feedbackFor && <>: <span role="alert">{feedbackFor(errorCode)}</span></>}
            </>
          : t("power.applied", { ms: appliedValue ?? value })}
        {persistenceStatus === "failed" && <span> {t("power.notSaved")}</span>}
        {retryAvailable && (
          <button type="button" className="button" style={{ marginLeft: 8 }} onClick={onRetry}>
            {t("power.retry")}
          </button>
        )}
      </div>}
    </div>
  );
}
