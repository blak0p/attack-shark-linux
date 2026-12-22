import type { ReactNode } from "react";
import { Window } from "@wailsio/runtime";
import { useTranslation } from "react-i18next";
import { LanguageSelect } from "./LanguageSelect";

export function TopBar({
  title,
  subtitle,
  children,
  center,
  status,
}: {
  title?: string;
  subtitle?: string;
  children?: ReactNode;
  center?: ReactNode;
  status?: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <header className={`titlebar top-bar${center ? ' top-bar-centered' : ''}`}>
      <div className="appname brand">
        <span className="brand-title">{subtitle ?? title ?? t("topBar.title")}</span>
      </div>
      <div className="top-bar-actions">
        {status}
        <div className="top-bar-children">{children}</div>
        {center && <div className="top-bar-center">{center}</div>}
        <div className="top-bar-language"><LanguageSelect /></div>
        <div className="window-controls" aria-label={t("topBar.windowControls")}>
          <button type="button" className="window-control" aria-label={t("topBar.minimise")} onClick={() => { void Window.Minimise(); }}>
            <svg width="12" height="12" aria-hidden="true"><path d="M1 6h10" stroke="currentColor" strokeWidth="1.4" /></svg>
          </button>
          <button type="button" className="window-control" aria-label={t("topBar.close")} onClick={() => { void Window.Close(); }}>
            <svg width="12" height="12" aria-hidden="true"><path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" strokeWidth="1.4" /></svg>
          </button>
        </div>
      </div>
    </header>
  );
}
