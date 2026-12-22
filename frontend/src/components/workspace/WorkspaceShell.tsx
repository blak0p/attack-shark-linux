import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { SectionNavigation } from "./SectionNavigation";
import { TopBar } from "./TopBar";
import { MouseScene, type MouseSceneProps } from "./MouseScene";
import { WorkspaceViewContext, type WorkspaceViewId } from "./workspace-view-context";

export type WorkspaceShellProps = {
  children: ReactNode;
  busy?: boolean;
  activeView?: WorkspaceViewId;
  onNavigate?: (view: WorkspaceViewId) => void;
  scene?: Omit<MouseSceneProps, "view">;
  titlebar?: ReactNode;
  feedback?: ReactNode;
};

export function WorkspaceShell({
  children,
  busy = false,
  activeView: activeViewProp,
  onNavigate: onNavigateProp,
  scene,
  titlebar,
  feedback,
}: WorkspaceShellProps) {
  const { t } = useTranslation();
  const [internalActiveView, setInternalActiveView] = useState<WorkspaceViewId>("performance");
  const currentView = activeViewProp ?? internalActiveView;

  const handleNavigate = (view: WorkspaceViewId) => {
    setInternalActiveView(view);
    onNavigateProp?.(view);
  };

  const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

  return (
    <div className="window workspace-shell" data-view={currentView} aria-busy={busy}>
      <div className="workspace-shell-content" inert={busy ? true : undefined}>
        <MouseScene view={currentView} {...scene} />
        {titlebar ?? <TopBar status={
          <div className="connection">
            <b className="sr-only"><span className="dot" aria-hidden="true" />{t("shell.available")}</b>
            <span>{t("shell.viaReceiver")}</span>
          </div>
        } />}
        <SectionNavigation activeView={currentView} onNavigate={handleNavigate} />
        <main className="main" data-motion={reducedMotion ? "reduced" : "full"}>
          <WorkspaceViewContext value={{ activeView: currentView }}>
            {children}
          </WorkspaceViewContext>
        </main>
      </div>
      {busy && (feedback ? <div className="configuration-overlay" aria-hidden="true" /> : (
        <div className="configuration-overlay" role="status" aria-live="polite">{t("feedback.working")}</div>
      ))}
      {feedback}
    </div>
  );
}
