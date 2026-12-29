import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { App, type ConfigurationEvent, type DesktopService, type LightingSnapshot, type PollingConfigurationEvent, type PollingSnapshot, type RemapSnapshot, type Snapshot } from "./App";
import type { Binding } from "../bindings/github.com/blak0p/attack-shark-linux/internal/desktop/models";
import type { Macro } from "./desktop-contract";
import { deviceKeyCode, setDeviceKeyCodes } from "./macros/device-keys";
import { expected } from "./macros/test-key-table";

beforeAll(() => {
  // Chromium exercises native top-layer focus/inertness; jsdom only models open.
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
});
afterEach(cleanup);

function openMacroAssignment(button: number) {
  fireEvent.click(screen.getByRole("button", { name: `Button ${button} action` }));
  fireEvent.click(screen.getByRole("menuitem", { name: "Macro", exact: true }));
  return screen.getByRole("dialog", { name: `Button ${button} macro assignment` });
}

it("shows the model name and key table the backend delivers", async () => {
  const service = serviceFor(snapshot(), {
    DeviceInfo: vi.fn().mockResolvedValue({ Name: "Test Model Z", KeyCodes: { KeyA: 4 } }),
  });
  render(<App service={service} />);
  expect((await screen.findAllByText("Test Model Z")).length).toBeGreaterThan(0);
  expect(screen.queryByText("Attack Shark X6")).not.toBeInTheDocument();
  await waitFor(() => expect(document.title).toBe("Test Model Z"));
  expect(deviceKeyCode("KeyA")).toBe(4);
  expect(deviceKeyCode("KeyB")).toBeUndefined();
  setDeviceKeyCodes(expected);
});

it("shares one guarded saved library between manager and remapping", async () => {
  const macro: Macro = { id: "saved", name: "Saved click", events: [
    { type: "mouse_left", action: "down", delay_ms: 0 },
    { type: "mouse_left", action: "up", delay_ms: 0 },
  ] };
  const config = { Buttons: [
    { Button: 1, Action: "left", PreservedDefault: "" }, { Button: 2, Action: "right", PreservedDefault: "" },
    { Button: 3, Action: "middle", PreservedDefault: "" }, { Button: 4, Action: "forward", PreservedDefault: "" },
    { Button: 5, Action: "backward", PreservedDefault: "" }, { Button: 6, Action: null, PreservedDefault: "DPI+" },
    { Button: 7, Action: null, PreservedDefault: "DPI-" },
  ] } as RemapSnapshot["Pending"];
  const service = serviceFor(snapshot(), {
    ListMacros: vi.fn().mockResolvedValue([macro]), ReadMacro: vi.fn().mockResolvedValue(macro),
    GetRemapSnapshot: vi.fn().mockResolvedValue(remapSnapshot({ Pending: config, Applied: config, Factory: config })),
    StageMacroAssignment: vi.fn().mockResolvedValue(remapSnapshot({ Pending: config, Applied: config, Factory: config,
      MacroPending: { ID: macro.id, Name: macro.name, Button: 1, Repeat: 1, Events: macro.events },
    })),
  });
  render(<App service={service} />);
  expect(await screen.findByRole("button", { name: "Button 1 action" })).toBeInTheDocument();
  expect(service.ListMacros).toHaveBeenCalledTimes(1);
  const dialog = openMacroAssignment(1);
  fireEvent.click(within(dialog).getByRole("button", { name: "Saved macro", exact: true }));
  fireEvent.click(within(dialog).getByRole("menuitem", { name: "Saved click", exact: true }));
  expect(service.StageMacroAssignment).not.toHaveBeenCalled();
  fireEvent.click(within(dialog).getByRole("button", { name: "Confirm" }));
  await waitFor(() => expect(service.StageMacroAssignment).toHaveBeenCalledWith("saved", 1, 1));
  expect(service.ApplyRemap).not.toHaveBeenCalled();
});

const shortcutMacro: Macro = { id: "shortcut", name: "Saved two clicks", events: [
  { type: "mouse_middle", action: "down", delay_ms: 0 },
  { type: "mouse_middle", action: "up", delay_ms: 0 },
  { type: "mouse_forward", action: "down", delay_ms: 0 },
  { type: "mouse_forward", action: "up", delay_ms: 0 },
] };
const shortcutService = (overrides: Partial<DesktopService> = {}) => serviceFor(snapshot(), {
  ListMacros: vi.fn().mockResolvedValue([shortcutMacro]),
  ReadMacro: vi.fn().mockResolvedValue(shortcutMacro),
  ...overrides,
});
it("renders clean guidance text in macro manager and retains dirty draft when navigating to button remapping", async () => {
  const service = shortcutService();
  render(<App service={service} />);
  fireEvent.click(screen.getByRole("link", { name: "Macros" }));
  fireEvent.click(await screen.findByRole("button", { name: "Saved two clicks · 4 events" }));
  await screen.findByDisplayValue("Saved two clicks");
  expect(screen.queryByText("To assign this macro to a mouse button, open Button remapping.")).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Assign to button" })).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("Macro name"), { target: { value: "Dirty name" } });
  fireEvent.click(screen.getByRole("button", { name: "Add click" }));
  fireEvent.click(screen.getByRole("link", { name: "Button remapping" }));
  expect(screen.getByRole("region", { name: "Button remapping" })).toHaveAttribute("data-active", "true");
  const dialog = openMacroAssignment(7);
  fireEvent.click(within(dialog).getByRole("button", { name: "Saved macro", exact: true }));
  fireEvent.click(within(dialog).getByRole("menuitem", { name: "Saved two clicks", exact: true }));
  expect(service.StageMacroAssignment).not.toHaveBeenCalled();
  fireEvent.click(within(dialog).getByRole("button", { name: "Confirm" }));
  await waitFor(() => expect(service.StageMacroAssignment).toHaveBeenCalledWith("shortcut", 7, 1));
  const reopened = openMacroAssignment(7);
  expect(within(reopened).getByRole("button", { name: "Saved macro", exact: true })).toHaveTextContent("Saved two clicks");
  fireEvent.change(within(reopened).getByLabelText("Repeat (1–255)"), { target: { value: "255" } });
  expect(service.StageMacroAssignment).toHaveBeenCalledTimes(1);
  fireEvent.click(within(reopened).getByRole("button", { name: "Confirm" }));
  await waitFor(() => expect(service.StageMacroAssignment).toHaveBeenCalledWith("shortcut", 7, 255));
  fireEvent.click(screen.getByRole("button", { name: "Apply remap" }));
  await waitFor(() => expect(service.ApplyRemap).toHaveBeenCalledTimes(1));
  fireEvent.click(screen.getByRole("link", { name: "Macros" }));
  expect(screen.getByLabelText("Macro name")).toHaveValue("Dirty name");
  expect(screen.getByRole("list", { name: "Ordered timeline" }).children).toHaveLength(3);
  expect(service.ListMacros).toHaveBeenCalledTimes(1);
});

it.each(["device_disconnected", "permission_denied"])("keeps saved and unsaved data local when configuration reports %s", async (code) => {
  const offline = snapshot({ Error: { Code: code } });
  const service = shortcutService({ GetSnapshot: vi.fn().mockResolvedValue(offline), RefreshStatus: vi.fn().mockResolvedValue(offline) });
  render(<App service={service} />);
  fireEvent.click(screen.getByRole("link", { name: "Macros" }));
  fireEvent.click(await screen.findByRole("button", { name: "Saved two clicks · 4 events" }));
  await screen.findByDisplayValue("Saved two clicks");
  fireEvent.change(screen.getByLabelText("Macro name"), { target: { value: "Offline dirty" } });
  expect(screen.queryByText("To assign this macro to a mouse button, open Button remapping.")).not.toBeInTheDocument();
  expect(screen.getByLabelText("Macro name")).toHaveValue("Offline dirty");
  fireEvent.click(screen.getByRole("link", { name: "Button remapping", exact: true }));
  expect(screen.getByRole("button", { name: "Apply remap" })).toBeDisabled();
  expect(service.StageMacroAssignment).not.toHaveBeenCalled();
  expect(service.UpdateMacro).not.toHaveBeenCalled();
});

it("does not use an obsolete async macro read after switching services", async () => {
  const read = deferred<Macro>();
  const original = shortcutService({ ReadMacro: vi.fn().mockReturnValue(read.promise) });
  const next = shortcutService();
  const view = render(<App service={original} />);
  fireEvent.click(screen.getByRole("link", { name: "Macros" }));
  fireEvent.click(await screen.findByRole("button", { name: "Saved two clicks · 4 events" }));
  view.rerender(<App service={next} />);
  await act(async () => read.resolve(shortcutMacro));
  await waitFor(() => expect(next.ListMacros).toHaveBeenCalledTimes(1));
  expect(screen.queryByLabelText("Macro name")).not.toBeInTheDocument();
  expect(next.StageMacroAssignment).not.toHaveBeenCalled();
});

const configuration = (firstDPI = 800) => ({
  DPI: [firstDPI, 1200, 1600, 2400, 3200, 6400, 12800, 26000],
  ActiveStage: 4,
  StageMask: 255,
  LiftDistance: 1,
  Colors: [[255, 0, 0], [0, 255, 0], [0, 0, 255], [0, 255, 255], [255, 255, 0], [255, 0, 255], [0, 0, 0], [255, 255, 255]],
});

const snapshot = (overrides: Partial<Snapshot> = {}): Snapshot => ({
  Connection: "dongle",
  Battery: 84,
  Applied: configuration(),
  Pending: configuration(),
  Factory: configuration(),
  Revision: 0,
  Error: { Code: "" },
  ...overrides,
});

const pollingSnapshot = (overrides: Partial<PollingSnapshot> = {}): PollingSnapshot => ({
  Desired: 1000,
  Applied: 1000,
  Persisted: 1000,
  Factory: 1000,
  Revision: 0,
  Error: { Code: "" },
  Firmware: "success",
  Persistence: "success",
  ...overrides,
});

