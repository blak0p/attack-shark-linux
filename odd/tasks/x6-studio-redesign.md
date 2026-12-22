# X6 Studio redesign of the desktop app
Implements the approved mockup `design/x6-studio/03-mix.html` in the React frontend. Branch `feat/x6-studio-redesign`, based on `origin/main` at `8e73a81`.
Delivery: local work-unit commits only; push, PR and merge are the user's decisions. Strategy `ask-on-risk` (forecast is far above 400 lines, so ask once before publishing).

## Specs

- S1 — The whole app looks like the mockup. User: "es que lo que quiero es cambiar todo osea colores todo todo saes", "hay que hacer algo bonito de verdad", and the approved option "Implementar el Mix en la app". Visual reference: `design/x6-studio/03-mix.html` (values, gradients, `PLACE` table, wheel drawing). At 1024x768 (the default window) each section must be recognisably the mockup.
- S2 — The mouse is the protagonist: realistic drawing `frontend/src/assets/x6-top.webp` (638x1220 coordinate space, transparent), it moves and rotates per section, and its glow takes the live color (active DPI stage, or the lighting effect in Lighting).
- S3 — Pressing a button on the physical mouse shows on the mouse drawn in the app. User: "ttambien importante creo que puede estar muy chulo es uqe cuando apretes en el raton salga en la app" and "en el mockup no hace falta lo de el raton pero en la app en si si porfa el mockup es dificil y no tiene veneficio hacer que se marque".
- S4 — Selectors look great too. User: "que los selecotes tambien esten chulos porfa". Applies to every select, menu, switch, segmented control, slider and color control, including dialogs.
- S5 — The app UI is in English. User: "si se puede hacer que lo que sera la app este en ingles eso obvio porfabor". English is the source copy; the existing Spanish translation and language selector stay (approved option: "Interfaz en inglés por defecto, conservando el español"). Every new string goes in both `en.json` and `es.json`.
- S6 — No behavior is lost: every control, error, retry, offline, busy, update, multiple-device, profile and confirmation flow that exists today still works, with its accessible names and roles. Verify with the existing unit and e2e suites.
- S7 — The window stays resizable. From 960x700 up, the stage layout of the mockup, centered. Below that, the scene is hidden and content stacks and scrolls without horizontal overflow down to 400px. `prefers-reduced-motion` disables motion.
- S8 — Sliders and wheels do not save on every movement. User: "la app tiene muchos desilizables hay que hacer que no se guarde al instante ese es un problema sobretodo en ruedas y tal al guardarse al instante no va de el todo bien". The control moves freely; one value is sent when the user releases or stops.
- S9 — The color picker is the mockup's, inside the app, not the system dialog. User: "en eso lo que podemos hacer es lo de el mocuup que era un selector dentro de la app".
- S10 — An open macro can be closed. User: "cuando me meto en una macro no me deja salirme de ella osea se me qeuda por ejmplo en la que tengo qeu es click izquierdo no puedo salir de ella".
- S11 — Games breathes. User: "en la pestaña de juegos hay demasiado texto muy junto". Everything else is approved: "y lo demas mola".
- S12 — In Performance the stage labels and the wheel scale have clear space between them. User: "eso esta muy muy junto".
- S13 — The stage color is edited in one place only, Lighting. User: "tambien puedo hacer lo de la luz en dos sitios lo ponemos en uno vale".
- S14 — The color strip appears only where it picks a stage (Performance, Lighting). User: "tambien eso sale en todo y molesta porqeu esta en todos lados".
- S15 — Macros and Games use the available space. User: "se podria aprovechar mas el espacio", "lo mismo".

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
- T2 [S1 S2 S4 S5 S6 S7] route: worker, parallel; status: done. Performance (big editable number, DPI wheel, strip, polling, sleep), Lighting (effect list, color, speed) and Controls.
- T3 [S1 S3 S4 S5 S6 S7] route: worker, parallel; status: done. Button remapping with leader lines, plus pressed-button highlight on the scene; Macros.
- T4 [S1 S4 S5 S6 S7] route: worker, parallel; status: done. Games (and add-game dialog) and Device (battery gauge, facts, updates, language, inventory, reset).
- T5 [S1-S7] route: inline; status: done. Integration: full suites, build, screenshots of the seven sections at 1024x768, a large and a narrow window, in English and Spanish; docs and README screenshots if they show the old UI.
- T6 [S7-S11] route: inline; status: done (unit 762, e2e 42, build; real window checked at 1906x1066). User feedback on the real app: deferred slider commits, in-app color picker, close macro, Games spacing, larger stage in big windows, smooth mouse edges, retry button wrap.
- T7 [S12-S15] route: inline; status: done (unit 762, e2e 42, make check). Second round of feedback on the real app.

Checks: `cd frontend && npm test`; `npm run e2e`; `npm run build`; then `make check`. Baseline on `8e73a81`: 690 unit tests and 42 e2e pass.

## Log

