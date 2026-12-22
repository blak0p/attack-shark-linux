# Release v1.11.0 — X6 Studio redesign

Publication draft and remaining steps, so anyone with maintainer access can finish it.
Base `v1.10.0` (`8e73a81`), source branch `feat/x6-studio-redesign`. MINOR: new features, nothing removed from profiles, CLI or files.
Spec and evidence: `odd/tasks/x6-studio-redesign.md`.

## Steps

- [x] Redesign, live buttons and profile fix; confirmed by the maintainer on a real X6.
- [x] README, user guide and screenshots.
- [x] Independent verification (found stuck lights, fixed) and native review (approved) of the live-button and profile commit.
- [ ] Issue labelled `status:approved` and `type:feature`; PR to `main` that closes it; CI green; merge.
- [ ] Annotated signed tag `v1.11.0` on the merge commit; `release.yml` builds, signs and publishes.
- [ ] Set the release body to the notes below (with the PR and issue numbers) and check the assets and `latest`.

`design/app-redesign/` is a rejected draft: do not commit it. The official product photo must never be committed; `x6-top.webp` is an original drawing.

## Notes to publish (English)

**v1.11.0 — A new look, with your mouse in it**

The app has been redesigned around your X6. The mouse is on screen in every section, glows in the color of your active DPI stage, and lights up the button you press on the real one.

![Performance: the X6, its DPI stages and the DPI wheel](https://raw.githubusercontent.com/blak0p/attack-shark-linux/v1.11.0/docs/assets/screenshots/ui-performance.png)

### What's new

- **See what you press.** Every button on the mouse lights up on screen, including the side buttons and the wheel click, and the drawn wheel turns with yours. A button running a click macro lights itself, not the click it sends. This is read-only and happens only while the window has focus.
- **A DPI wheel.** Drag it, scroll it, or click the big number and type the exact value.
- **Everything redrawn.** New selectors, switches and an in-app color picker. Lighting shows every effect at a glance, button remapping points at each button on the mouse, and Macros and Games use the full width. The interface now grows with the window.
- **Smoother sliders.** Controls move freely and are sent to the mouse once, half a second after you stop. Before, each step was sent and could interrupt the movement.
- **An open macro can be closed** without picking another one.

### Screenshots

![Lighting](https://raw.githubusercontent.com/blak0p/attack-shark-linux/v1.11.0/docs/assets/screenshots/ui-lighting.png)

![Button remapping](https://raw.githubusercontent.com/blak0p/attack-shark-linux/v1.11.0/docs/assets/screenshots/ui-button-remapping.png)

![Macros](https://raw.githubusercontent.com/blak0p/attack-shark-linux/v1.11.0/docs/assets/screenshots/ui-macros.png)

![Games](https://raw.githubusercontent.com/blak0p/attack-shark-linux/v1.11.0/docs/assets/screenshots/ui-games.png)

### Fixes

- **Deleting a macro no longer locks your mouse.** If a profile used a macro that you later edited or deleted, the whole profile was rejected, the mouse showed as unavailable and nothing could be saved. Profiles now keep their own copy of the macro and keep working. If this happened to you, updating is enough.

### Good to know

- Stage colors are now edited in Lighting, with the effects that show them.
- Buttons assigned to keyboard, media or browser actions, and macros made only of keys, do not light up on screen.

**PR:** #PR (closes #304).

**Full changelog:** https://github.com/blak0p/attack-shark-linux/compare/v1.10.0...v1.11.0

## Notas en español (para revisar, no se publican)

**v1.11.0 — Un aspecto nuevo, con tu mouse dentro**

La app se ha rediseñado alrededor de tu X6. El mouse está en pantalla en todas las secciones, brilla con el color de la etapa DPI activa y enciende el botón que pulsas en el de verdad.

### Novedades

- **Ves lo que pulsas.** Todos los botones se iluminan en pantalla, también los laterales y la pulsación de la rueda, y la rueda dibujada gira con la tuya. Un botón con una macro de clics se ilumina él, no el clic que envía. Solo lee, y solo mientras la ventana está en uso.
- **Una rueda de DPI.** Arrástrala, gírala con el scroll, o pulsa el número grande y escribe el valor exacto.
- **Todo redibujado.** Selectores e interruptores nuevos y un selector de color propio. Iluminación muestra todos los efectos de un vistazo, la reasignación señala cada botón en el mouse, y Macros y Juegos usan todo el ancho. La interfaz crece con la ventana.
- **Deslizables más suaves.** Se mueven libres y se envían al mouse una sola vez, medio segundo después de parar. Antes se enviaba cada paso y podía cortar el movimiento.
- **Una macro abierta se puede cerrar** sin elegir otra.

### Arreglos

- **Borrar una macro ya no bloquea el mouse.** Si un perfil usaba una macro que luego editabas o borrabas, se rechazaba el perfil entero, el mouse salía como no disponible y no se guardaba nada. Ahora cada perfil guarda su propia copia y sigue funcionando. Si te pasó, basta con actualizar.

### Conviene saber

- El color de las etapas se edita ahora en Iluminación, con los efectos que lo muestran.
- Los botones asignados a teclas, multimedia o navegador, y las macros hechas solo de teclas, no se iluminan en pantalla.
