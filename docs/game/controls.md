# 05 — Controls

> **Status:** living
> **Owner:** game-design
> **Last reviewed:** 2026-12-05
> **Source of truth:** `apps/web/src/game/systems/useKeyboard.ts`
> **Related spec:** `docs/specs/TASK-001-completion.md`, `docs/specs/TASK-003-character-selection.md`, `docs/specs/TASK-003-visual-upgrade.md`, `docs/specs/TASK-004-documentation-system.md`
> **Related code:** `apps/web/src/game/systems/CameraRig.tsx`, `apps/web/src/ui/components/PanelShell.tsx`, `apps/web/src/ui/panels/AvatarPanel.tsx`, `apps/web/src/ui/panels/SettingsPanel.tsx`

> **Player question:** How do I move, zoom, chat, and close panels?

> **In this build:** Movement and zoom are keyboard and mouse driven. Chat is Enter-to-send. Panels
> close with the close button, Escape, or a backdrop click. Movement is disabled while a panel is
> open. The Avatar panel selects Remy/Kate and color swatches; the Settings panel selects a graphics
> tier and an adapter preference. Mobile touch movement is not implemented yet.

## Controls at a glance

| Action                  | Input                                                      | What happens                                                                            |
| ----------------------- | ---------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Move (click mode)       | Click on the ground                                        | The avatar computes a path around obstacles and walks toward the target at 3.4 units/s. |
| Run (click mode)        | Double-click on the ground                                 | The avatar runs toward the target at 5.8 units/s along a computed path.                 |
| Cancel click target     | Any WASD or arrow key press while in click mode            | Clears the click target; the avatar stops.                                              |
| Move (keyboard mode)    | `W` `A` `S` `D` or the arrow keys                          | The avatar moves in the isometric plane at 3.4 units per second.                        |
| Zoom in / out           | Mouse wheel over the scene                                 | Changes the zoom multiplier by ±0.07 per wheel step.                                    |
| Zoom in / out           | On-screen zoom buttons                                     | Changes the zoom multiplier by ±0.12 per press.                                         |
| Reset camera            | On-screen reset button or the settings panel               | Restores the default zoom and snaps the camera to the player.                           |
| Send chat               | Type in the chat composer, then `Enter` or the send button | Submits the trimmed message.                                                            |
| Toggle chat             | Top-bar messages button                                    | Shows or hides the chat dock.                                                           |
| Open a panel            | Top-bar profile/utilities, left navigation, or bottom dock | Opens one native modal dialog.                                                          |
| Close a panel           | Close button, `Escape`, or click the backdrop              | Closes the dialog and restores focus to the opener.                                     |
| Choose a character      | Avatar panel: Remy or Kate                                 | Updates the draft and SVG preview; Save commits the preset.                             |
| Choose an avatar color  | Avatar panel: click or tap a color swatch                  | Updates the local draft; Save commits the look and name.                                |
| Change graphics quality | Settings panel: Low, Medium, High, or Ultra                | Applies the tier immediately and persists it on the device.                             |
| Change graphics adapter | Settings panel: Auto, Dedicated GPU, or Integrated GPU     | Requests a GPU preference; the 3D view restarts, the room stays.                        |
| Change control mode     | Settings panel: Click or Keyboard                          | Switches between click-to-move and WASD; persists on the device.                        |
| Wave emote              | Wave button in the right action stack                      | Sends a networked wave; 2 s cooldown; online only; movement cancels.                    |

The default control mode is **click-to-move**. Click the ground to walk, double-click to run. The
movement keys are tracked as held or not held, not as discrete presses. There is no gamepad support
or touch joystick.

## Control modes

The Settings panel exposes two control modes:

- **Click** (default): single click walks to the target at 3.4 units/s; double-click runs at 5.8
  units/s; a WASD or arrow press cancels the current click target. The canvas cursor becomes a
  crosshair in click mode. If the target is unreachable (inside a collider), the avatar walks to the
  nearest reachable cell on the perimeter instead.
- **Keyboard**: WASD/arrows drive the avatar directly; clicks on the canvas are ignored.

The active mode is persisted in `the-simsis-preferences` alongside the locale and graphics tier.
Switching modes resets the click target and keyboard state so the new mode starts clean.

## When movement is disabled

The keyboard hook applies these rules before it records a movement key:

1. If the event target is an `input`, `textarea`, `select`, or `contenteditable` element, ignore it.
   This keeps chat and the avatar name field usable.
2. If any panel is open (`useGameStore.getState().panel !== null`), ignore the key.
3. When a panel opens, reset all four movement flags. A key held at the moment of opening cannot keep
   the avatar moving behind the dialog.
4. Reset movement flags on window blur, so switching tabs does not leave the avatar walking.

Key state lives in a ref. The panel-open boolean is the only store subscription in the hook; the
avatar does not re-render on every key press.

## Panel input and focus

Panels use the browser's native modal dialog, not a custom focus trap:

- `showModal()` puts the panel in the top layer, makes the rest of the page inert, blocks body scroll,
  and contains focus.
- The close button, the backdrop click, and `Escape` all follow the native close path. The dialog's
  `close` event calls `closePanel()` exactly once.
- The panel shell exposes the same close function to in-panel actions such as avatar save, so saving
  and closing do not unmount the dialog twice.
- Closing restores focus to the control that opened the panel, because the native dialog handles it.
- The 3D canvas keeps rendering behind the translucent backdrop; the world is not paused.