const debounceSnapshot = (overrides = {}) => ({ Desired: 8, Applied: 8, Persisted: 8, Factory: 8, Revision: 0, Firmware: "success", Persistence: "success", RetryAvailable: false, Error: { Code: "" }, ...overrides });
    const normalSleepSnapshot = (overrides = {}) => ({ Pending: 0.5, Applied: 0.5, Persisted: 0.5, Revision: 0, Firmware: "success", Persistence: "success", RetryAvailable: false, Error: { Code: "" }, ...overrides });

    const lightingSnapshot = (overrides: Partial<LightingSnapshot> = {}): LightingSnapshot => ({
  Pending: { Mode: 0x10, TemplateID: "fixed-green" },
  Applied: null,
  Effects: [
    { Mode: 0x00, Label: "Off", DefaultTemplateID: "off", SpeedVariants: [], ColorTemplates: [] },
    { Mode: 0x10, Label: "Fixed", DefaultTemplateID: "fixed-green", SpeedVariants: [], CustomColor: true, ColorTemplates: [{ TemplateID: "fixed-green", CSSColor: "#00FF00" }] },
    { Mode: 0x20, Label: "Breathing", DefaultTemplateID: "breathing-green", SpeedVariants: [], CustomColor: true, ColorTemplates: [
      { TemplateID: "breathing-green", CSSColor: "#00FF00" }, { TemplateID: "breathing-fe5ef9", CSSColor: "#F95EFE" },
      { TemplateID: "breathing-ff7f00", CSSColor: "#007FFF" }, { TemplateID: "breathing-ffff00", CSSColor: "#00FFFF" },
    ] },
    { Mode: 0x50, Label: "Static DPI", DefaultTemplateID: "static-dpi-default", SpeedVariants: [], ColorTemplates: [] },
    { Mode: 0x30, Label: "Neon", DefaultTemplateID: "neon-one", SpeedVariants: [{ TemplateID: "neon-one" }, { TemplateID: "neon-two" }], ColorTemplates: [] },
    { Mode: 0x40, Label: "Color Breathing", DefaultTemplateID: "color-breathing-one", SpeedVariants: [{ TemplateID: "color-breathing-one" }, { TemplateID: "color-breathing-two" }], ColorTemplates: [] },
    { Mode: 0x60, Label: "Breathing DPI", DefaultTemplateID: "breathing-dpi-one", SpeedVariants: [{ TemplateID: "breathing-dpi-one" }, { TemplateID: "breathing-dpi-two" }, { TemplateID: "breathing-dpi-three" }], ColorTemplates: [] },
  ],
  Revision: 0,
  Firmware: "",
  Error: { Code: "" },
  ...overrides,
});

const defaultRemapButtons = [
  { Button: 1, Action: "left" as const, PreservedDefault: "" as const },
  { Button: 2, Action: "right" as const, PreservedDefault: "" as const },
  { Button: 3, Action: "middle" as const, PreservedDefault: "" as const },
  { Button: 4, Action: "forward" as const, PreservedDefault: "" as const },
  { Button: 5, Action: "backward" as const, PreservedDefault: "" as const },
  { Button: 6, Action: null, PreservedDefault: "DPI+" as const },
  { Button: 7, Action: null, PreservedDefault: "DPI-" as const },
];

const remapSnapshot = (overrides: Partial<RemapSnapshot> = {}): RemapSnapshot => ({
  Pending: { Buttons: defaultRemapButtons }, Applied: { Buttons: defaultRemapButtons }, Factory: { Buttons: defaultRemapButtons },
  Actions: ["off", "left", "right", "middle", "forward", "backward", "double_click", "fire"], Revision: 0, Firmware: "", Persistence: "", RetryAvailable: false, Error: { Code: "" },
  ...overrides,
});

it.each([true, false])("refreshes captured reset settings only after success=%s", async (success) => {
  let reset = false;
  const config = { ...configuration(), ActiveStage: 2 };
  const service = serviceFor(snapshot(), {
    GetSnapshot: vi.fn().mockResolvedValue(snapshot({ Pending: config, Applied: config })),
    GetDebounceSnapshot: vi.fn().mockImplementation(async () => debounceSnapshot({ Desired: reset ? 4 : 8, Applied: reset ? 4 : 8 })),
    GetNormalSleepSnapshot: vi.fn().mockImplementation(async () => normalSleepSnapshot({ Pending: reset ? 0.5 : 10, Applied: reset ? 0.5 : 10 })),
    GetLightingSnapshot: vi.fn().mockImplementation(async () => lightingSnapshot({ Pending: reset ? { Mode: 0x50, TemplateID: "static-dpi-factory-reset" } : { Mode: 0x10, TemplateID: "fixed-green" } })),
    ResetToFactory: vi.fn().mockImplementation(async () => {
      reset = success;
      return { Lanes: [], Cleanup: { Lane: "cleanup", State: success ? "success" : "failed", Code: success ? "" : "ack_timeout" }, Error: { Code: success ? "" : "ack_timeout" }, RetryAvailable: !success };
    }),
  });
  render(<App service={service} />);
  await waitFor(() => expect(service.GetNormalSleepSnapshot).toHaveBeenCalledTimes(1));
  const reads = [service.GetDebounceSnapshot, service.GetLightingSnapshot, service.GetNormalSleepSnapshot, service.GetRemapSnapshot, service.GetPollingSnapshot, service.GetSnapshot];
  reads.forEach((read) => vi.mocked(read).mockClear());
  fireEvent.click(screen.getByRole("button", { name: "Reset to factory" }));
  expect(service.ResetToFactory).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Confirm factory reset" }));
  if (success) await screen.findByText("Reset");
  else expect(await screen.findByRole("alert")).toHaveTextContent("Factory reset failed: ack_timeout.");
  reads.forEach((read) => expect(read).toHaveBeenCalledTimes(success ? 1 : 0));
  expect(screen.getByRole("radio", { name: success ? "Static DPI" : "Fixed" })).toBeChecked();
  expect(screen.getByRole("slider", { name: "Key response time" })).toHaveValue(success ? "4" : "8");
  expect(screen.getByRole("slider", { name: "Normal sleep duration" })).toHaveValue(success ? "0.5" : "10");
  expect(screen.getByRole("slider", { name: success ? "Stage 2 DPI" : "Stage 4 DPI" })).toBeInTheDocument();
  expect(service.ResetToFactory).toHaveBeenCalledOnce();
  [service.StageDPI, service.ApplyDPI, service.StagePollingRate, service.ApplyPollingRate, service.StageDebounce, service.ApplyDebounce, service.StageNormalSleep, service.ApplyNormalSleep, service.StageLighting, service.ApplyLighting, service.StageRemap, service.ApplyRemap].forEach((request) => expect(request).not.toHaveBeenCalled());
  if (!success) expect(screen.queryByText("Factory reset completed.")).not.toBeInTheDocument();
});

const selectedDevice = { ID: { VendorID: 0x1D57, ProductID: 0xFA60, Serial: "alpha" }, Profile: "attack-shark-x6", ProfileID: "attack-shark-x6", Path: "/dev/hidraw0", Eligible: true, InventoryRevision: 0, SessionOnly: false };

const serviceFor = (initial: Snapshot, overrides: Partial<DesktopService> = {}): DesktopService => {
  let pendingDPI = initial.Pending;
  let desiredPolling = pollingSnapshot().Desired;
  let pendingLighting = lightingSnapshot().Pending;
  let remapDraft = remapSnapshot({ MacroPending: null, MacroApplied: null, MacroProgress: { Assignment: 0, Upload: 0 } });

  return {
  ListMacros: vi.fn().mockResolvedValue([]), ReadMacro: vi.fn(), CreateMacro: vi.fn(), UpdateMacro: vi.fn(), DeleteMacro: vi.fn(),
  GetSnapshot: vi.fn().mockResolvedValue(initial),
  GetPollingSnapshot: vi.fn().mockResolvedValue(pollingSnapshot()),
      GetDebounceSnapshot: vi.fn().mockResolvedValue(debounceSnapshot()),
	GetLightingSnapshot: vi.fn().mockResolvedValue(lightingSnapshot()),
      GetNormalSleepSnapshot: vi.fn().mockResolvedValue(normalSleepSnapshot()),
	GetRemapSnapshot: vi.fn().mockImplementation(async () => remapDraft),
  StageMacroAssignment: vi.fn().mockImplementation(async (id, button, repeat) => {
    if (!overrides.ReadMacro) throw new Error("Macro not found");
    const macro = await overrides.ReadMacro(id);
    remapDraft = { ...remapDraft, MacroPending: { ID: macro.id, Name: macro.name, Button: button, Repeat: repeat, Events: macro.events.map((event) => ({ ...event })) }, Revision: remapDraft.Revision + 1 };
    return remapDraft;
  }),
  StageRemap: vi.fn().mockImplementation(async (config) => {
    remapDraft = { ...remapDraft, Pending: config, Revision: remapDraft.Revision + 1 };
    return remapDraft;
  }),
  ClearMacroAssignment: vi.fn().mockImplementation(async () => {
    remapDraft = { ...remapDraft, MacroPending: null, Revision: remapDraft.Revision + 1 };
    return remapDraft;
  }),
  DiscardRemap: vi.fn().mockImplementation(async () => {
    remapDraft = { ...remapDraft, Pending: remapDraft.Applied, MacroPending: null, Revision: remapDraft.Revision + 1 };
    return remapDraft;
  }),
  GetMacroAssignmentSnapshot: vi.fn().mockImplementation(async () => remapDraft),
  RefreshStatus: vi.fn().mockResolvedValue(initial),
  RefreshInventory: vi.fn().mockResolvedValue({ Devices: [selectedDevice], Selected: selectedDevice, Error: { Code: "" } }),
  SelectDevice: vi.fn().mockResolvedValue({ Devices: [], Selected: null, Error: { Code: "" } }),
	StageDPI: vi.fn().mockImplementation(async (next) => { pendingDPI = next; return { ...initial, Pending: next, Revision: initial.Revision + 1 }; }),
  ApplyDPI: vi.fn().mockImplementation(async () => ({ ...initial, Applied: pendingDPI, Pending: pendingDPI, Firmware: "success" })),
   StagePollingRate: vi.fn().mockImplementation(async (rate) => { desiredPolling = rate; return pollingSnapshot({ Desired: rate, Firmware: "pending", Persistence: "" }); }),
  ApplyPollingRate: vi.fn().mockImplementation(async () => pollingSnapshot({ Desired: desiredPolling, Applied: desiredPolling, Firmware: "success", Persistence: "success" })),
      StageDebounce: vi.fn().mockImplementation(async (value) => debounceSnapshot({ Desired: value, Firmware: "pending" })),
      ApplyDebounce: vi.fn().mockResolvedValue(debounceSnapshot({ Firmware: "success" })),
      RetryDebouncePersistence: vi.fn().mockResolvedValue(debounceSnapshot()),
      StageNormalSleep: vi.fn().mockImplementation(async (value) => normalSleepSnapshot({ Pending: value, Firmware: "pending" })),
      ApplyNormalSleep: vi.fn().mockResolvedValue(normalSleepSnapshot({ Firmware: "success" })),
      RetryNormalSleepPersistence: vi.fn().mockResolvedValue(normalSleepSnapshot()),
	StageLighting: vi.fn().mockImplementation(async (selection) => { pendingLighting = selection; return lightingSnapshot({ Pending: selection, Revision: 1 }); }),
	ApplyRemap: vi.fn().mockResolvedValue(remapSnapshot()),
	ApplyLighting: vi.fn().mockImplementation(async () => lightingSnapshot({ Pending: pendingLighting, Applied: pendingLighting, Firmware: "success" })),
	RetryRemapPersistence: vi.fn().mockResolvedValue(remapSnapshot()),
  RetryPollingPersistence: vi.fn().mockResolvedValue(pollingSnapshot()),
  ResetToFactory: vi.fn().mockResolvedValue({ Lanes: [], Cleanup: { Lane: "cleanup", State: "success", Code: "" }, Error: { Code: "" }, RetryAvailable: false }),
  RetryPersistence: vi.fn().mockResolvedValue(initial),
  OnStatusEvent: vi.fn().mockReturnValue(() => {}),
	OnConfiguration: vi.fn().mockReturnValue(() => {}),
	OnPollingConfiguration: vi.fn().mockReturnValue(() => {}),
	OnRemapConfiguration: vi.fn().mockReturnValue(() => {}),
  ...overrides,
  };
};

