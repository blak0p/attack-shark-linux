import { Window } from "@wailsio/runtime";

// The stage is designed at 1024x768; larger windows enlarge it instead of leaving it small.
const STAGE_WIDTH = 1024;
const STAGE_HEIGHT = 768;
const MAX_ZOOM = 1.75;

export const stageZoom = (width: number, height: number) =>
  // Rounded down: one pixel short of the stage would switch to the compact layout.
  Math.floor(Math.min(MAX_ZOOM, Math.max(1, Math.min(width / STAGE_WIDTH, height / STAGE_HEIGHT))) * 100) / 100;

/** Keeps the webview zoom matched to the window. Window.Size ignores the zoom, so this cannot feed back. */
export function followWindowSize() {
  let applied = 1;
  const fit = async () => {
    try {
      const { width, height } = await Window.Size();
      const zoom = stageZoom(width, height);
      if (zoom === applied) return;
      applied = zoom;
      await Window.SetZoom(zoom);
    } catch {
      // Outside the desktop window there is nothing to zoom.
    }
  };
  window.addEventListener("resize", () => void fit());
  void fit();
}