The scene canvas is presentational and `aria-hidden`, so keyboard focus stays in the HUD. The HUD
does not trap focus when no panel is open.

## Mobile and small screens

- **Touch movement is not implemented.** The mobile layout is for looking, opening panels, chatting,
  and zooming. The acceptance scope explicitly leaves touch controls for later. Click-to-move relies
  on mouse `click`/`dblclick` events; touch gestures are not wired yet.
- Zoom buttons and other icon controls remain at least 44 × 44 CSS pixels.
- The HUD uses safe-area insets; at 600 px and below the keyboard hint is hidden and the chat becomes
  a compact strip.
- Panels become bottom sheets at 820 px and below, with a maximum height of about `88dvh`.
- No horizontal scrolling is expected at 390 × 844.
- `prefers-reduced-motion` disables HUD keyframe and transition motion and removes the panel
  backdrop blur on small screens.

> **Future season:** Touch movement and touch-based click-to-move are not approved for the current
> phase. The mobile build is a responsive HUD and scene, not a mobile game control scheme. Gamepad
> support is deferred to a later phase.

## Accessibility behavior

- Every icon-only control has an accessible name from an i18n key (`hud.zoomIn`, `hud.zoomOut`,
  `hud.resetView`, `emote.wave`, `panel.close`, and the top-bar utility labels).
- The Wave button is an action (no `aria-pressed`); it uses `aria-disabled` while cooling down or
  offline, with localized toast feedback through the existing polite `role="status"` region.
- Toggles use `aria-pressed` for the current panel, chat state, language, tabs, and swatches, so the
  state is not communicated by color alone.
- The chat log uses `role="log"` with polite live updates; toasts use `role="status"`.
- The Avatar panel's character buttons and the Settings panel's graphics buttons use `aria-pressed`
  and visible focus; the five color groups use the existing swatch selection check.
- Focus-visible outlines are at least 2 px with strong contrast.
- Disabled controls remain visible and explain the prototype state through nearby copy.
- The avatar name input uses a visible label and the 2–20 character limit.

## Copy you will see

The control labels are player-facing strings, so they live in
[`i18n.ts`](../../packages/game-config/src/i18n.ts) and support both locales:

| Key                          | Spanish                                         | English                                   |
| ---------------------------- | ----------------------------------------------- | ----------------------------------------- |
| `hud.hint`                   | `WASD o flechas para moverte · Rueda para zoom` | `WASD or arrows to move · Scroll to zoom` |
| `hud.zoomIn`                 | `Acercar`                                       | `Zoom in`                                 |
| `hud.zoomOut`                | `Alejar`                                        | `Zoom out`                                |
| `hud.resetView`              | `Centrar cámara`                                | `Reset camera`                            |
| `settings.controls.mode`     | `Modo de control`                               | `Control mode`                            |
| `settings.controls.click`    | `Clic`                                          | `Click`                                   |
| `settings.controls.keyboard` | `Teclado`                                       | `Keyboard`                                |
| `settings.controls.hint`     | `Clic para moverte · Doble clic para correr`    | `Click to move · Double-click to run`     |
| `settings.controls.move`     | `WASD o flechas: moverte`                       | `WASD or arrows: move`                    |
| `settings.controls.zoom`     | `Rueda del ratón: zoom`                         | `Mouse wheel: zoom`                       |
| `settings.controls.chat`     | `Enter: enviar mensaje`                         | `Enter: send message`                     |
| `chat.placeholder`           | `Escribe un mensaje…`                           | `Write a message…`                        |
| `chat.send`                  | `Enviar`                                        | `Send`                                    |
| `panel.close`                | `Cerrar`                                        | `Close`                                   |

This table quotes the current dictionary to explain the controls; it is not a translation source.

## Related sources

- [`useKeyboard.ts`](../../apps/web/src/game/systems/useKeyboard.ts) — movement keys, typing-target
  guard, panel gating, blur reset, and click-mode cancel. Code wins.
- [`clickToMove.ts`](../../apps/web/src/game/systems/clickToMove.ts) — pure screen-to-world
  conversion used by the canvas click handler.
- [`CameraRig.tsx`](../../apps/web/src/game/systems/CameraRig.tsx) — wheel zoom, button zoom, zoom
  clamping, and camera reset.
- [`PanelShell.tsx`](../../apps/web/src/ui/components/PanelShell.tsx) — native dialog open/close,
  backdrop, Escape, focus restoration, and the shared close context.
- [`AvatarPanel.tsx`](../../apps/web/src/ui/panels/AvatarPanel.tsx) — character selector, color
  swatches, hairstyle note, and save/reset.
- [`SettingsPanel.tsx`](../../apps/web/src/ui/panels/SettingsPanel.tsx) — graphics tier buttons,
  adapter selector, and the click/keyboard control mode toggle.
- [`ChatDock.tsx`](../../apps/web/src/ui/hud/ChatDock.tsx) — composer, Enter submission, and input
  limits.
- [`styles/hud.css`](../../apps/web/src/styles/hud.css),
  [`styles/base.css`](../../apps/web/src/styles/base.css), and
  [`styles/panels.css`](../../apps/web/src/styles/panels.css) — touch targets, responsive
  breakpoints, reduced motion, and the click-mode canvas cursor.
- [`i18n.ts`](../../packages/game-config/src/i18n.ts) — control labels and accessible names.
- [TASK-001 completion spec](../specs/TASK-001-completion.md) — approved input and accessibility scope.
- [TASK-007 click-to-move spec](../specs/TASK-007-click-to-move.md) — approved control mode scope.
