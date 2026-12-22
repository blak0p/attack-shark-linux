import { useContext } from "react";
import { useTranslation } from "react-i18next";
import { GamesAvailableContext, type WorkspaceViewId } from "./workspace-view-context";

const sections: Array<{ id: WorkspaceViewId; labelKey: string }> = [
  { id: "performance", labelKey: "nav.performance" },
  { id: "lighting", labelKey: "nav.lighting" },
  { id: "controls", labelKey: "nav.controls" },
  { id: "remapping", labelKey: "nav.remapping" },
  { id: "macros", labelKey: "nav.macros" },
  { id: "games", labelKey: "nav.games" },
  { id: "device", labelKey: "nav.device" },
];

export function SectionNavigation({ activeView, onNavigate }: { activeView: WorkspaceViewId; onNavigate(view: WorkspaceViewId): void }) {
  const { t } = useTranslation();
  const gamesAvailable = useContext(GamesAvailableContext);
  return (
    <nav className="section-nav" aria-label={t("nav.sections")}>
      {sections.filter((section) => section.id !== "games" || gamesAvailable).map((section) => (
        <a
          key={section.id}
          href={`#workspace-view-${section.id}`}
          className={`nav${activeView === section.id ? " active" : ""}`}
          data-view={section.id}
          aria-controls={`workspace-view-${section.id}`}
          aria-current={activeView === section.id ? "page" : undefined}
          onClick={(event) => {
            event.preventDefault();
            onNavigate(section.id);
          }}
        >
          {t(section.labelKey)}
        </a>
      ))}
    </nav>
  );
}
