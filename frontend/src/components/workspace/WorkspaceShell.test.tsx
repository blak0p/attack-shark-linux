import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { WorkspaceShell } from "./WorkspaceShell";
import { GamesAvailableContext } from "./workspace-view-context";
import { WorkspaceView } from "./WorkspaceView";

afterEach(cleanup);

describe("WorkspaceShell", () => {
  it("activates a named view, hides the other mounted views, and focuses its heading", () => {
    render(<WorkspaceShell><WorkspaceView id="performance" title="Performance"><button>Performance control</button></WorkspaceView><WorkspaceView id="lighting" title="Lighting"><button>Lighting control</button></WorkspaceView><WorkspaceView id="controls" title="Controls"><button>Controls control</button></WorkspaceView><WorkspaceView id="device" title="Device"><button>Device control</button></WorkspaceView></WorkspaceShell>);

    const lighting = screen.getByRole("link", { name: "Lighting" });
    expect(lighting).toHaveAttribute("aria-controls", "workspace-view-lighting");
    fireEvent.click(lighting);

    expect(lighting).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("region", { name: "Lighting" })).toHaveAttribute("data-active", "true");
    expect(document.getElementById("workspace-view-performance")).toHaveAttribute("data-active", "false");
    expect(screen.getByRole("heading", { name: "Lighting" })).toHaveFocus();
  });

  it("keeps native controls queryable when a different view is active", () => {
    render(<WorkspaceShell><WorkspaceView id="performance" title="Performance"><input type="range" aria-label="DPI" /></WorkspaceView><WorkspaceView id="lighting" title="Lighting"><select aria-label="Lighting effect"><option>Fixed</option></select></WorkspaceView><WorkspaceView id="controls" title="Controls"><input type="checkbox" aria-label="Angle snap" /></WorkspaceView><WorkspaceView id="device" title="Device"><button>Reset to factory</button></WorkspaceView></WorkspaceShell>);

    fireEvent.click(screen.getByRole("link", { name: "Device" }));
    expect(screen.getByRole("slider", { name: "DPI", hidden: true })).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Lighting effect", hidden: true })).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Angle snap", hidden: true })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reset to factory" })).toBeInTheDocument();
  });

  it("keeps every section mounted while navigation changes the current section", () => {
    render(<WorkspaceShell><WorkspaceView id="performance" title="Performance"><button>DPI control</button><button>Polling control</button></WorkspaceView><WorkspaceView id="lighting" title="Lighting"><button>Lighting control</button></WorkspaceView><WorkspaceView id="controls" title="Controls"><button>Feature control</button></WorkspaceView><WorkspaceView id="device" title="Device"><button>Device control</button><button>Reset control</button></WorkspaceView></WorkspaceShell>);

    fireEvent.click(screen.getByRole("link", { name: "Lighting" }));
    expect(screen.getByRole("link", { name: "Lighting" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("button", { name: "DPI control" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reset control" })).toBeInTheDocument();
  });

  it("shows the Games section only when the games context says it is available", () => {
    const view = <WorkspaceView id="performance" title="Performance"><button>Primary control</button></WorkspaceView>;
    const { unmount } = render(<WorkspaceShell>{view}</WorkspaceShell>);
    expect(screen.queryByRole("link", { name: "Games" })).not.toBeInTheDocument();
    unmount();
    render(<GamesAvailableContext.Provider value><WorkspaceShell>{view}</WorkspaceShell></GamesAvailableContext.Provider>);
    expect(screen.getByRole("link", { name: "Games" })).toHaveAttribute("data-view", "games");
  });

  it("renders the centered navigation with its section links and no glyphs", () => {
    render(<WorkspaceShell><WorkspaceView id="performance" title="Performance"><button>Primary control</button></WorkspaceView></WorkspaceShell>);

    const nav = screen.getByRole("navigation", { name: "Workspace sections" });
    expect([...nav.querySelectorAll("a")].map((link) => link.textContent)).toEqual(["Performance", "Lighting", "Controls", "Button remapping", "Macros", "Device"]);
    expect(screen.getByRole("button", { name: "Primary control" })).toBeInTheDocument();
  });

  it("renders the header with connection status and no utility tools rails", () => {
    render(<WorkspaceShell><WorkspaceView id="performance" title="Performance"><button>Primary control</button></WorkspaceView></WorkspaceShell>);

    expect(screen.getByRole("banner")).toHaveTextContent("Mouse configuration");
    expect(screen.getByRole("banner")).toHaveTextContent("Device available");
    expect(screen.queryByRole("button", { name: /Toggle utility rail/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/Workspace tools/i)).not.toBeInTheDocument();
  });

  it("draws a decorative mouse scene that follows the section and exposes held buttons", () => {
    const { container } = render(<WorkspaceShell scene={{ pressed: [1, 6] }}><WorkspaceView id="performance" title="Performance"><button>Primary control</button></WorkspaceView></WorkspaceShell>);

    expect(container.querySelector(".mouse-scene")).toHaveAttribute("aria-hidden", "true");
    expect([...container.querySelectorAll(".mouse-button.is-pressed")].map((node) => node.getAttribute("data-button"))).toEqual(["1", "6"]);
    fireEvent.click(screen.getByRole("link", { name: "Device" }));
    expect(container.querySelector(".workspace-shell")).toHaveAttribute("data-view", "device");
  });

  it("preserves the same reachable controls at supported desktop sizes with reduced motion", () => {
    Object.defineProperty(window, "matchMedia", { configurable: true, value: () => ({ matches: true, addEventListener: () => {}, removeEventListener: () => {} }) });
    window.innerWidth = 640;
    window.innerHeight = 720;
    render(<WorkspaceShell><WorkspaceView id="performance" title="Performance"><button>Reachable control</button></WorkspaceView></WorkspaceShell>);

    expect(screen.getByRole("main")).toHaveAttribute("data-motion", "reduced");
    expect(screen.getByRole("button", { name: "Reachable control" })).toBeInTheDocument();
  });
});