describe("Games section", () => {
  const watcher = {
    GetProfiles: vi.fn().mockResolvedValue({ Profiles: [{ ID: "a".repeat(32), Name: "Main", CreatedAt: "" }], ActiveID: "a".repeat(32), Notice: "", Error: { Code: "" }, Applied: false }),
    GetWatcherSettings: vi.fn().mockResolvedValue({ Enabled: false, Rules: [], Error: { Code: "" } }),
    SetWatcherSettings: vi.fn(),
  };
  it("is absent when the service has no watcher methods", async () => {
    render(<App service={serviceFor(snapshot())} />);
    await screen.findByRole("link", { name: "Device" });
    expect(screen.queryByRole("link", { name: "Games" })).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Games" })).not.toBeInTheDocument();
  });
  it("shows the navigation entry and panel when the service has the watcher methods", async () => {
    render(<App service={serviceFor(snapshot(), watcher)} />);
    fireEvent.click(await screen.findByRole("link", { name: "Games" }));
    const region = await screen.findByRole("region", { name: "Games" });
    expect(await within(region).findByRole("checkbox", { name: "Switch profile automatically" })).not.toBeChecked();
  });
});

describe("serviceFor remap fixture", () => {
  const appliedConfig = { Buttons: [
    { Button: 1, Action: "left" as const, PreservedDefault: "" as const },
    { Button: 2, Action: "right" as const, PreservedDefault: "" as const },
    { Button: 3, Action: "middle" as const, PreservedDefault: "" as const },
    { Button: 4, Action: "forward" as const, PreservedDefault: "" as const },
    { Button: 5, Action: "backward" as const, PreservedDefault: "" as const },
    { Button: 6, Action: null, PreservedDefault: "DPI+" as const },
    { Button: 7, Action: null, PreservedDefault: "DPI-" as const },
  ] };
  const pendingConfig = { Buttons: appliedConfig.Buttons.map((button) =>
    button.Button === 2 ? { ...button, Action: "off" as const } : { ...button },
  ) };
  const clickEvents = [
    { type: "mouse_left" as const, action: "down" as const, delay_ms: 0 },
    { type: "mouse_left" as const, action: "up" as const, delay_ms: 0 },
  ];

  it("preserves the staged macro when staging ordinary remap fields", async () => {
    const service = serviceFor(snapshot(), {
      ReadMacro: vi.fn().mockResolvedValue({ id: "draft", name: "Draft macro", events: clickEvents }),
    });
    const staged = await service.StageMacroAssignment("draft", 1, 3);
    staged.Applied = appliedConfig;

    const result = await service.StageRemap(pendingConfig);

    expect(result.MacroPending).toEqual(staged.MacroPending);
    expect(result.Pending).toEqual(pendingConfig);
    expect(result.Revision).toBe(staged.Revision + 1);
    expect((await service.GetRemapSnapshot()).MacroPending).toEqual(staged.MacroPending);
  });

  it.each([false, true])("clears the staged macro on discard with an applied macro: %s", async (hasAppliedMacro) => {
    const service = serviceFor(snapshot(), {
      ReadMacro: vi.fn().mockResolvedValue({ id: "draft", name: "Draft macro", events: clickEvents }),
    });
    const staged = await service.StageMacroAssignment("draft", 1, 3);
    // Seed applied state through the fixture's shared snapshot; no device apply is simulated.
    staged.Applied = appliedConfig;
    staged.MacroApplied = hasAppliedMacro ? { ...staged.MacroPending!, ID: "applied", Name: "Applied macro" } : null;
    await service.StageRemap(pendingConfig);
    const appliedMacro = staged.MacroApplied;

    const result = await service.DiscardRemap();

    expect(result.MacroPending).toBeNull();
    expect(result.MacroApplied).toEqual(appliedMacro);
    expect(result.Pending).toEqual(appliedConfig);
    expect(result.Pending).not.toEqual(pendingConfig);
    expect(result.Revision).toBe(staged.Revision + 2);
    expect((await service.GetMacroAssignmentSnapshot()).MacroPending).toBeNull();
  });
});

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((resolvePromise) => { resolve = resolvePromise; });
  return { promise, resolve };
}

const chooseLightingEffect = async (label: string) => {
  const effects = await screen.findByRole("radiogroup", { name: "Lighting effect" });
  fireEvent.click(within(effects).getByRole("radio", { name: label }));
};

const speedStep = (group: string, step: string) =>
  within(screen.getByRole("radiogroup", { name: group })).getByRole("radio", { name: step });

