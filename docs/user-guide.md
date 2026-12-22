# Attack Shark X6 Linux Configurator — User Guide

This guide provides a comprehensive walkthrough of the **Attack Shark Linux** desktop configurator for the Attack Shark X6 wireless gaming mouse (`VID:PID 1d57:fa60`). The application is built with Go + [Wails v3](https://wails.io) and React + Vite, communicating directly with the hardware through Linux `/dev/hidraw` devices without background root daemons, kernel driver modifications, or proprietary Windows services.

---

## Table of Contents

- [Overview & Workspace Layout](#overview--workspace-layout)
- [Performance View](#performance-view)
- [Lighting View](#lighting-view)
- [Controls View](#controls-view)
- [Button Remapping View](#button-remapping-view)
- [Macros and Games Views](#macros-and-games-views)
- [Device & Maintenance View](#device--maintenance-view)
- [Emergency Recovery](#emergency-recovery)

---

## Overview & Workspace Layout

The window is a dark room with your mouse in it. The mouse moves from section to section, glows in the color of the active DPI stage (or of the selected effect in **Lighting**), and the whole interface grows with the window.

### Global Workspace Elements

- **Navigation (top)**: Performance, Lighting, Controls, Button remapping, Macros, Games and Device.
- **Header**: battery level, the device selector when several receivers are eligible, the **Profile** selector with its **⋯** button (**Manage profiles**), and the language selector. When the mouse is not reachable, `Device unavailable` replaces the battery.
- **Live buttons**: pressing a button on the mouse lights it on screen, and turning the wheel turns the drawn wheel. The app reads this passively from the mouse, only while its window has focus, and writes nothing. A button running a click macro lights itself instead of the click it sends. Buttons assigned to keyboard, media or browser actions, and macros made only of keys, do not light. The DPI buttons light when the active stage changes.
- **Operation Feedback (Bottom Right)**: One shared spinner shows `Working…` during device changes, library operations, reset, and updates. Confirmations disappear after three seconds: `Applied` for acknowledged settings, `Saved` for local library saves or persistence retries, and `Sent` for macro transport. Startup snapshots do not trigger success notices. Errors appear for eight seconds with a `Retry` action when available; a local-save retry does not resend settings to the mouse. Macro transport is not proof of physical playback or device persistence.
- **Auto-Sync vs. Draft Confirmation**:
  - Changes in **Performance**, **Lighting**, and **Controls** are applied automatically. Sliders, the DPI wheel and the color picker move freely and are sent once, half a second after you stop; nothing is sent while you hold them.
  - **Button Remapping** uses an explicit draft workflow requiring confirmation before sending new bindings to the hardware, preventing accidental lockouts.

### Local profiles

Profiles are local files belonging to the selected mouse, not onboard mouse profiles. The first automatic profile uses previously saved local settings. A notice in the shared bottom-right notification stack explains when it was created and that creating it made no mouse changes. It disappears after eight seconds without changing stored notice data; explicit dismissal still acknowledges it. Profile successes disappear after three seconds and profile errors after eight seconds. Inline form validation remains visible. Invalid local data is reported rather than silently treated as a successful migration.

Use **Manage profiles** to open the management panel centered horizontally and vertically below the top bar. Each profile has compact rename, duplicate, and delete actions; the **Active** badge identifies the current profile. Use the close button to return to settings. Actions open a separate confirmation form:

- **Create** clones the active saved configuration and activates the identical local copy without sending settings to the mouse.
- **Duplicate** creates an inactive copy; **Rename** changes its local name.
- **Delete** cannot remove the active or last profile. Switch to another profile first.
- Selecting another profile sends its configuration to the selected mouse and refreshes the displayed settings. Only a fully acknowledged switch reports **Profile applied**. A failed or partial switch displays an error and reloads actual settings; do not assume the entire profile reached the mouse.

Acknowledged setting edits update the active local profile without a manual Save button. Profiles include lighting and button/macro assignments; the macro library itself remains shared across mice. Selecting a different mouse loads its independent profile list and active profile. Controls are unavailable while an operation is pending or no mouse is selected.

### Local macro feedback

Saving, importing, and deleting macros change only the local library. The shared spinner shows work in progress; confirmations disappear after three seconds. Errors appear for eight seconds, including device errors that do not prevent a successful local save.

---

## Performance View

The **Performance** view manages sensor resolution, USB reporting frequency, and energy-saving sleep timers.

![Performance View](assets/screenshots/ui-performance.png)

### 1. Active DPI Stage & Stage Tuning

- **Active DPI Stage Selector**: Displays the active DPI stage (Stages 1 through 6) with individual DPI values and color indicators. Clicking a stage on the light strip activates it on the mouse. Pressing the physical DPI buttons on the mouse also updates the active stage in real time.
- **DPI Wheel**: Drag it, scroll over it, or use **−** and **+** to change the selected stage from **50** to **26,000 DPI** in **50-DPI steps**.
- **Exact Value**: Click the large number and type a value. It snaps to the nearest multiple of 50 and stays within range; the app tells you when it had to adjust it.
- **Stage Color**: Edited in [Lighting](#lighting-view), with the effects that show it.
- **Factory DPI Stages**:
  - Stage 1: 800 DPI
  - Stage 2: 1,200 DPI
  - Stage 3: 1,600 DPI
  - Stage 4: 3,200 DPI
  - Stage 5: 5,600 DPI
  - Stage 6: 26,000 DPI

### 2. Polling Rate

Controls how frequently the mouse reports position updates to the host computer:

- **Selectable Rates**: `125 Hz` (8 ms), `250 Hz` (4 ms), `500 Hz` (2 ms), and `1,000 Hz` (1 ms).
- **Default**: `1,000 Hz` for maximum responsiveness and tracking accuracy in competitive gaming.
- **Battery Impact**: Lower rates (e.g., 250 Hz or 500 Hz) reduce CPU wakeups and conserve wireless battery life during productivity or travel use.
- **Feedback**: Uses the shared `Working…` / `Applied` feedback. The selected rate stays visible in its control; local-save failures remain visible separately.

### 3. Normal Sleep

Configures how long the mouse remains active during idle periods before entering low-power sleep mode:

- **Adjustment Range**: **0.5 minutes (30 seconds)** to **60 minutes**, adjusted via slider in 0.5-minute increments.
- **Wake Behavior**: The mouse wakes immediately upon motion or click input.
- **Default**: `0.5 minutes` (30 seconds) for optimal wireless power efficiency.

---

## Lighting View

The **Lighting** view configures the RGB LED lighting strip and illuminated logo on the Attack Shark X6.

![Lighting View](assets/screenshots/ui-lighting.png)

### 1. Effect Selection

- **Hardware Effect Modes**: Choose from firmware-supported lighting patterns such as `Fixed` (steady color), breathing, dynamic wave/streaming, and off. Effect names and capabilities are queried directly from the device firmware.

### 2. Speed Variants & Color Templates

- **Animation Speed**: Effects with several speeds offer them as steps, for example **Slow**, **Medium** and **Fast**.
- **Stage Color**: With **Static DPI** or **Breathing DPI**, pick a stage on the light strip and set its color. Other effects use their own colors.
- **Color**: `Fixed` and `Breathing` show only the **Custom color** picker, which starts at the effect's default color (green). Effects without a color choice show no color controls.
- **Custom Color**: the picker accepts any color. The app writes it to the device as RGB and saves it in the active profile.
- **Feedback**: Uses the same progress indicator and brief `Applied` confirmation as other settings.

---

## Controls View

The **Controls** view provides fine-grained control over sensor tracking characteristics and switch debounce timings.

![Controls View](assets/screenshots/ui-controls.png)

### 1. Mouse Features (Sensor Enhancements)

- **Angle Snap** (Switch):
  - *Align sensor movement to straight lines.*
  - When enabled, the sensor firmware suppresses slight angular deviations, snapping horizontal and vertical sweeps to straight axes.
  - Useful for CAD drafting, drawing, or horizontal tracking drills; recommended **OFF** for standard FPS gameplay.
- **Ripple Control** (Switch):
  - *Smooth sensor jitter at high DPI values.*
  - Applies a smoothing filter to eliminate high-frequency sensor noise and erratic cursor jitter at very high resolutions (typically above 5,000 DPI).
  - Keeps cursor tracking clean without introducing perceptible input lag at normal DPI ranges.
- **Lift-Off Distance (LOD)** (1 mm or 2 mm):
  - *Sensor tracking cutoff height.*
  - **1 mm** (Default): Low cutoff height. Stops tracking almost immediately when the mouse is slightly raised, eliminating cursor drift during aggressive pick-up-and-swipe mouse resets.
  - **2 mm**: Higher tracking cutoff. Suitable for uneven or textured mouse pads that require a wider optical focal range.

### 2. Key Response Time (Debounce)

- **Adjustable Debounce Slider**: Configures the microswitch debouncing window from **2 ms** to **25 ms** in 1 ms steps.
- **Default**: `8 ms`.
- **Tradeoffs**:
  - *Lower values (2–4 ms)*: Minimize click registration latency for maximum reaction speed in competitive gaming.
  - *Higher values (8–16 ms)*: Provide greater electrical switch debounce margin, preventing accidental double-clicking on aging switches.
- **Value & Retry**: The chosen milliseconds stay visible beside the slider. Progress and confirmation use the shared feedback region; local-save failures retain their retry action.

---

## Button Remapping View

The **Button remapping** view configures the physical buttons of the mouse. To prevent accidental loss of mouse control, button remapping uses a **draft and confirmation workflow**.

![Button Remapping View](assets/screenshots/ui-button-remapping.png)

### 1. Remappable Physical Buttons

All 7 physical mouse controls can be assigned custom actions:

1. **Button 1**: Left Click (*Multimedia and Mouse Controls actions are unavailable; Basic and Browser actions are available*)
2. **Button 2**: Right Click
3. **Button 3**: Middle Click (Scroll wheel click)
4. **Button 4**: Forward (Front thumb button)
5. **Button 5**: Backward (Rear thumb button)
6. **Button 6**: DPI+ (Top button behind the scroll wheel)
7. **Button 7**: DPI− (Lower top button behind DPI+)

### 2. Available Action Library

Each button can be assigned to actions grouped into four distinct categories:

| Category | Actions |
|---|---|
| **Basic** | Left, Right, Middle, Forward, Backward, Double Click, Fire, Off |
| **Multimedia** | Media Player, Play/Pause, Stop, Previous Track, Next Track, Volume Up, Volume Down, Mute |
| **Mouse Controls** | Scroll Up, Scroll Down, DPI Cycle, DPI+, DPI− |
| **Browser** | Calculator, Email, Forward, Backward, Stop, My Computer, Refresh, Home, Search |

Browser Favorites is unavailable because its captured ID is uncertain. The Browser Forward and Backward actions are distinct from the Basic thumb-button Forward and Backward actions.

### Macro playback modes

Choose **Macro** in a button's action menu, select a compatible saved mouse-click macro, then choose its playback mode:

| Mode | Intended behavior |
|---|---|
| **Repeat a set number of times** (default) | Run the sequence 1–255 times. |
| **Repeat until pressed again** | Start on press; press again to stop. |
| **Repeat while button is held** | Repeat while the assigned button is held; release to stop. |

The two continuous modes hide the fixed repeat count and stage a repeat value of 1. Mode belongs to the button assignment, not the saved macro library; reopening the dialog restores the staged mode. **Confirm** only stages locally; **Apply remap** sends the assignment.

A profile keeps its own copy of each assigned macro. Editing or deleting it in the library does not change the button until you assign a macro again.

Physical playback remains unverified, including continuous stop-on-second-press and release-to-stop behavior. Transport confirmation is not proof of playback or device persistence. Keyboard events, delays, and expanded click counts are not added by these modes.

### 3. Draft Confirmation Workflow

Unlike performance sliders that auto-apply after a delay, button remapping uses an explicit confirmation model:

1. **Drafting**: Select new actions with the menu of each button; a line joins it to its place on the mouse. Buttons that differ from the mouse are marked **Changed**.
2. **Reviewing**: A draft status indicator (`Remap draft pending confirmation`) signals that changes have not yet been sent to the mouse.
3. **Applying**: Click **Apply remap** (or press `Enter`) to compile and write the 59-byte report over hidraw. The applied assignment advances only after the device acknowledges it. A brief `Applied` confirms it.
4. **Discarding**: Click **Discard remap** (or press `Escape`) to cancel unapplied changes and restore the currently active configuration.

---

## Macros and Games Views

![Macros View](assets/screenshots/ui-macros.png)

**Macros** holds the local library: create, record, import, export and delete macros. **Close** leaves the open macro; it reads **Close without saving** when there are unsaved changes.

![Games View](assets/screenshots/ui-games.png)

**Games** switches the profile when a game starts, keeps the app in the tray, and gives you a launch command for Steam and other launchers.

---

## Device & Maintenance View

The **Device** view provides hardware diagnostics, multi-device management, and reset operations.

![Device View](assets/screenshots/ui-device.png)

### 1. Status Information

- **Application version**: Installed version of the configurator (e.g., `1.2.1`).
- **Interface**: Active physical interface through which the mouse is communicating (`dongle` for 2.4 GHz wireless receiver or `wired` for USB connection).
- **Battery charge**: Real-time remaining battery capacity percentage (`100%`).
- **Serial identifier**: Hardware serial identifier reported by the dongle or `unavailable` for serialless dongles.

### 2. Device Inventory

Displays all detected Attack Shark devices connected to the host system. When multiple receivers or mice are attached, the configurator lists each device path, interface type, and eligibility status, allowing seamless profile switching.

### 3. In-App Factory Reset

If custom settings cause unintended behavior, you can restore factory defaults directly from the UI:

1. Click **Reset to factory** in the Reset card.
2. An inline confirmation dialog appears:
   > *This resets DPI, lighting/sleep/key response time, polling, and button remapping on the selected device.*
3. Click **Confirm factory reset** to write the captured defaults across four supported lanes, or **Cancel factory reset** to abort without sending a reset.

Reset selects **DPI stage 2**, **Static DPI lighting**, **0.5-minute normal sleep**, **4-ms key response time**, **1000-Hz polling**, and the default button layout. DPI values and stage colors retain the documented six-stage baseline. Ordinary application defaults remain stage 4 and 8 ms; reset uses a separate capture-backed baseline.

Only after all four lanes acknowledge does the active profile take the reset values (its whole configuration, including lighting, remapping, and macro assignments) and are the displayed DPI, polling, lighting, sleep, debounce, and remapping snapshots refreshed. Your other profiles, the macro library, game rules, tray, and autostart settings are kept. A failure does not report success or replace the displayed settings with defaults; hardware may be partially changed. This is not a verified complete device-memory/EEPROM erase or onboard macro deletion.

---

### 4. Updates

Startup silently checks AppImage and USB permissions together. An upper-right
**Updates** notice appears only when an update is available or a request fails;
there is no loading or up-to-date panel. It labels AppImage, USB permissions (udev),
or both. Choose **Apply updates** explicitly; expand **Update details** for the
explanation. USB eligibility comes from backend-verified policy contents, not a
release version or a changed manifest alone. No Device navigation is needed.
Failures stay visible, with **Check for updates** for explicit reinspection and
**Relaunch app** when applicable. The notice scrolls on smaller screens.
Checking never applies anything; silence is not proof of current USB permissions.

**Apply updates** approves the unfinished eligible operations together. Missing or
recognized official outdated USB rules use one system authorization dialog; custom
rules are preserved and current rules are not overwritten. The app never collects
a password. AppImage replacement remains user-local. Older backends retain the
legacy **Update and restart** banner.

A confirmed USB-only success shows **USB permissions updated.** for three seconds,
then hides the finished notice. Errors and still-needed AppImage installation or
restart/relaunch actions remain visible.

Outcomes are independent: a written policy can still have a reload/activation
error, and a replaced AppImage does not prove it relaunched. Inspect each displayed
error before retrying. Explicit retries do not repeat completed writes; **Relaunch
app** requests restart while keeping any policy error visible. Reconnect the mouse
if needed. Missing helper or authorization-agent errors require the separate
[trusted setup procedure](linux-usb-prerequisites.md#one-time-authenticated-usb-permissions-setup),
not running the app as root. The UI does not run that procedure.

**Safe user-led validation before installation:** use the upper-right Updates window, record the
affected targets (if a notice appears), expand Update details, and check that reviewing/checking causes no system
authorization or apply. Do not click Apply updates or run setup until you choose to
authorize host changes. After a separately authorized update, record individual
outcomes and reconnect/test the mouse; do not treat a reload error as success.

---

## Emergency Recovery

If an applied button remapping disables left-click or renders the mouse unnavigable in graphical environments, you do not need the GUI to recover. Attack Shark Linux includes a headless, command-line recovery tool.

### Running the Headless Reset

Execute the reset command from your terminal:

```sh
attack-shark-linux reset
```

If using the user-local AppImage:

```sh
cd ~/.local/share/attack-shark-x6
./attack-shark-linux-x86_64.AppImage reset
```

### What Emergency Reset Does

1. **No Window**: Executes completely headlessly without loading the Wails application or React frontend.
2. **Hardware Target Discovery**: Discovers and validates the connected Attack Shark X6 hidraw node using `/dev/hidraw*`.
3. **Synchronous Factory Write**: Directly writes the documented factory configuration:
   - DPI: Default 6-stage curve (800, 1200, 1600, 3200, 5600, 26000), active stage 2
   - Lighting: Captured Static DPI reset template (distinct from the ordinary Static DPI template)
   - Polling rate: 1,000 Hz
   - Normal sleep: 0.5 minutes (30 seconds)
   - Sensor features: Angle snap OFF, Ripple control OFF, LOD 1 mm
   - Key response time: 4 ms
   - Button mapping: Default 7-button layout (Button 1: Left, Button 2: Right, etc.)
   The lane order is DPI (`0x04`), lighting/sleep/debounce (`0x05`), polling (`0x06`), then remapping (`0x08`); each requires an ACK and a failure stops later lanes. Complete memory erasure and onboard macro deletion are unverified.
4. **Active Profile Update**: Only after all four ACKs, saves the reset values as the mouse's stored configuration and as its active profile, so the old settings are not re-applied when the GUI starts again. Other profiles, the macro library, game rules, tray, and autostart settings in `~/.config/attack-shark-linux/` are kept. If saving fails, the reset reports a persistence failure and can be retried.
5. **Unprivileged Operation**: Uses your existing local-seat udev permissions (`TAG+="uaccess"`); **do not run as root**.
