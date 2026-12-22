import type { CSSProperties } from "react";
import { useTranslation } from "react-i18next";
import { useSettledValue } from "../../hooks/useSettledValue";
import type { NormalSleepSnapshot } from "../../desktop-contract";

type SleepPanelProps = {
  feedbackManaged?: boolean;
  snapshot: NormalSleepSnapshot;
  ready: boolean;
  onStage: (minutes: number) => void;
  onRetry: () => void;
  errorCode?: string;
  feedbackFor?: (code: string) => string;
};

export function SleepPanel({ snapshot, ready, onStage, onRetry, errorCode, feedbackFor, feedbackManaged = false }: SleepPanelProps) {
  const { t } = useTranslation();
  const minutes = useSettledValue(snapshot.Pending, "sleep", (next: number) => onStage(next), !ready);
  return (
    <article id="normal-sleep" className="card" aria-labelledby="sleep-title">
      <div className="card-head">
        <h2 id="sleep-title">{t("sleep.title")}</h2>
        <span className="sleep-value" aria-hidden="true">{t("sleep.minutesShort", { minutes: minutes.value })}</span>
      </div>
      <p className="sr-only">{t("sleep.after", { count: minutes.value })}</p>
      <input
        type="range"
        aria-label={t("sleep.duration")}
        aria-valuetext={t("sleep.after", { count: minutes.value })}
        min="0.5"
        max="60"
        step="0.5"
        value={minutes.value}
        disabled={!ready}
        style={{ "--fill": `${Math.round(((minutes.value - 0.5) / 59.5) * 100)}%` } as CSSProperties}
        onPointerDown={minutes.hold}
        onChange={(event) => minutes.change(Number(event.target.value))}
      />
      <p className="hint">{t("sleep.range")}</p>
      {!feedbackManaged && <div className="status" role="status" aria-label={t("sleep.status")}>
        {snapshot.Firmware === "pending"
          ? t("common.applying")
          : snapshot.Firmware === "failed"
          ? <>
              {t("sleep.failed")}
              {errorCode && feedbackFor && <>: <span role="alert">{feedbackFor(errorCode)}</span></>}
            </>
          : t("sleep.applied", { minutes: snapshot.Applied })}
        {snapshot.Persistence === "failed" && <span> {t("sleep.notSaved")}</span>}
        {snapshot.RetryAvailable && (
          <button type="button" className="button" style={{ marginLeft: 8 }} onClick={onRetry}>
            {t("sleep.retry")}
          </button>
        )}
      </div>}
    </article>
  );
}