describe("App", () => {
  it("navigates to the shared library without selected/connected devices or device writes", async () => {
    const service = serviceFor(snapshot({ Error: { Code: "device_disconnected" } }), {
      RefreshInventory: vi.fn().mockResolvedValue({ Devices: [], Selected: null, Error: { Code: "device_disconnected" } }),
      CreateMacro: vi.fn().mockResolvedValue({ id: "local", name: "Offline", events: [] }),
    });
    render(<App service={service} />);
    fireEvent.click(await screen.findByRole("link", { name: "Macros" }));
    expect(screen.getByRole("region", { name: "Macros" })).toHaveAttribute("data-active", "true");
    fireEvent.click(screen.getByRole("button", { name: "New macro" }));
    fireEvent.change(screen.getByLabelText("Macro name"), { target: { value: "Offline" } });
    fireEvent.click(screen.getByRole("button", { name: "Save to library" }));
    expect(await screen.findByRole("button", { name: "Offline · 0 events" })).toBeInTheDocument();
    expect(service.ApplyDPI).not.toHaveBeenCalled();
    expect(service.ApplyPollingRate).not.toHaveBeenCalled();
    expect(service.ApplyRemap).not.toHaveBeenCalled();
    expect(service.StageDPI).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("link", { name: "Device" }));
    fireEvent.click(screen.getByRole("link", { name: "Macros" }));
    expect(screen.getByLabelText("Macro name")).toHaveValue("Offline");
  });

  it("keeps the library usable while device configuration is still loading", async () => {
    const pending = deferred<Snapshot>();
    const service = serviceFor(snapshot(), { RefreshStatus: vi.fn().mockReturnValue(pending.promise) });
    render(<App service={service} />);
    fireEvent.click(screen.getByRole("link", { name: "Macros" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "New macro" })).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: "New macro" }));
    fireEvent.change(screen.getByLabelText("Macro name"), { target: { value: "Keep draft" } });
    await act(async () => pending.resolve(snapshot()));
    expect(screen.getByLabelText("Macro name")).toHaveValue("Keep draft");
    expect(screen.getByRole("region", { name: "Macros" })).toHaveAttribute("data-active", "true");
    expect(service.ListMacros).toHaveBeenCalledTimes(1);
  });
  it("shows the installed application version in Device, not the update target or firmware", async () => {
    const service = serviceFor(snapshot({ Firmware: "success" }), {
      GetApplicationVersion: vi.fn().mockResolvedValue("1.2.0-rc.5"),
      CheckForUpdate: vi.fn().mockResolvedValue({ Version: "1.2.0" }),
    });
    render(<App service={service} />);
    const device = await screen.findByRole("region", { name: "Device" });
    await waitFor(() => expect(device.querySelector(".device-status")).toHaveTextContent("Application version1.2.0-rc.5"));
    expect(device.querySelector(".device-status b")).toHaveTextContent("1.2.0-rc.5");
  });

  it("labels an empty compiled version as a development build", async () => {
    render(<App service={serviceFor(snapshot(), { GetApplicationVersion: vi.fn().mockResolvedValue("") })} />);
    const device = await screen.findByRole("region", { name: "Device" });
    await waitFor(() => expect(device.querySelector(".device-status")).toHaveTextContent("Application versiondevelopment build"));
  });

  it("shows available connection and supplied battery information", async () => {
    render(<App service={serviceFor(snapshot())} />);

    expect(await screen.findByText("Device available")).toBeInTheDocument();
    expect(screen.getByText("Battery 84%")).toBeInTheDocument();
  });

  it("shows unavailable status without inventing a battery value", async () => {
    const service = serviceFor(snapshot({ Connection: "", Battery: undefined, Error: { Code: "device_unavailable" } }), {
      RefreshInventory: vi.fn().mockResolvedValue({ Devices: [], Selected: null, Error: { Code: "device_unavailable" } }),
    });
    render(<App service={service} />);

    expect(await screen.findByText("Connect your mouse…")).toBeInTheDocument();
    expect(screen.getByText("Battery unavailable")).toBeInTheDocument();
		expect(screen.getByRole("alert")).toHaveTextContent("device unavailable");
	});

  it.each([
    ["permission_denied", "Permission denied. Configure udev access for the hidraw device, then reconnect the mouse."],
    ["device_disconnected", "Mouse disconnected. Reconnect the receiver or mouse, then try again."],
  ])("shows clear feedback for %s", async (code, message) => {
    const service = serviceFor(snapshot({ Error: { Code: code } }));
    render(<App service={service} />);

    expect((await screen.findAllByRole("alert")).every((alert) => alert.textContent?.includes(message))).toBe(true);
  });

  it("distinguishes selected inventory from a disconnected status read", async () => {
    const service = serviceFor(snapshot({ Error: { Code: "device_disconnected" } }));
    render(<App service={service} />);

    expect(await screen.findByText("Device unavailable")).toBeInTheDocument();
    expect(screen.queryByText("Device available")).not.toBeInTheDocument();
    expect(document.querySelector(".connection")).toHaveClass("offline");
    expect(screen.getAllByRole("alert").every((alert) => alert.textContent?.includes("Mouse disconnected."))).toBe(true);
    expect(screen.getByText("Serial alpha")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Reset to factory/ })).toBeEnabled();
  });

  it("keeps inventory errors authoritative over a successful status read", async () => {
    const service = serviceFor(snapshot(), {
      RefreshInventory: vi.fn().mockResolvedValue({ Devices: [selectedDevice], Selected: null, Error: { Code: "selection_required" } }),
    });
    render(<App service={service} />);

    expect(await screen.findByText("Device unavailable")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("selection required");
  });

  it("requests live status on mount instead of trusting a hardware-free cached snapshot", async () => {
    const service = serviceFor(snapshot({ Connection: "", Battery: null }), {
      RefreshStatus: vi.fn().mockResolvedValue(snapshot({ Connection: "dongle", Battery: 84 })),
    });
    render(<App service={service} />);

    expect(await screen.findByText("Device available")).toBeInTheDocument();
    expect(screen.getByText("Battery 84%")).toBeInTheDocument();
    expect(service.RefreshStatus).toHaveBeenCalled();
  });

  it("shows an unavailable battery when the generated binding supplies null", async () => {
		render(<App service={serviceFor(snapshot({ Battery: null }))} />);

		expect(await screen.findByText("Battery unavailable")).toBeInTheDocument();
		expect(screen.queryByText("Battery null%")).not.toBeInTheDocument();
	});

  it("derives the active DPI stage from the snapshot instead of hardcoding it", async () => {
    render(<App service={serviceFor(snapshot())} />);

    expect(await screen.findByText("Device available")).toBeInTheDocument();
    expect(screen.getByText("Active DPI: 2400")).toBeInTheDocument();
  });

  it("renders a physical stage from its acknowledged mapping and keeps missing mappings unknown", async () => {
    const mapped = snapshot({ ObservedStage: 3, ObservedDPI: 1600 } as Snapshot);
    const { rerender } = render(<App service={serviceFor(mapped)} />);

    expect(await screen.findByText("Active DPI: 1600")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Stage 3, active" })).toBeInTheDocument();

    rerender(<App service={serviceFor(snapshot({ ObservedStage: 3, ObservedDPI: null } as Snapshot))} />);
    expect(await screen.findByText("Active DPI: unknown")).toBeInTheDocument();
  });

  it("renders only the stages enabled by the firmware StageMask", async () => {
    const masked = snapshot({ Pending: { ...configuration(), StageMask: 0x0f } });
    render(<App service={serviceFor(masked)} />);

    await screen.findByText("Device available");
    expect(screen.getByRole("slider", { name: "Stage 4 DPI" })).toBeInTheDocument();
    expect(screen.queryByRole("slider", { name: "Stage 5 DPI" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Stage 5" })).not.toBeInTheDocument();
  });

  it("colors each stage slider with its real stage color", async () => {
    render(<App service={serviceFor(snapshot())} />);

    const slider = (await screen.findByRole("slider", { name: "Stage 4 DPI" })) as HTMLInputElement;
    expect(slider.style.getPropertyValue("--stage-color")).toBe("rgb(0, 255, 255)");

    fireEvent.click(screen.getByRole("button", { name: "Stage 1" }));
    const slider1 = (await screen.findByRole("slider", { name: "Stage 1 DPI" })) as HTMLInputElement;
    expect(slider1.style.getPropertyValue("--stage-color")).toBe("rgb(255, 0, 0)");
  });

  it("colors each stage dot with its real stage color", async () => {
    render(<App service={serviceFor(snapshot())} />);

    await screen.findByText("Device available");
    const dot = screen.getByRole("button", { name: "Stage 1" }) as HTMLElement;
    expect(dot.style.getPropertyValue("--dot-color")).toBe("rgb(255, 0, 0)");
  });

  it("marks the active stage circle as pressed", async () => {
    render(<App service={serviceFor(snapshot())} />);

    await screen.findByText("Device available");
    expect(screen.getByRole("button", { name: "Stage 4, active" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Stage 1" })).toHaveAttribute("aria-pressed", "false");
  });

  it("applies an active stage change directly to the device", async () => {
    const service = serviceFor(snapshot());
    render(<App service={service} />);

    fireEvent.click(await screen.findByRole("button", { name: "Stage 1" }));

    await waitFor(() => expect(service.StageDPI).toHaveBeenCalledWith(expect.objectContaining({ ActiveStage: 1 })));
	await waitFor(() => expect(service.ApplyDPI).toHaveBeenCalledOnce());
	expect(await screen.findByText("Applied")).toBeInTheDocument();
  });

  it("blocks the full workspace until overlapping automatic configuration applies settle", async () => {
  const dpiStage = deferred<Snapshot>();
  const dpiApply = deferred<Snapshot>();
  const service = serviceFor(snapshot({ Pending: { ...configuration(), ActiveStage: 1 }, Applied: { ...configuration(), ActiveStage: 1 } }), {
    StageDPI: vi.fn().mockReturnValue(dpiStage.promise),
    ApplyDPI: vi.fn().mockReturnValue(dpiApply.promise),
  });
  render(<App service={service} />);

  const stageSlider = await screen.findByRole("slider", { name: "Stage 1 DPI" });
  await waitFor(() => expect(stageSlider).toBeEnabled());
  fireEvent.change(stageSlider, { target: { value: "1600" } });
  await waitFor(() => expect(service.StageDPI).toHaveBeenCalledOnce());
  expect(screen.getByText("Working…")).toBeInTheDocument();
  expect(screen.getByRole("status", { name: "Operation status" })).toBeInTheDocument();
  expect(screen.getByRole("status", { name: "Operation status" })).toHaveAttribute("aria-live", "polite");
  expect(screen.getByRole("main").closest(".workspace-shell")).toHaveAttribute("aria-busy", "true");
  expect(document.querySelector(".workspace-shell-content")).toHaveAttribute("inert");

  await act(async () => dpiStage.resolve(snapshot({ Pending: { ...configuration(), DPI: [1600, ...configuration().DPI.slice(1)] } })));
  await waitFor(() => expect(service.ApplyDPI).toHaveBeenCalledOnce());
  expect(screen.getByText("Working…")).toBeInTheDocument();

  await act(async () => dpiApply.resolve(snapshot({ Firmware: "success" })));
  await waitFor(() => expect(screen.queryByText("Working…")).not.toBeInTheDocument());
  expect(screen.getByRole("main").closest(".workspace-shell")).toHaveAttribute("aria-busy", "false");
  expect(document.querySelector(".workspace-shell-content")).not.toHaveAttribute("inert");
});

it("requires confirmation before factory reset and reports a reset failure", async () => {
    const service = serviceFor(snapshot());
    render(<App service={service} />);

    fireEvent.click(await screen.findByRole("button", { name: /Reset to factory/ }));

    expect(service.ResetToFactory).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Confirm factory reset" }));

    await waitFor(() => expect(service.ResetToFactory).toHaveBeenCalledOnce());
    expect(await screen.findByText("Reset")).toBeInTheDocument();
  });

  it("cancels a displayed factory reset without calling the desktop service", async () => {
    const service = serviceFor(snapshot());
    render(<App service={service} />);

    fireEvent.click(await screen.findByRole("button", { name: /Reset to factory/ }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel factory reset" }));

    expect(service.ResetToFactory).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Confirm factory reset" })).not.toBeInTheDocument();
  });

  it("applies a DPI edit directly without a dedicated Apply button", async () => {
    const service = serviceFor(snapshot({ Pending: { ...configuration(), ActiveStage: 1 }, Applied: { ...configuration(), ActiveStage: 1 } }));
    render(<App service={service} />);

    const input = await screen.findByRole("slider", { name: "Stage 1 DPI" });
    await waitFor(() => expect(input).toBeEnabled());
    fireEvent.change(input, { target: { value: "1600" } });

    await waitFor(() => expect(service.StageDPI).toHaveBeenCalledWith(expect.objectContaining({ DPI: expect.arrayContaining([1600]) })));
    await waitFor(() => expect(service.ApplyDPI).toHaveBeenCalledOnce());
    expect(screen.queryByRole("button", { name: "Apply DPI" })).not.toBeInTheDocument();
    expect(await screen.findByText("Applied")).toBeInTheDocument();
  });

  it("writes to the mouse once when a slider moves through several values", async () => {
    const service = serviceFor(snapshot({ Pending: { ...configuration(), ActiveStage: 1 }, Applied: { ...configuration(), ActiveStage: 1 } }));
    render(<App service={service} />);

    const slider = await screen.findByRole("slider", { name: "Stage 1 DPI" });
    await waitFor(() => expect(slider).toBeEnabled());
    for (const value of ["1000", "1300", "1600"]) fireEvent.change(slider, { target: { value } });
    expect(screen.getByRole("spinbutton", { name: "Stage 1 DPI" })).toHaveValue(1600);
    expect(service.StageDPI).not.toHaveBeenCalled();

    await waitFor(() => expect(service.ApplyDPI).toHaveBeenCalledOnce());
    expect(service.StageDPI).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ DPI: [1600, ...configuration().DPI.slice(1)] }));
  });

  it("renders distinct firmware and persistence outcomes with a persistence-only retry", async () => {
    const service = serviceFor(snapshot({ Firmware: "success", Persistence: "failed", RetryAvailable: true }) as Snapshot, { RetryPersistence: vi.fn().mockResolvedValue(snapshot({ Firmware: "success", Persistence: "success", RetryAvailable: false }) as Snapshot) });
    render(<App service={service} />);

    expect(await screen.findByRole("alert")).toHaveTextContent("Applied to mouse; local save failed.");
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() => expect(service.RetryPersistence).toHaveBeenCalledTimes(1));
    expect(await screen.findByText("Saved")).toBeInTheDocument();
  });

  it("keeps persisted odd debounce milliseconds unchanged in the controls", async () => {
    const service = serviceFor(snapshot(), {
      GetDebounceSnapshot: vi.fn().mockResolvedValue(debounceSnapshot({ Desired: 25, Applied: 25, Persisted: 25 })),
    });
    render(<App service={service} />);

    await screen.findByRole("slider", { name: "Key response time" });
    expect(screen.queryByText("Applied 25 ms")).not.toBeInTheDocument();
    const slider = screen.getByRole("slider", { name: "Key response time" });
    await waitFor(() => expect(slider).toBeEnabled());
    expect(slider).toHaveValue("25");
    fireEvent.change(slider, { target: { value: "3" } });
    await waitFor(() => expect(service.StageDebounce).toHaveBeenCalledWith(3));
  });

  it("renders pending firmware as queued feedback during automatic synchronization", async () => {
    render(<App service={serviceFor(snapshot({ Firmware: "pending" }))} />);

    expect(await screen.findByRole("status", { name: "Operation status" })).toHaveTextContent("Working…");
    expect(screen.queryByText("Firmware synchronization failed")).not.toBeInTheDocument();
  });

  it.each([
    ["permission_denied", "Permission denied. Configure udev access for the hidraw device, then reconnect the mouse."],
    ["device_disconnected", "Mouse disconnected. Reconnect the receiver or mouse, then try again."],
  ])("names every affected panel in one actionable %s alert", async (code, message) => {
    const failed = { Firmware: "failed", Error: { Code: code } };
    const service = serviceFor(snapshot(), {
      GetPollingSnapshot: vi.fn().mockResolvedValue(pollingSnapshot(failed)),
      GetDebounceSnapshot: vi.fn().mockResolvedValue(debounceSnapshot(failed)),
      GetNormalSleepSnapshot: vi.fn().mockResolvedValue(normalSleepSnapshot(failed)),
      GetRemapSnapshot: vi.fn().mockResolvedValue(remapSnapshot(failed)),
      RefreshInventory: vi.fn().mockResolvedValue({
        Devices: [selectedDevice],
        Selected: selectedDevice,
        Error: { Code: code },
      }),
    });
    render(<App service={service} />);

    await waitFor(() => expect(screen.getAllByRole("alert").filter(alert => alert.classList.contains("feedback-message"))).toHaveLength(1));
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent(message);
    for (const label of ["Mouse settings", "Polling rate", "Sleep", "Key response time", "Buttons"]) expect(alert).toHaveTextContent(label);
    expect(document.querySelector(".device-status")).not.toHaveTextContent(message);
  });

  it("refreshes acknowledged colors without replacing editable pending controls", async () => {
    const listeners: Array<(event: ConfigurationEvent) => void> = [];
    const acknowledgedColors = [[12, 34, 56], [23, 45, 67], [34, 56, 78], [45, 67, 89], [56, 78, 90], [67, 89, 101], [78, 90, 112], [89, 101, 123]];
    const acknowledged = { ...configuration(), Colors: acknowledgedColors, ActiveStage: 1 };
    const pending = { ...configuration(1600), ActiveStage: 1 };
    const service = serviceFor(snapshot({ Applied: { ...configuration(), ActiveStage: 1 }, Pending: { ...configuration(), ActiveStage: 1 } }), {
      OnConfiguration: vi.fn().mockImplementation((callback) => { listeners.push(callback); return () => {}; }),
    });
    render(<App service={service} />);

    await screen.findByText("Device available");
    await act(async () => listeners[0]({ Binding: selectedDevice, Snapshot: snapshot({ Applied: acknowledged, Pending: pending, Revision: 1 }) }));

    expect((screen.getByRole("slider", { name: "Stage 1 DPI" }) as HTMLInputElement).value).toBe("1600");
    expect((screen.getByRole("slider", { name: "Stage 1 DPI" }) as HTMLInputElement).style.getPropertyValue("--stage-color")).toBe("rgb(12, 34, 56)");
    expect((screen.getByRole("button", { name: "Stage 1, active" }) as HTMLElement).style.getPropertyValue("--dot-color")).toBe("rgb(12, 34, 56)");
    expect((document.querySelector(".color-swatch") as HTMLElement).style.background).toBe("rgb(12, 34, 56)");
  });

  it("stages and applies a custom color for the active DPI stage only", async () => {
    const service = serviceFor(snapshot());
    render(<App service={service} />);

    // The stage color has one home: Lighting, with the effects that show it.
    await screen.findByRole("slider", { name: "Stage 4 DPI" });
    expect(screen.queryByRole("button", { name: "Stage 4 color" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("link", { name: "Lighting" }));
    await chooseLightingEffect("Static DPI");
    await waitFor(() => expect(screen.getByRole("button", { name: "Stage 4 color" })).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: "Stage 4 color" }));
    const picker = screen.getByRole("textbox", { name: "Hex color" });
    expect(picker).toHaveValue("#00ffff");
    fireEvent.change(picker, { target: { value: "#123456" } });

    await waitFor(() => expect(service.ApplyDPI).toHaveBeenCalledOnce());
    const colors = configuration().Colors!.map((color, index) => (index === 3 ? [0x12, 0x34, 0x56] : color));
    expect(service.StageDPI).toHaveBeenCalledExactlyOnceWith({ ...configuration(), Colors: colors });
  });

  it("ignores acknowledged color events from a mismatched binding", async () => {
    const listeners: Array<(event: ConfigurationEvent) => void> = [];
    const service = serviceFor(snapshot({ Applied: { ...configuration(), ActiveStage: 1 }, Pending: { ...configuration(), ActiveStage: 1 } }), {
      OnConfiguration: vi.fn().mockImplementation((callback) => { listeners.push(callback); return () => {}; }),
    });
    render(<App service={service} />);

    await screen.findByText("Device available");
    await act(async () => {});
    await act(async () => listeners[0]({
      Binding: { ...selectedDevice, ID: { ...selectedDevice.ID, Serial: "bravo" }, Path: "/dev/hidraw1" },
      Snapshot: snapshot({ Applied: { ...configuration(), Colors: [[12, 34, 56], ...configuration().Colors!.slice(1)], ActiveStage: 1 } }),
    }));

    expect((screen.getByRole("slider", { name: "Stage 1 DPI" }) as HTMLInputElement).style.getPropertyValue("--stage-color")).toBe("rgb(255, 0, 0)");
    expect((document.querySelector(".color-swatch") as HTMLElement).style.background).toBe("rgb(255, 0, 0)");
  });

  it("restores the last applied DPI state when the desktop service restarts", async () => {
    const restored = snapshot({ Applied: { ...configuration(1600), ActiveStage: 1 }, Pending: { ...configuration(1600), ActiveStage: 1 }, Revision: 2 });
    render(<App service={serviceFor(restored)} />);

    expect(await screen.findByRole("slider", { name: "Stage 1 DPI" })).toHaveValue("1600");
	expect(screen.queryByRole("button", { name: /Save to Device/ })).not.toBeInTheDocument();
  });

  it("subscribes to status events on mount and applies heartbeats and stage presses", async () => {
    const listeners: Array<(event: { Connection?: string; Battery?: number | null; ActiveStage?: number | null }) => void> = [];
    const service = serviceFor(snapshot({ Battery: undefined }), {
      OnStatusEvent: vi.fn().mockImplementation((callback) => { listeners.push(callback); return () => { }; }),
    });
    render(<App service={service} />);

    expect(await screen.findByText("Device available")).toBeInTheDocument();
    expect(screen.getByText("Battery unavailable")).toBeInTheDocument();

    listeners[0]({ Connection: "dongle", Battery: 90 });
    expect(await screen.findByText("Battery 90%")).toBeInTheDocument();

    listeners[0]({ ActiveStage: 2 });
    expect(await screen.findByRole("button", { name: "Stage 2, active" })).toHaveAttribute("aria-pressed", "true");

    listeners[0]({ Connection: "", Battery: null });
    expect(await screen.findByText("Device available")).toBeInTheDocument();
  });

  it("keeps its subscription active across status events without re-mounting", async () => {
    const listeners: Array<(event: { Connection?: string; Battery?: number | null; ActiveStage?: number | null }) => void> = [];
    const service = serviceFor(snapshot(), {
      OnStatusEvent: vi.fn().mockImplementation((callback) => { listeners.push(callback); return () => { }; }),
    });
    const { unmount } = render(<App service={service} />);

    await screen.findByText("Device available");
    expect(service.OnStatusEvent).toHaveBeenCalledTimes(1);

    listeners[0]({ Battery: 55 });
    expect(await screen.findByText("Battery 55%")).toBeInTheDocument();

    unmount();
    expect(listeners.length).toBe(1);
  });

  it("hides the selector for one selected device and shows it when explicit selection is required", async () => {
    const alpha = { ID: { VendorID: 0x1D57, ProductID: 0xFA60, Serial: "alpha" }, Path: "/dev/hidraw0", Profile: "attack-shark-x6", Eligible: true };
    const bravo = { ID: { VendorID: 0x1D57, ProductID: 0xFA60, Serial: "bravo" }, Path: "/dev/hidraw1", Profile: "attack-shark-x6", Eligible: true };
    const oneDevice = {
      ...serviceFor(snapshot()),
      RefreshInventory: vi.fn().mockResolvedValue({ Devices: [alpha], Selected: alpha, Error: { Code: "" } }),
      SelectDevice: vi.fn(),
    } as unknown as DesktopService;
    const { rerender } = render(<App service={oneDevice} />);

    expect(await screen.findByText("Device available")).toBeInTheDocument();
    expect((oneDevice as unknown as { RefreshInventory: ReturnType<typeof vi.fn> }).RefreshInventory).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("combobox", { name: "Mouse device" })).not.toBeInTheDocument();

    const manyDevices = {
      ...serviceFor(snapshot()),
      RefreshInventory: vi.fn().mockResolvedValue({ Devices: [alpha, bravo], Selected: null, Error: { Code: "selection_required" } }),
      SelectDevice: vi.fn().mockResolvedValue({ Devices: [alpha, bravo], Selected: bravo, Error: { Code: "" } }),
    } as unknown as DesktopService;
    rerender(<App service={manyDevices} />);

    const selector = await screen.findByRole("combobox", { name: "Mouse device" });
    expect(screen.getByRole("alert")).toHaveTextContent("selection required");
    fireEvent.change(selector, { target: { value: "bravo" } });
    await waitFor(() => expect((manyDevices as unknown as { SelectDevice: ReturnType<typeof vi.fn> }).SelectDevice).toHaveBeenCalledWith(bravo.ID));
  });

  it("treats a selected session-only device as ready without showing ambiguity", async () => {
    const sessionOnly = {
      ID: { VendorID: 0x1D57, ProductID: 0xFA60, Serial: "session-1234" },
      Path: "/dev/hidraw3",
      Profile: "attack-shark-x6",
      Eligible: true,
      Warning: "session-only (no serial)",
      Connection: "dongle",
    };
    const selectedBinding: Binding = {
      ID: sessionOnly.ID,
      ProfileID: sessionOnly.Profile,
      Path: sessionOnly.Path,
      InventoryRevision: 1,
      SessionOnly: true,
    };
    const service = serviceFor(snapshot(), {
      RefreshInventory: vi.fn().mockResolvedValue({ Devices: [sessionOnly], Selected: selectedBinding, Error: { Code: "" } }),
    });
    render(<App service={service} />);

    expect(await screen.findByText("Device available")).toBeInTheDocument();
    expect(screen.queryByText(/ambiguous identity/)).not.toBeInTheDocument();
	expect(screen.getByRole("button", { name: /Reset to factory/ })).toBeEnabled();
    expect(screen.getAllByRole("button", { name: /^Stage \d/ }).every((button) => !(button as HTMLButtonElement).disabled)).toBe(true);
    expect(screen.getAllByRole("slider").every((slider) => !(slider as HTMLInputElement).disabled)).toBe(true);
  });

  it("shows compact serial identity without exposing raw USB IDs", async () => {
    const alpha = { ID: { VendorID: 0x1D57, ProductID: 0xFA60, Serial: "alpha" }, Path: "/dev/hidraw0", Profile: "attack-shark-x6", Eligible: true };
    const unavailable = { ID: { VendorID: 0x1D57, ProductID: 0xFA60, Serial: "" }, Path: "/dev/hidraw2", Profile: "attack-shark-x6", Eligible: false, Warning: "ambiguous identity", Connection: "dongle" };
    const service = serviceFor(snapshot({ Error: { Code: "stale_binding" } }), {
      RefreshInventory: vi.fn().mockResolvedValue({ Devices: [alpha, unavailable], Selected: alpha, Error: { Code: "stale_binding" } }),
    });
    render(<App service={service} />);

    expect(await screen.findByText("Serial alpha")).toBeInTheDocument();
    expect(screen.queryByText(/VID 1D57|PID FA60/i)).not.toBeInTheDocument();
    expect(screen.getByText("Connection: dongle")).toBeInTheDocument();
    expect(screen.getByText("ambiguous identity")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Device connection changed. Refresh the device list and select the mouse again before saving.");
  });

  it("shows an ineligible receiver without enabling configuration controls", async () => {
    const unavailable = { ID: { VendorID: 0x1D57, ProductID: 0xFA60, Serial: "" }, Path: "/dev/hidraw2", Profile: "attack-shark-x6", Eligible: false, Warning: "ambiguous identity", Connection: "dongle" };
    const service = serviceFor(snapshot(), {
      RefreshInventory: vi.fn().mockResolvedValue({ Devices: [unavailable], Selected: null, Error: { Code: "ambiguous_identity" } }),
    });
    render(<App service={service} />);

    expect(await screen.findByText("Receiver detected, configuration unavailable.")).toBeInTheDocument();
    expect(screen.getByText("Serial unavailable")).toBeInTheDocument();
    expect(screen.getByText("Connection: dongle")).toBeInTheDocument();
    expect(screen.getAllByText("ambiguous identity")).toHaveLength(1);
	expect(screen.getByRole("button", { name: /Reset to factory/ })).toBeDisabled();
    expect(screen.getAllByRole("button", { name: /Stage/ }).every((button) => (button as HTMLButtonElement).disabled)).toBe(true);
    expect(screen.getAllByRole("slider").every((slider) => (slider as HTMLInputElement).disabled)).toBe(true);
    expect(service.StageDPI).not.toHaveBeenCalled();
  });

  it("applies status events only when their identity matches the selected device", async () => {
    const listeners: Array<(event: { ID: { VendorID: number; ProductID: number; Serial: string }; Path: string; InventoryRevision: number; Battery?: number }) => void> = [];
    const alpha = { ID: { VendorID: 0x1D57, ProductID: 0xFA60, Serial: "alpha" }, Path: "/dev/hidraw0", InventoryRevision: 1 };
    const service = serviceFor(snapshot(), {
      OnStatusEvent: vi.fn().mockImplementation((callback) => { listeners.push(callback); return () => {}; }),
    });
    const selectedService = {
      ...service,
      RefreshInventory: vi.fn().mockResolvedValue({ Devices: [alpha], Selected: alpha, Error: { Code: "" } }),
      SelectDevice: vi.fn(),
    } as unknown as DesktopService;
    render(<App service={selectedService} />);

    expect(await screen.findByText("Battery 84%")).toBeInTheDocument();
    await act(async () => {
      listeners[0]({ ID: { ...alpha.ID, Serial: "bravo" }, Path: "/dev/hidraw1", InventoryRevision: 1, Battery: 10 });
    });
    expect(screen.getByText("Battery 84%")).toBeInTheDocument();

    await act(async () => {
      listeners[0]({ ...alpha, Battery: 90 });
    });
    expect(await screen.findByText("Battery 90%")).toBeInTheDocument();
  });

  it("exposes only implemented controls and no deferred configuration", async () => {
    render(<App service={serviceFor(snapshot())} />);

    await screen.findByText("Device available");
    expect(screen.getByRole("link", { name: "Macros" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "New macro" })).toBeInTheDocument();
    expect(screen.getByLabelText("Import macro JSON")).toHaveAttribute("type", "file");
    expect(screen.getByRole("button", { name: "Import JSON" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Export saved macro" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "New macro" }));
    expect(screen.getByRole("button", { name: "Add click" })).toBeEnabled();
    expect(screen.getByRole("group", { name: "Click type" })).toBeInTheDocument();
    expect(screen.queryByText("Advanced events and recording")).not.toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Mouse recording zone" })).not.toBeInTheDocument();
    // Local profiles are visible even when an older service does not support them.
    expect(screen.getByLabelText('Profile')).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Manage profiles' })).toBeDisabled();
    expect(screen.queryByRole("button", { name: /play|hardware.*record|record.*hardware|upload/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Save to Device/ })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Reset to factory/ })).toBeInTheDocument();
  });

  it("offers four keyboard-accessible polling choices with concise responsiveness and battery guidance", async () => {
    render(<App service={serviceFor(snapshot())} />);

    const group = await screen.findByRole("radiogroup", { name: "Polling rate" });
    expect(group).toBeInTheDocument();
    for (const rate of [125, 250, 500, 1000]) {
      expect(screen.getByRole("radio", { name: `${rate} Hz` })).toBeInTheDocument();
    }
    const selected = screen.getByRole("radio", { name: "1000 Hz" });
    selected.focus();
    expect(selected).toHaveFocus();
    expect(screen.queryByText(/Higher rates favor responsiveness; lower rates favor battery life/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/live.*polling|polling.*live/i)).not.toBeInTheDocument();
  });

  it("applies polling changes directly and refreshes completion events without remounting", async () => {
	const listeners: Array<(event: PollingConfigurationEvent) => void> = [];
    const service = serviceFor(snapshot(), {
      StagePollingRate: vi.fn().mockResolvedValue(pollingSnapshot({ Desired: 500, Applied: 1000, Firmware: "pending", Persistence: "" })),
		OnPollingConfiguration: vi.fn().mockImplementation((callback) => { listeners.push(callback); return () => {}; }),
    });
    render(<App service={service} />);

    fireEvent.click(await screen.findByRole("radio", { name: "500 Hz" }));

    await waitFor(() => expect(service.StagePollingRate).toHaveBeenCalledWith(500));
    await waitFor(() => expect(service.ApplyPollingRate).toHaveBeenCalledOnce());

	await act(async () => listeners[0]({ Binding: selectedDevice, Snapshot: pollingSnapshot({ Desired: 500, Applied: 500, Persisted: 500, Firmware: "success", Persistence: "success" }) }));
    expect(screen.getByRole("status", { name: "Operation status" })).toHaveTextContent("Applied");
  });

	it("renders polling failure and persistence failure completion events", async () => {
		const listeners: Array<(event: PollingConfigurationEvent) => void> = [];
		const service = serviceFor(snapshot(), {
			OnPollingConfiguration: vi.fn().mockImplementation((callback) => { listeners.push(callback); return () => {}; }),
		});
		render(<App service={service} />);
		await screen.findByRole("radiogroup", { name: "Polling rate" });

		await act(async () => listeners[0]({ Binding: selectedDevice, Snapshot: pollingSnapshot({ Desired: 250, Applied: 1000, Firmware: "failed", Persistence: "" }) }));
    expect(screen.getByRole("alert")).toHaveTextContent("application failed");

		await act(async () => listeners[0]({ Binding: selectedDevice, Snapshot: pollingSnapshot({ Desired: 250, Applied: 250, Firmware: "success", Persistence: "failed", RetryAvailable: true }) }));
    expect(screen.getByRole("alert")).toHaveTextContent("local save failed");
	});

	it("retries failed polling persistence and refreshes the existing polling status", async () => {
		const listeners: Array<(event: PollingConfigurationEvent) => void> = [];
		const service = serviceFor(snapshot(), {
			RetryPollingPersistence: vi.fn().mockResolvedValue(pollingSnapshot({ Desired: 500, Applied: 500, Persisted: 500, Firmware: "success", Persistence: "success", RetryAvailable: false })),
			OnPollingConfiguration: vi.fn().mockImplementation((callback) => { listeners.push(callback); return () => {}; }),
		});
		render(<App service={service} />);
		await screen.findByRole("radiogroup", { name: "Polling rate" });

		await act(async () => listeners[0]({ Binding: selectedDevice, Snapshot: pollingSnapshot({ Desired: 500, Applied: 500, Persisted: null, Firmware: "success", Persistence: "failed", RetryAvailable: true }) }));
		fireEvent.click(screen.getByRole("button", { name: "Retry" }));

		await waitFor(() => expect(service.RetryPollingPersistence).toHaveBeenCalledOnce());
	await waitFor(() => expect(screen.getByRole("status", { name: "Operation status" })).toHaveTextContent("Saved"));
	});

	it("shows acknowledged persistence for an eligible serial-less X6 binding", async () => {
		const seriallessBinding = { ...selectedDevice, ID: { ...selectedDevice.ID, Serial: "" }, SessionOnly: false };
		const service = serviceFor(snapshot(), {
			RefreshInventory: vi.fn().mockResolvedValue({ Devices: [seriallessBinding], Selected: seriallessBinding, Error: { Code: "" } }),
			GetPollingSnapshot: vi.fn().mockResolvedValue(pollingSnapshot({ Desired: 500, Applied: 500, Persisted: 500, Firmware: "success", Persistence: "success" })),
		});
		render(<App service={service} />);

		await screen.findByRole("radio", { name: "500 Hz" });
    expect(screen.getByRole("radio", { name: "500 Hz" })).toHaveAttribute("aria-checked", "true");
    expect(screen.queryByText("Applied 500 Hz")).not.toBeInTheDocument();
		expect(screen.queryByText(/session-only device/i)).not.toBeInTheDocument();
	});

  it("disables polling controls when no device is selected and confirms the combined factory API", async () => {
    const service = serviceFor(snapshot(), {
      ResetToFactory: vi.fn().mockResolvedValue({ Lanes: [], Cleanup: { Lane: "cleanup", State: "success", Code: "" }, Error: { Code: "" }, RetryAvailable: false }),
    });
    render(<App service={service} />);
    await screen.findByRole("radiogroup", { name: "Polling rate" });
    fireEvent.click(screen.getByRole("button", { name: /Reset to factory/ }));
    fireEvent.click(screen.getByRole("button", { name: "Confirm factory reset" }));
    await waitFor(() => expect(service.ResetToFactory).toHaveBeenCalledOnce());

    cleanup();
    const unavailable = serviceFor(snapshot(), {
      RefreshInventory: vi.fn().mockResolvedValue({ Devices: [], Selected: null, Error: { Code: "selection_required" } }),
    });
    render(<App service={unavailable} />);
    expect(await screen.findByRole("radio", { name: "125 Hz" })).toBeDisabled();
  });

  it("renders the angle snap, ripple control and lift-off distance controls", async () => {
    render(<App service={serviceFor(snapshot())} />);

    await screen.findByRole("group", { name: "Mouse features" });
    expect(screen.getByRole("checkbox", { name: "Angle snap" })).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Ripple control" })).toBeInTheDocument();
    expect(screen.getByRole("radiogroup", { name: "Lift-off distance" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "1 mm" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "2 mm" })).not.toBeChecked();
  });

  it("stages the angle snap toggle through StageDPI with the correct field", async () => {
    const service = serviceFor(snapshot());
    render(<App service={service} />);

    fireEvent.click(await screen.findByRole("checkbox", { name: "Angle snap" }));

    await waitFor(() => expect(service.StageDPI).toHaveBeenCalledWith(expect.objectContaining({ AngleControl: true })));
    expect(screen.getByRole("checkbox", { name: "Angle snap" })).toBeChecked();
  });

  it("stages the ripple control toggle through StageDPI with the correct field", async () => {
    const service = serviceFor(snapshot());
    render(<App service={service} />);

    fireEvent.click(await screen.findByRole("checkbox", { name: "Ripple control" }));

    await waitFor(() => expect(service.StageDPI).toHaveBeenCalledWith(expect.objectContaining({ RippleControl: true })));
    expect(screen.getByRole("checkbox", { name: "Ripple control" })).toBeChecked();
  });

  it("stages the lift-off distance through StageDPI with the correct field", async () => {
    const service = serviceFor(snapshot());
    render(<App service={service} />);

    fireEvent.click(await screen.findByRole("radio", { name: "2 mm" }));

    await waitFor(() => expect(service.StageDPI).toHaveBeenCalledWith(expect.objectContaining({ LiftDistance: 0 })));
    expect(screen.getByRole("radio", { name: "2 mm" })).toBeChecked();
  });

  it("disables the mouse feature controls when no device is selected", async () => {
    const service = serviceFor(snapshot(), {
      RefreshInventory: vi.fn().mockResolvedValue({ Devices: [], Selected: null, Error: { Code: "selection_required" } }),
    });
    render(<App service={service} />);

    await screen.findByRole("group", { name: "Mouse features" });
    expect(screen.getByRole("checkbox", { name: "Angle snap" })).toBeDisabled();
    expect(screen.getByRole("checkbox", { name: "Ripple control" })).toBeDisabled();
    expect(screen.getByRole("radio", { name: "1 mm" })).toBeDisabled();
    expect(screen.getByRole("radio", { name: "2 mm" })).toBeDisabled();
    expect(service.StageDPI).not.toHaveBeenCalled();
  });

  it("offers one effect dropdown and only applicable capture-backed controls", async () => {
    const service = serviceFor(snapshot());
    render(<App service={service} />);

    const effects = await screen.findByRole("radiogroup", { name: "Lighting effect" });
    expect(within(effects).getAllByRole("radio")).toHaveLength(7);
    expect(within(effects).getByRole("radio", { name: "Off" })).toBeInTheDocument();
    expect(within(effects).getByRole("radio", { name: "Fixed" })).toBeInTheDocument();
    expect(within(effects).getByRole("radio", { name: "Breathing DPI" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Custom color" })).toBeInTheDocument();
    expect(screen.queryByRole("radio", { name: "#00FF00" })).not.toBeInTheDocument();
    expect(screen.queryByRole("radiogroup", { name: /speed/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();

    await chooseLightingEffect("Breathing");
    await waitFor(() => expect(service.StageLighting).toHaveBeenCalledWith({ Mode: 0x20, TemplateID: "breathing-green" }));
    expect(screen.getByRole("button", { name: "Custom color" })).toBeInTheDocument();
    expect(screen.queryByRole("radio", { name: /#00FF00|#F95EFE|#007FFF|#00FFFF/ })).not.toBeInTheDocument();
    await chooseLightingEffect("Neon");
    await waitFor(() => expect(service.StageLighting).toHaveBeenCalledWith({ Mode: 0x30, TemplateID: "neon-one" }));
    const neon = screen.getByRole("radiogroup", { name: "Neon speed" });
    expect(within(neon).getAllByRole("radio").map((radio) => radio.closest("label")!.textContent)).toEqual(["Slow", "Fast"]);
    expect(screen.queryByText(/Variant/)).not.toBeInTheDocument();
  });

  it("shows only the custom color picker for effects that accept a custom color", async () => {
    const service = serviceFor(snapshot());
    render(<App service={service} />);

    for (const label of ["Fixed", "Breathing"]) {
      await chooseLightingEffect(label);
      await waitFor(() => expect(screen.getByRole("button", { name: "Custom color" })).toBeInTheDocument());
      expect(screen.queryByRole("group", { name: "Lighting color" })).not.toBeInTheDocument();
      expect(document.querySelectorAll("input[name='lighting-color']")).toHaveLength(0);
    }
  });

  it("renders the lighting color and effect headings once", async () => {
    const service = serviceFor(snapshot());
    const { container } = render(<App service={service} />);

    await screen.findByRole("button", { name: "Custom color" });
    const lighting = container.querySelector("#lighting")!;
    expect([...lighting.querySelectorAll("h2, legend, span:not(.sr-only)")].filter((node) => node.textContent === "Lighting color")).toHaveLength(1);
    expect([...lighting.querySelectorAll("h2, legend, span:not(.sr-only)")].filter((node) => node.textContent === "Effect")).toHaveLength(1);
  });

  it("hides the color group for every non-color effect and an unknown pending mode", async () => {
    const service = serviceFor(snapshot());
    render(<App service={service} />);

    await screen.findByRole("button", { name: "Custom color" });
    for (const label of ["Off", "Neon", "Color Breathing", "Static DPI", "Breathing DPI"]) {
      await chooseLightingEffect(label);
      await waitFor(() => expect(screen.queryByRole("group", { name: "Lighting color" })).not.toBeInTheDocument());
      expect(document.querySelectorAll("input[name='lighting-color']")).toHaveLength(0);
    }

    cleanup();
    const unknown = serviceFor(snapshot(), {
      GetLightingSnapshot: vi.fn().mockResolvedValue(lightingSnapshot({ Pending: { Mode: 0x70 as 0x10, TemplateID: "unknown" } })),
    });
    render(<App service={unknown} />);
    await screen.findByRole("radiogroup", { name: "Lighting effect" });
    expect(screen.queryByRole("group", { name: "Lighting color" })).not.toBeInTheDocument();
    expect(document.querySelectorAll("input[name='lighting-color']")).toHaveLength(0);
    expect(unknown.StageLighting).not.toHaveBeenCalled();
  });

  it("offers a custom color picker only for custom-color effects and stages it in uppercase", async () => {
    const service = serviceFor(snapshot());
    render(<App service={service} />);

    const well = await screen.findByRole("button", { name: "Custom color" });
    await waitFor(() => expect(well).toBeEnabled());
    expect((well.querySelector("i") as HTMLElement).style.backgroundColor).toBe("rgb(0, 255, 0)");
    fireEvent.click(well);
    const picker = screen.getByRole("textbox", { name: "Hex color" });
    expect(picker).toHaveValue("#00ff00");
    fireEvent.change(picker, { target: { value: "#ff7f00" } });
    await waitFor(() => expect(service.StageLighting).toHaveBeenCalledWith({ Mode: 0x10, TemplateID: "fixed-green", Color: "#FF7F00" }));

    await chooseLightingEffect("Breathing");
    await waitFor(() => expect(screen.getByRole("button", { name: "Custom color" })).toBeInTheDocument());
    await chooseLightingEffect("Neon");
    await waitFor(() => expect(screen.queryByRole("button", { name: "Custom color" })).not.toBeInTheDocument());
  });

  it("shows a pending custom color in the picker and stages a new one for Breathing", async () => {
    const service = serviceFor(snapshot(), {
      GetLightingSnapshot: vi.fn().mockResolvedValue(lightingSnapshot({ Pending: { Mode: 0x20, TemplateID: "breathing-green", Color: "#123456" } })),
    });
    render(<App service={service} />);

    await waitFor(() => expect(screen.getByRole("button", { name: "Custom color" })).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: "Custom color" }));
    const picker = screen.getByRole("textbox", { name: "Hex color" });
    expect(picker).toHaveValue("#123456");
    expect(document.querySelectorAll("input[name='lighting-color']")).toHaveLength(0);
    fireEvent.change(picker, { target: { value: "#00ffaa" } });
    await waitFor(() => expect(service.StageLighting).toHaveBeenCalledWith({ Mode: 0x20, TemplateID: "breathing-green", Color: "#00FFAA" }));
  });

  it("offers one speed step per variant and stages only its template", async () => {
    const service = serviceFor(snapshot());
    render(<App service={service} />);

    await chooseLightingEffect("Breathing DPI");
    const speeds = await screen.findByRole("radiogroup", { name: "Breathing DPI speed" });
    expect(within(speeds).getAllByRole("radio")).toHaveLength(3);
    expect(speedStep("Breathing DPI speed", "Slow")).toBeChecked();
    expect(speedStep("Breathing DPI speed", "Medium")).not.toBeChecked();
    fireEvent.click(speedStep("Breathing DPI speed", "Fast"));
    await waitFor(() => expect(service.StageLighting).toHaveBeenCalledWith({ Mode: 0x60, TemplateID: "breathing-dpi-three" }));
  });

  it("applies lighting selections directly without a dedicated Apply button", async () => {
    const service = serviceFor(snapshot());
    render(<App service={service} />);

    await chooseLightingEffect("Breathing DPI");
    await waitFor(() => expect(screen.getByRole("radiogroup", { name: "Breathing DPI speed" })).toBeInTheDocument());
    fireEvent.click(speedStep("Breathing DPI speed", "Medium"));
    await waitFor(() => expect(service.StageLighting).toHaveBeenCalledWith({ Mode: 0x60, TemplateID: "breathing-dpi-two" }));
    await waitFor(() => expect(service.ApplyLighting).toHaveBeenCalledTimes(2));
    expect(screen.queryByRole("button", { name: "Apply lighting" })).not.toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("status", { name: "Operation status" })).toHaveTextContent("Applied"));
  });

  it.each([
    ["permission_denied", "Permission denied. Configure udev access for the hidraw device, then reconnect the mouse."],
    ["device_disconnected", "Mouse disconnected. Reconnect the receiver or mouse, then try again."],
  ])("shows a lighting %s failure without reporting success", async (code, message) => {
    const service = serviceFor(snapshot(), {
      ApplyLighting: vi.fn().mockResolvedValue({ Pending: { Mode: 0x10, TemplateID: "fixed-green" }, Applied: null, Effects: [], Revision: 1, Firmware: "failed", Error: { Code: code } }),
    });
    render(<App service={service} />);

    await chooseLightingEffect("Fixed");

    expect(await screen.findByRole("alert")).toHaveTextContent(`Lighting: ${message}`);
    expect(screen.queryByText("Lighting applied")).not.toBeInTheDocument();
  });

  it("keeps the complete control surface mounted when workspace navigation changes", async () => {
    render(<App service={serviceFor(snapshot())} />);

    await screen.findByRole("slider", { name: "Stage 4 DPI" });
    fireEvent.click(screen.getByRole("link", { name: "Lighting" }));
    expect(screen.getByRole("slider", { name: "Stage 4 DPI" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "1000 Hz" })).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Angle snap" })).toBeInTheDocument();
    expect(screen.getByRole("radiogroup", { name: "Lighting effect" })).toBeInTheDocument();
    expect(document.getElementById("device")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reset to factory" })).toBeInTheDocument();
  });

  it("groups the mounted control surface into five navigable workspace views", async () => {
    render(<App service={serviceFor(snapshot())} />);

    await screen.findByRole("slider", { name: "Stage 4 DPI" });
    expect(screen.getByRole("region", { name: "Performance" })).toHaveAttribute("data-active", "true");
    fireEvent.click(screen.getByRole("link", { name: "Device" }));

    expect(screen.getByRole("region", { name: "Device" })).toHaveAttribute("data-active", "true");
    expect(document.getElementById("workspace-view-performance")).toHaveAttribute("data-active", "false");
    expect(screen.getByRole("button", { name: "Reset to factory" })).toBeInTheDocument();
  });
});


it("uses one animated feedback region during apply and removes duplicate success messages", async () => {
  const request = deferred<Snapshot>();
  const service = serviceFor(snapshot(), { ApplyDPI: vi.fn().mockReturnValue(request.promise) });
  render(<App service={service} />);
  fireEvent.click(await screen.findByRole("button", { name: "Stage 1" }));
  await waitFor(() => expect(service.ApplyDPI).toHaveBeenCalledOnce());
  const status = screen.getByRole("status", { name: "Operation status" });
  expect(status).toHaveTextContent("Working…");
  expect(document.querySelectorAll(".pending-spinner")).toHaveLength(1);
  await act(async () => request.resolve(snapshot({ Firmware: "success", Revision: 1 })));
  expect(screen.getByRole("status", { name: "Operation status" })).toHaveTextContent("Applied");
  expect(screen.queryByText("Firmware applied")).not.toBeInTheDocument();
  expect(screen.queryByText("Persistence saved")).not.toBeInTheDocument();
  expect(screen.queryByText("DPI applied.")).not.toBeInTheDocument();
});


it("keeps the existing controls without redundant workspace and settings prose", async () => {
  render(<App service={serviceFor(snapshot())} />);
  await screen.findByRole("radio", { name: "500 Hz" });
  for (const text of ["DPI, polling rate, and normal sleep.", "Effect labels are supplied by the device.", "Colors are supplied by the selected effect.", "Higher rates favor responsiveness; lower rates favor battery life.", "Lower values reduce click response latency.", "Installed application", "Remaining battery capacity"]) {
    expect(screen.queryByText(text)).not.toBeInTheDocument();
  }
  expect(screen.getByRole("radio", { name: "500 Hz" })).toBeEnabled();
  expect(screen.getByRole("slider", { name: "Key response time" })).toBeEnabled();
  expect(screen.getByLabelText("Key response time value")).toHaveTextContent("8 ms");
  expect(screen.getByRole("button", { name: "Apply remap" })).toBeInTheDocument();
});


it.each([
  ["DPI", "RetryPersistence", "GetSnapshot"],
  ["polling", "RetryPollingPersistence", "GetPollingSnapshot"],
  ["debounce", "RetryDebouncePersistence", "GetDebounceSnapshot"],
  ["sleep", "RetryNormalSleepPersistence", "GetNormalSleepSnapshot"],
] as const)("animates a local %s persistence retry without resending settings", async (lane, method, getter) => {
  const pending = deferred<unknown>();
  const failed = { Firmware: "success", Persistence: "failed", RetryAvailable: true };
  const current = lane === "DPI" ? snapshot(failed) : lane === "polling" ? pollingSnapshot(failed) : lane === "debounce" ? debounceSnapshot(failed) : normalSleepSnapshot(failed);
  const service = serviceFor(lane === "DPI" ? current as Snapshot : snapshot(), {
    [getter]: vi.fn().mockResolvedValue(current),
    [method]: vi.fn().mockReturnValue(pending.promise),
  });
  render(<App service={service} />);
  fireEvent.click(await screen.findByRole("button", { name: "Retry" }));
  await waitFor(() => expect(service[method]).toHaveBeenCalledOnce());
  expect(screen.getByRole("status", { name: "Operation status" })).toHaveTextContent("Working…");
  expect(document.querySelectorAll(".pending-spinner")).toHaveLength(1);
  await act(async () => pending.resolve({ ...current, Persistence: "success", RetryAvailable: false }));
  expect(screen.getByRole("status", { name: "Operation status" })).toHaveTextContent("Saved");
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  for (const request of [service.StageDPI, service.ApplyDPI, service.StagePollingRate, service.ApplyPollingRate, service.StageDebounce, service.ApplyDebounce, service.StageNormalSleep, service.ApplyNormalSleep]) expect(request).not.toHaveBeenCalled();
});


const unifiedInfo = (overrides: Partial<import("./desktop-contract").UnifiedUpdateInfo> = {}) => ({
  Version: "2.0.0", AppAvailable: true, AppInstalled: false, AppError: "",
  PolicyState: "outdated", PolicyInstalled: false, PolicyError: "", RelaunchError: "", ...overrides,
});

it("applies directly in one update window without navigating and retains progress and partial outcomes", async () => {
  const pending = deferred<ReturnType<typeof unifiedInfo>>();
  const service = serviceFor(snapshot(), {
    CheckUnifiedUpdates: vi.fn().mockResolvedValue(unifiedInfo()),
    ApplyUnifiedUpdate: vi.fn().mockReturnValue(pending.promise), CheckForUpdate: vi.fn(),
  });
  render(<App service={service} />);
  const window = await screen.findByRole("region", { name: "Updates" });
  expect(within(window).getByRole("button", { name: "Apply updates" })).toBeEnabled();
  expect(screen.queryByRole("button", { name: "Review updates" })).not.toBeInTheDocument();
  expect(screen.getByRole("region", { name: "Performance" })).toHaveAttribute("data-active", "true");
  expect(within(screen.getByRole("region", { name: "Device" })).queryByRole("button", { name: "Check for updates" })).not.toBeInTheDocument();
  expect(document.querySelectorAll(".update-window")).toHaveLength(1);
  expect(service.CheckUnifiedUpdates).toHaveBeenCalledExactlyOnceWith();
  expect(service.CheckForUpdate).not.toHaveBeenCalled();
  expect(service.ApplyUnifiedUpdate).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Apply updates" }));
  await waitFor(() => expect(service.ApplyUnifiedUpdate).toHaveBeenCalledExactlyOnceWith());
  expect(screen.getByRole("button", { name: "Apply updates" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Check for updates" })).toBeDisabled();
  expect(document.querySelectorAll(".pending-spinner")).toHaveLength(1);
  expect(within(window).getByRole("status")).toHaveTextContent("Applying updates…");
  fireEvent.click(within(window).getByRole("button", { name: "Apply updates" }));
  expect(service.ApplyUnifiedUpdate).toHaveBeenCalledTimes(1);
  await act(async () => pending.resolve(unifiedInfo({ AppInstalled: true, PolicyInstalled: true, PolicyError: "reload failed", RelaunchError: "launch failed" })));
  expect(screen.getByText("USB policy written; reload or activation failed.")).toBeInTheDocument();
  expect(screen.getByText("AppImage replaced; relaunch failed.")).toBeInTheDocument();
  expect(screen.getByText("USB permissions: reload failed")).toBeInTheDocument();
  expect(within(window).getByText("Relaunch: launch failed")).toBeInTheDocument();
  expect(within(window).getByRole("button", { name: "Relaunch app" })).toBeEnabled();
  fireEvent.click(within(window).getByRole("button", { name: "Relaunch app" }));
  await waitFor(() => expect(service.ApplyUnifiedUpdate).toHaveBeenCalledTimes(2));
  expect(screen.getByRole("region", { name: "Performance" })).toHaveAttribute("data-active", "true");
});

it.each([
  ["current", "USB permissions are current.", false],
  ["missing", "USB permissions are missing.", true],
  ["outdated", "An official USB permissions update is available.", true],
  ["custom", "Custom USB permissions preserved; no automatic overwrite.", false],
  ["unavailable", "USB permissions update unavailable for this release.", false],
  ["error", "USB permissions could not be inspected.", false],
])("renders honest %s policy status and eligibility", async (PolicyState, message, eligible) => {
  const service = serviceFor(snapshot(), { CheckUnifiedUpdates: vi.fn().mockResolvedValue(unifiedInfo({ PolicyState, AppAvailable: false })), ApplyUnifiedUpdate: vi.fn() });
  render(<App service={service} />);
  await waitFor(() => expect(service.CheckUnifiedUpdates).toHaveBeenCalledTimes(1));
  if (eligible) {
    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(screen.getByText("Update details").closest("details")).not.toHaveAttribute("open");
    expect(screen.getByText("USB permissions (udev)")).toBeInTheDocument();
  } else expect(screen.queryByRole("region", { name: "Updates" })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Apply updates" }) !== null).toBe(eligible);
  expect(service.ApplyUnifiedUpdate).not.toHaveBeenCalled();
});

it("shows pending check and rejection without implying current, with explicit retry", async () => {
  const pending = deferred<ReturnType<typeof unifiedInfo>>();
  const service = serviceFor(snapshot(), { CheckUnifiedUpdates: vi.fn().mockReturnValueOnce(pending.promise).mockResolvedValue(unifiedInfo({ AppAvailable: false, PolicyState: "current" })), ApplyUnifiedUpdate: vi.fn() });
  render(<App service={service} />);
  await waitFor(() => expect(service.CheckUnifiedUpdates).toHaveBeenCalledTimes(1));
  expect(screen.queryByRole("region", { name: "Updates" })).not.toBeInTheDocument();
  expect(service.ApplyUnifiedUpdate).not.toHaveBeenCalled();
  await act(async () => pending.resolve(null as never));
  expect(await screen.findByText("Update request failed: No update result returned.")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Check for updates" }));
  await waitFor(() => expect(screen.queryByRole("region", { name: "Updates" })).not.toBeInTheDocument());
  expect(service.CheckUnifiedUpdates).toHaveBeenCalledTimes(2);
  expect(service.ApplyUnifiedUpdate).not.toHaveBeenCalled();
});

it("retains denial and independent errors until an explicit retry", async () => {
  const service = serviceFor(snapshot(), {
    CheckUnifiedUpdates: vi.fn().mockResolvedValue(unifiedInfo()),
    ApplyUnifiedUpdate: vi.fn().mockResolvedValueOnce(unifiedInfo({ AppError: "download failed", PolicyError: "authorization denied; run --setup-usb-permissions" })).mockResolvedValue(unifiedInfo({ AppInstalled: true, PolicyInstalled: true })),
  });
  render(<App service={service} />);
  fireEvent.click(await screen.findByRole("button", { name: "Apply updates" }));
  const window = screen.getByRole("region", { name: "Updates" });
  expect(await within(window).findByText("AppImage: download failed")).toBeInTheDocument();
  expect(within(window).getByText("USB permissions: authorization denied; run --setup-usb-permissions")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Trusted USB permissions setup guidance" })).toHaveAttribute("href", "https://github.com/blak0p/attack-shark-linux/blob/main/docs/linux-usb-prerequisites.md#one-time-authenticated-usb-permissions-setup");
  expect(service.ApplyUnifiedUpdate).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole("button", { name: "Apply updates" }));
  expect(await screen.findByText("USB policy written and reload completed; reconnect the mouse if needed.")).toBeInTheDocument();
  expect(screen.getByText("AppImage replaced; restart requested, not confirmed.")).toBeInTheDocument();
  expect(service.ApplyUnifiedUpdate).toHaveBeenCalledTimes(2);
});

it.each(["absent", "check-only", "apply-only"])("preserves legacy banner approval, busy and errors with %s unified support", async (support) => {
  const pending = deferred<void>();
  const service = serviceFor(snapshot(), {
    CheckForUpdate: vi.fn().mockResolvedValue({ Version: "1.9.0" }), ApplyVerifiedUpdate: vi.fn().mockReturnValueOnce(pending.promise).mockRejectedValueOnce(new Error("restart denied")),
    ...(support === "check-only" ? { CheckUnifiedUpdates: vi.fn() } : support === "apply-only" ? { ApplyUnifiedUpdate: vi.fn() } : {}),
  });
  render(<App service={service} />);
  expect(await screen.findByText("Version 1.9.0 is ready.")).toBeInTheDocument();
  expect(screen.queryByRole("heading", { name: "Updates" })).not.toBeInTheDocument();
  expect(service.ApplyVerifiedUpdate).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Update and restart" }));
  await waitFor(() => expect(service.ApplyVerifiedUpdate).toHaveBeenCalledExactlyOnceWith());
  expect(screen.getByRole("button", { name: "Update and restart" })).toBeDisabled();
  await act(async () => pending.resolve());
  expect(screen.getByRole("button", { name: "Update and restart" })).toBeEnabled();
  fireEvent.click(screen.getByRole("button", { name: "Update and restart" }));
  expect(await screen.findByText("Update failed: restart denied")).toBeInTheDocument();
  expect(service.ApplyVerifiedUpdate).toHaveBeenCalledTimes(2);
});
