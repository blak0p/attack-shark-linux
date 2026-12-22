import { afterEach, expect, it, vi } from "vitest";
import { followWindowSize, stageZoom } from "./window-zoom";

const { size, setZoom } = vi.hoisted(() => ({ size: vi.fn(), setZoom: vi.fn().mockResolvedValue(undefined) }));
vi.mock("@wailsio/runtime", () => ({ Window: { Size: size, SetZoom: setZoom } }));
afterEach(() => { vi.clearAllMocks(); });

it.each([[1024, 768, 1], [620, 800, 1], [1906, 1066, 1.38], [1600, 768, 1], [3840, 2160, 1.75]])("fits a %ix%i window at %f", (width, height, zoom) => {
  expect(stageZoom(width, height)).toBe(zoom);
});

it("never leaves the stage shorter or narrower than its design size", () => {
  for (let height = 768; height < 1400; height++) expect(height / stageZoom(1906, height)).toBeGreaterThanOrEqual(768);
});

it("sets the zoom once per real change of window size", async () => {
  size.mockResolvedValue({ width: 1906, height: 1066 });
  followWindowSize();
  await vi.waitFor(() => expect(setZoom).toHaveBeenCalledExactlyOnceWith(1.38));
  window.dispatchEvent(new Event("resize"));
  await vi.waitFor(() => expect(size).toHaveBeenCalledTimes(2));
  expect(setZoom).toHaveBeenCalledOnce();
  size.mockResolvedValue({ width: 1024, height: 768 });
  window.dispatchEvent(new Event("resize"));
  await vi.waitFor(() => expect(setZoom).toHaveBeenLastCalledWith(1));
});
