import { useContext, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { InstallSource, Inventory, UnifiedUpdateInfo } from "../../desktop-contract";
import { DeviceSectionContext } from "../workspace/device-section-context";

const CELLS = 20;
const LOW_BATTERY = 20;

// The update window carries its own check action whenever it has something to report.
const reported = (info: UnifiedUpdateInfo) => info.AppAvailable || info.AppInstalled || info.PolicyInstalled ||
  info.PolicyState === "missing" || info.PolicyState === "outdated" || !!(info.AppError || info.PolicyError || info.RelaunchError);

export type DeviceStatusPanelProps = {
  connectionType?: string;
  applicationVersion?: string;
  installSource?: InstallSource;
  battery?: number | null;
  serial?: string;
  inventory?: Inventory | null;
  errorCode?: string;
  feedbackFor?: (code: string) => string;
  onSelectDevice?: (serial: string) => void;
  children?: ReactNode;
};

export function DeviceStatusPanel({
  connectionType,
  applicationVersion,
  installSource,
  battery,
  serial,
  errorCode,
  feedbackFor,
  children,
}: DeviceStatusPanelProps) {
  const { t } = useTranslation();
  const { deviceName, updates } = useContext(DeviceSectionContext);
  const managedBy = installSource?.PackageManager;
  // Branch builds (-git packages) are identified by branch and commit, not a version.
  const build = installSource?.Branch && installSource.Commit
    ? `${installSource.Branch} · ${installSource.Commit}`
    : applicationVersion?.trim();
  const version = build && installSource?.Distribution ? `${build} · ${installSource.Distribution}` : build;
  if (children) {
    return (
      <article className="card device-status">
        {children}
      </article>
    );
  }

  const charge = battery ?? null;
  const level = charge === null ? "unavailable" : charge <= LOW_BATTERY ? "low" : "ok";
  const filled = charge === null ? 0 : Math.ceil((charge * CELLS) / 100);
  const check = updates && (updates.info ? !reported(updates.info) : updates.checking) ? updates : undefined;
  const policy = check?.info?.PolicyState ?? "";
  const checkNote = check?.checking ? t("updates.checking")
    : t(`updates.policyState.${["current", "custom", "unavailable", "error"].includes(policy) ? policy : "unknown"}`);

  return (
    <article className="card device-status">
      <h2 className="sr-only">{t("status.title")}</h2>
      {deviceName && <p className="device-name">{deviceName}</p>}
      <div className="battery-gauge" data-level={level}>
        <p className="battery-value">
          {charge === null ? <span aria-hidden="true">—</span> : <>{charge}<small>%</small></>}
        </p>
        <div>
          <p className="battery-label">
            {t("status.battery")}
            {charge === null && <span> · {t("app.unavailable")}</span>}
          </p>
          <div className="battery-cells" aria-hidden="true">
            {Array.from({ length: CELLS }, (_, cell) => <i key={cell} className={cell < filled ? "full" : undefined} />)}
          </div>
        </div>
      </div>
      <dl className="device-facts">
        <dt>{t("status.interface")}</dt>
        <dd>{connectionType || t("app.unavailable")}</dd>
        <dt>{t("status.serial")}</dt>
        <dd>{serial || t("app.unavailable")}</dd>
        <dt>{t("status.version")}</dt>
        <dd><b>{version || t("status.devBuild")}</b></dd>
      </dl>
      {(managedBy || check) && (
        <div className="device-updates">
          <div>
            <h3>{t("status.updates")}</h3>
            {managedBy && <p>{t("status.updatesManagedBy", { manager: managedBy })}</p>}
            {check && <p role="status">{checkNote}</p>}
          </div>
          {check && (
            <button type="button" className="button" disabled={check.checking || check.applying} onClick={check.onCheck}>
              {t("updates.check")}
            </button>
          )}
        </div>
      )}
      {(errorCode === "permission_denied" || errorCode === "device_disconnected") && feedbackFor && (
        <span role="alert">{feedbackFor(errorCode)}</span>
      )}
    </article>
  );
}
