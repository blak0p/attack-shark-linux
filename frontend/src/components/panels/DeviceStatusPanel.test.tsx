import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import "../../i18n";
import { DeviceSectionContext } from "../workspace/device-section-context";
import { DeviceStatusPanel } from "./DeviceStatusPanel";

afterEach(cleanup);

describe("DeviceStatusPanel install source", () => {
  it("shows only the version and no updates row for non-packaged builds", () => {
    render(<DeviceStatusPanel applicationVersion="1.8.0" />);
    expect(screen.getByText("1.8.0")).toBeTruthy();
    expect(screen.queryByText("Updates")).toBeNull();
  });

  it("marks a stable AUR build and names the package manager that updates it", () => {
    render(<DeviceStatusPanel applicationVersion="1.8.0" installSource={{ PackageManager: "pacman", Distribution: "AUR", Branch: "", Commit: "" }} />);
    expect(screen.getByText("1.8.0 · AUR")).toBeTruthy();
    expect(screen.getByText("Updates")).toBeTruthy();
    expect(screen.getByText("Managed by pacman")).toBeTruthy();
  });

  it("shows the branch and commit instead of the version for a -git build", () => {
    render(<DeviceStatusPanel applicationVersion="1.8.0.r1.g2bf7932" installSource={{ PackageManager: "pacman", Distribution: "AUR", Branch: "main", Commit: "2bf7932" }} />);
    expect(screen.getByText("main · 2bf7932 · AUR")).toBeTruthy();
    expect(screen.queryByText(/1\.8\.0/)).toBeNull();
    expect(screen.getByText("Managed by pacman")).toBeTruthy();
  });
});

describe("DeviceStatusPanel battery gauge", () => {
  const gauge = (battery: number | null) => {
    const { container } = render(<DeviceStatusPanel battery={battery} />);
    const root = container.querySelector(".battery-gauge") as HTMLElement;
    return { root, cells: root.querySelectorAll("i"), filled: root.querySelectorAll("i.full") };
  };

  it.each([[100, 20, "ok"], [84, 17, "ok"], [20, 4, "low"], [1, 1, "low"], [0, 0, "low"]])("fills %i percent as %i of 20 cells", (battery, filled, level) => {
    const view = gauge(battery);
    expect(view.cells).toHaveLength(20);
    expect(view.filled).toHaveLength(filled);
    expect(view.root.dataset.level).toBe(level);
    expect(view.root.textContent).toContain(`${battery}%`);
  });

  it("states that the battery is unavailable and fills no cell", () => {
    const view = gauge(null);
    expect(view.cells).toHaveLength(20);
    expect(view.filled).toHaveLength(0);
    expect(view.root.dataset.level).toBe("unavailable");
    expect(view.root.textContent).toContain("unavailable");
  });
});

describe("DeviceStatusPanel updates row", () => {
  const info = { Version: "2.0.0", AppAvailable: false, AppInstalled: false, AppError: "", PolicyState: "current", PolicyInstalled: false, PolicyError: "", RelaunchError: "" };
  const renderWith = (updates?: { info?: typeof info; checking?: boolean; applying?: boolean }) => {
    const onCheck = vi.fn();
    render(<DeviceSectionContext value={{ connected: true, deviceName: "Attack Shark X6", updates: updates && { checking: false, applying: false, ...updates, onCheck } }}>
      <DeviceStatusPanel />
    </DeviceSectionContext>);
    return onCheck;
  };
  const button = () => screen.queryByRole("button", { name: "Check for updates" });

  it("checks for updates from the row and reports the USB permission state", () => {
    const onCheck = renderWith({ info });
    expect(screen.getByText("Attack Shark X6")).toBeTruthy();
    expect(screen.getByText("USB permissions are current.")).toBeTruthy();
    fireEvent.click(button()!);
    expect(onCheck).toHaveBeenCalledOnce();
  });

  it("blocks the check while the first one is running", () => {
    renderWith({ checking: true });
    expect(screen.getByText("Checking for updates…")).toBeTruthy();
    expect(button()).toHaveProperty("disabled", true);
  });

  // A failed request leaves no result, and the update window then carries the retry.
  it("is hidden when there is no result", () => {
    renderWith({});
    expect(button()).toBeNull();
  });

  it("is hidden without an update check", () => {
    renderWith();
    expect(button()).toBeNull();
    expect(screen.queryByText("Updates")).toBeNull();
  });

  it.each([
    { AppAvailable: true }, { AppInstalled: true }, { PolicyState: "outdated" }, { PolicyState: "missing" },
    { PolicyInstalled: true }, { AppError: "x" }, { PolicyError: "x" }, { RelaunchError: "x" },
  ])("leaves the action to the update window for %o", override => {
    renderWith({ info: { ...info, ...override } });
    expect(button()).toBeNull();
  });
});