L1 — Original request: "oye uqieor hacer un rediseño visual de la app ok?"
L2 — User: "es que lo que quiero es cambiar todo osea colores todo todo saes"; "y te paso las fotos de el raton oficial [Image #1] [Image #2] y hay que hacer algo bonito de verdad".
L3 — User on artboards 01 and 02: "me gustan los dos porque me encantan la verdad hazme una mezcla y que los selecotes tambien esten chulos porfa y tambien si se puede hacer que lo que sera la app este en ingles eso obvio porfabor y ttambien importante creo que puede estar muy chulo es uqe cuando apretes en el raton salga en la app"; then "en el mockup no hace falta lo de el raton pero en la app en si si porfa el mockup es dificil y no tiene veneficio hacer que se marque".
L4 — "vamos a seguir"; the user chose "Implementar el Mix en la app" (new branch, full redesign in parts, English by default keeping Spanish, mouse marking in the real app).
L5 — Open point for publishing: the mouse photo is Attack Shark's official product image; its licence for redistribution in this repository is unverified.
L6 — User on the photo licence: "mira lo de el raton supongo qeu si pero ni idea". Checked https://attackshark.com/pages/terms-conditions: section 2 forbids reproducing or copying any part of the Service "without express written permission by us"; no licence for product images was found. README also says "Never commit [...] any proprietary material". Gate before any push: replace `x6-top.webp` with an image we may distribute (or get written permission), and drop the official photo from the unpushed commits, including the copies embedded in `design/x6-studio/*.html`.
L7 — User: "las tienes en descargas son mias son las whatshap images". The top view is about 300 px wide, has third-party grip artwork and a white-on-white background, so it is the geometry reference, not the asset. `x6-top.webp` is now an original drawing (source `design/x6-studio/x6-top.svg`, rendered at 1276x2440) with the same 638x1220 coordinate space, also embedded in the mockups. Still pending before any push: rewrite the unpushed commits `e8edf03` and `d6c6931` so the official photo is not in history.
L8 — User approved the drawn mouse: "me mola esta muy bien y si refleja sobra" (read as: it does show shadow).
L9 — Real app check on Hyprland (tiled 1906x1066). "Dispositivo no disponible" and failed saves came from `invalid_profile`: the active profile referenced macro `96d98d11…` ("valeria"), deleted from the library on 2026-11-19; `validateProfile` rejects the whole profile when a saved macro no longer matches the library (`macroDraftCurrent`). Pre-existing backend defect, no Go code changed on this branch. User chose "Quitar la macro y volver a DPI+": backup in `~/.config/attack-shark-linux/backup-2026-12-22-macro`, macro removed from that profile only. Pending, outside this feature: deleting a macro used by a profile must not lock the device.
L10 — Real-window findings still open: stage stays 1024px wide in a large window (small), jagged mouse edges in WebKitGTK, "Reintentar" wraps inside its button.
L11 — User feedback after trying the real app: S8-S11 quotes.
L12 — T6: `useSettledValue` commits 500 ms after the last movement and never while a pointer is held; `ColorWell` replaces the native color input; `followWindowSize` sets the Wails webview zoom (1 to 1.75) from the window size. Not checked by hand: dragging on the real mouse.
L13 — Second feedback round: S12-S15 quotes.
L14 — User: "se ven los bordes y cuando lo marco aun mas no me gusta eso pasa en todos los lados" (selectors). Selects are now only an underline that carries hover, focus and open. Same screenshot showed leaders detached from the selects: the zoom rounded up and triggered the compact stage; it now rounds down and compact bindings scale with their leaders.
L15 — User: "esto muy transparente" (macro dialog had lost its background), "eso quitalo" (Device details), "quita resumen de asignaciones y lo de lateral delanterlo y eso ya se ve con las flechas", "las flechas no estan bien unidas y los dos botones laterales el resaltado ese qeuda feo". Done: opaque dialog, assignment summary removed, detailed remap status only announced to screen readers, place names only in the compact layout, leaders flush with underlines, side keys lit in their real shape.
L16 — User: "funciona bien el click derecho y izquierdo nada mas bueno cuando le doyu a la macro como lo tengo en click izqeuirdo le da infinito no va ningun boton mas y la rueda se podria mover? solo eso y sacamos release"; "lateral delantero hace click izeuirdo trasero tambien"; "y bueno lo de la macrosi solucionalo antes de la release"; "y tambien abra que cambiar las fotos", "eso para despues". Passive capture of interface 1 (hidraw2): 7-byte reports, forward 0x10, backward 0x08, macro clicks last ~9 ms against 70-180 ms by hand; WebKitGTK turns side buttons into left clicks. The scene now reads that interface while the window has focus (`WatchPointer`, 5 s lease). Profiles keep their own macro copy, so editing or deleting a library macro no longer invalidates them.
L17 — Independent verification of `935524a`: status, commands, lease and macro validation met; the highlight could stay lit when the source switched or failed, and the drawn wheel stopped after a failure. Fixed with regression tests, plus a steady light for running macros and a warning when the buttons cannot be read. Native review approved with advisories, handled in the same commit. User: single PR, v1.11.0, notes approved, "en la releaese incluye fotos".
