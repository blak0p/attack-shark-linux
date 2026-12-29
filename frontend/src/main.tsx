import { createRoot } from "react-dom/client";
import "./i18n";
import { App } from "./App";
import { ErrorBoundary } from "./components/ErrorBoundary";
import "./styles.css";
import { desktopService } from "./wails-service";
import { followWindowSize } from "./window-zoom";

followWindowSize();

createRoot(document.getElementById("root")!).render(
  <ErrorBoundary onReload={() => window.location.reload()}><App service={desktopService} /></ErrorBoundary>,
);
