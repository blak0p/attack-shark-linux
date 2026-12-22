# X6 Studio redesign of the desktop app
Implements the approved mockup `design/x6-studio/03-mix.html` in the React frontend. Branch `feat/x6-studio-redesign`, based on `origin/main` at `8e73a81`.
Delivery: local work-unit commits only; push, PR and merge are the user's decisions. Strategy `ask-on-risk` (forecast is far above 400 lines, so ask once before publishing).

## Specs

- S1 — The whole app looks like the mockup. User: "es que lo que quiero es cambiar todo osea colores todo todo saes", "hay que hacer algo bonito de verdad", and the approved option "Implementar el Mix en la app". Visual reference: `design/x6-studio/03-mix.html` (values, gradients, `PLACE` table, wheel drawing). At 1024x768 (the default window) each section must be recognisably the mockup.
- S2 — The mouse is the protagonist: real photo `frontend/src/assets/x6-top.webp` (638x1220, transparent), it moves and rotates per section, and its glow takes the live color (active DPI stage, or the lighting effect in Lighting).
- S3 — Pressing a button on the physical mouse shows on the mouse drawn in the app. User: "ttambien importante creo que puede estar muy chulo es uqe cuando apretes en el raton salga en la app" and "en el mockup no hace falta lo de el raton pero en la app en si si porfa el mockup es dificil y no tiene veneficio hacer que se marque".
- S4 — Selectors look great too. User: "que los selecotes tambien esten chulos porfa". Applies to every select, menu, switch, segmented control, slider and color control, including dialogs.
- S5 — The app UI is in English. User: "si se puede hacer que lo que sera la app este en ingles eso obvio porfabor". English is the source copy; the existing Spanish translation and language selector stay (approved option: "Interfaz en inglés por defecto, conservando el español"). Every new string goes in both `en.json` and `es.json`.
- S6 — No behavior is lost: every control, error, retry, offline, busy, update, multiple-device, profile and confirmation flow that exists today still works, with its accessible names and roles. Verify with the existing unit and e2e suites.
- S7 — The window stays resizable. From 960x700 up, the stage layout of the mockup, centered. Below that, the scene is hidden and content stacks and scrolls without horizontal overflow down to 400px. `prefers-reduced-motion` disables motion.

## Architecture

- Design tokens live in `styles/tokens.css`; the shared control family (select, switch, segmented, range, button, field, color well, row, dialog) in `styles/controls.css`; shell and view placement in `styles/layout.css`. Keep the existing class names as hooks. No new dependency.
- `components/workspace/MouseScene.tsx` draws the decorative scene (room, mouse, glow, light line, pressed-button highlight) once, behind the views, `aria-hidden`, `pointer-events: none`. Its position per section comes from CSS keyed by `data-view`.
- `components/panels/StageStrip.tsx` is the interactive stage group (same buttons, names and `aria-pressed` as today), used by Performance and by Lighting for the DPI effects; it sits on the light line.
- Stage area: a 1024px wide column centered in the window; coordinates in the mockup are relative to it.
- Popups stay portaled `GnomeSelect` menus with their current roles and keyboard behavior; only the look changes.
- The native `input[type=range]` stays as the accessible control of the DPI wheel; the canvas is its drawing plus pointer and wheel input.
- S3 mapping: DOM `pointerdown`/`pointerup` buttons map to every physical button whose applied action is left, right, middle, forward or backward (defaults included). A device-observed stage change flashes the button bound to DPI+ or DPI−. Input remapped to keys, media or macros cannot be seen by the window and is not shown. Passive only: never write to the mouse.

## Tasks

- T1 [S1 S2 S4 S5 S6 S7] route: worker (context backstop); status: done (unit 691, e2e 42, build ok; screenshots compared with the mockup). Foundation: tokens, shell, top bar, centered navigation, mouse scene, stage layout, control family, profile controls and overlays, operation feedback, update window. Extract the inline Lighting section of `App.tsx` into `LightingPanel` with no behavior change, and create one CSS file per section under `styles/sections/`.
- T2 [S1 S2 S4 S5 S6 S7] route: worker, parallel; status: pending. Performance (big editable number, DPI wheel, strip, polling, sleep), Lighting (effect list, color, speed) and Controls.
- T3 [S1 S3 S4 S5 S6 S7] route: worker, parallel; status: pending. Button remapping with leader lines, plus pressed-button highlight on the scene; Macros.
- T4 [S1 S4 S5 S6 S7] route: worker, parallel; status: pending. Games (and add-game dialog) and Device (battery gauge, facts, updates, language, inventory, reset).
- T5 [S1-S7] route: inline; status: pending. Integration: full suites, build, screenshots of the seven sections at 1024x768, a large and a narrow window, in English and Spanish; docs and README screenshots if they show the old UI.

Checks: `cd frontend && npm test`; `npm run e2e`; `npm run build`; then `make check`. Baseline on `8e73a81`: 690 unit tests and 42 e2e pass.

## Log

L1 — Original request: "oye uqieor hacer un rediseño visual de la app ok?"
L2 — User: "es que lo que quiero es cambiar todo osea colores todo todo saes"; "y te paso las fotos de el raton oficial [Image #1] [Image #2] y hay que hacer algo bonito de verdad".
L3 — User on artboards 01 and 02: "me gustan los dos porque me encantan la verdad hazme una mezcla y que los selecotes tambien esten chulos porfa y tambien si se puede hacer que lo que sera la app este en ingles eso obvio porfabor y ttambien importante creo que puede estar muy chulo es uqe cuando apretes en el raton salga en la app"; then "en el mockup no hace falta lo de el raton pero en la app en si si porfa el mockup es dificil y no tiene veneficio hacer que se marque".
L4 — "vamos a seguir"; the user chose "Implementar el Mix en la app" (new branch, full redesign in parts, English by default keeping Spanish, mouse marking in the real app).
L5 — Open point for publishing: the mouse photo is Attack Shark's official product image; its licence for redistribution in this repository is unverified.
