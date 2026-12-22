import { createContext } from "react";
import type { UnifiedUpdateInfo } from "../../desktop-contract";

/** Workspace data the Device section may show beyond the DeviceStatusPanel props. */
export const DeviceSectionContext = createContext<{
  deviceName?: string;
  connected: boolean;
  updates?: { info?: UnifiedUpdateInfo; checking: boolean; applying: boolean; onCheck(): void };
}>({ connected: false });
