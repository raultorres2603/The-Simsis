# 05 — Controls

> **Status:** living
> **Owner:** game-design
> **Last reviewed:** 2027-01-01
> **Source of truth:** `apps/web/src/game/systems/useKeyboard.ts`
> **Related spec:** `docs/specs/TASK-001-completion.md`, `docs/specs/TASK-003-character-selection.md`, `docs/specs/TASK-003-visual-upgrade.md`, `docs/specs/TASK-004-documentation-system.md`, `docs/specs/TASK-009-interaction-system.md`, `docs/specs/TASK-010-smooth-object-animations.md`, `docs/specs/TASK-011-remote-emotes-and-action-motion.md`, `docs/specs/TASK-015-fullscreen-and-contextmenu.md`, `docs/specs/TASK-106-minimal-hud.md`
> **Related code:** `apps/web/src/game/systems/CameraRig.tsx`, `apps/web/src/game/systems/sceneContextMenu.ts`, `apps/web/src/game/interactions/actionExecutor.ts`, `apps/web/src/ui/hud/ActionMenu.tsx`, `apps/web/src/ui/hud/CameraTools.tsx`, `apps/web/src/ui/hud/hudKeys.ts`, `apps/web/src/game/systems/pinchZoom.ts`, `apps/web/src/ui/hud/useFullscreen.ts`, `apps/web/src/ui/components/PanelShell.tsx`, `apps/web/src/ui/panels/AvatarPanel.tsx`, `apps/web/src/ui/panels/SettingsPanel.tsx`

> **Player question:** How do I move, zoom, chat, and close panels?

> **In this build:** Movement and zoom work with the mouse, the keyboard and the fingers. `Enter` opens the chat and sends. The left
> click walks and the right one uses what is under it: on a bench it opens a radial action menu, and choosing Sit walks the character to the seat, locks it there,
> and plays sit-down, sitting, and stand-up clips. Sending a chat message plays a three-second talk
> overlay and shows a speech bubble above the author. Panels close with the close button, Escape, or a
> backdrop click. Movement is disabled while a panel is open. The Avatar panel selects Man or Woman and
> color swatches; the Settings panel selects a graphics tier and an adapter preference. The menu
> toggles browser fullscreen; the 3D scene suppresses the browser context menu, while chat,
> panels, and HUD controls keep their native menu. On a touch screen a tap walks and a held finger is the right click.

## Controls at a glance

| Action                  | Input                                                      | What happens                                                                                                                    |
| ----------------------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Move (click mode)       | Click on the ground, or tap it                             | The avatar computes a path around obstacles and walks toward the target at 1.6 units/s. A click on furniture walks to its foot. |
| Jog (click mode)        | Double-click on the ground, or tap it twice                | The avatar jogs toward the target at 3.4 units/s along a computed path. The next single click walks again.                      |
| Cancel click target     | Any WASD or arrow key press while in click mode            | Clears the click target; the avatar stops.                                                                                      |
| Move (keyboard mode)    | `W` `A` `S` `D` or the arrow keys                          | The avatar walks in the isometric plane at 1.6 units per second, and jogs at 3.4 while `Shift` is held.                         |
| Zoom in / out           | Mouse wheel over the scene                                 | Changes the zoom multiplier by ±0.07 per wheel step.                                                                            |
| Zoom in / out           | Two fingers on the scene                                   | The zoom follows the distance between the fingers. The character does not walk.                                                 |
| Zoom in / out           | `+` and `-`, or the buttons of the menu                    | Changes the zoom multiplier by ±0.12 per press.                                                                                 |
| Reset camera            | Menu, or the settings panel                                | Restores the default zoom and snaps the camera to the player.                                                                   |
| Open/close fullscreen   | Menu → full screen                                         | Toggles whole-document browser fullscreen; the icon and label follow the real browser state.                                    |
| Exit fullscreen         | Browser `Esc` or the same fullscreen button                | The browser exits fullscreen; the HUD updates from `fullscreenchange` without another click.                                    |
| Use something           | Right-click it, or hold a finger on it for half a second   | Seats, beds, counters, doors, boxes, the wardrobe, the fridge, food, plates and the bathroom. Never the browser menu.           |
| Right-click chat/panel  | Right-click text, a composer, a dialog, or a HUD control   | The native browser menu stays available, including copy and paste.                                                              |
| Send chat               | Type in the chat composer, then `Enter` or the send button | Submits the trimmed message.                                                                                                    |
| Open the chat           | Chat icon, or `Enter`                                      | Opens the chat. With `Enter` or the mouse the field is ready to write; with a finger, after touching it.                        |
| Close the chat          | `Esc`, its close button or its icon                        | Closes it and gives the focus back to the icon. `Esc` also closes the card of the needs.                                        |
| See the needs           | Press any of their icons                                   | Opens a card with the five values and advice.                                                                                   |
| Open a panel            | Menu, and its name                                         | Opens one native modal dialog.                                                                                                  |
| Close a panel           | Close button, `Escape`, or click the backdrop              | Closes the dialog and restores focus to the opener.                                                                             |
| Change the character    | Right-click a wardrobe at home                             | The character walks there, opens it and the editor appears. **Character** in the menu does the same at home.                    |
| Choose an avatar color  | Avatar panel: click or tap a color swatch                  | Updates the local draft; Save commits the look and name.                                                                        |
| Change graphics quality | Settings panel: Low, Medium, High, or Ultra                | Applies the tier immediately and persists it on the device.                                                                     |
| Change graphics adapter | Settings panel: Auto, Dedicated GPU, or Integrated GPU     | Requests a GPU preference; the 3D view restarts, the room stays.                                                                |
| Change control mode     | Settings panel: Click or Keyboard                          | Switches between click-to-move and WASD; persists on the device.                                                                |
| Wave emote              | Hand icon, bottom right                                    | Sends a networked wave; 2 s cooldown; a fresh trigger may start after a brief overlay release.                                  |
| Open the action menu    | Right-click a seat, a bed, food, a plate or the bathroom   | Opens the radial menu in both control modes; movement stops.                                                                    |
| Choose an object action | Click the radial Sit button, or focus it and press Enter   | Walks to the shin contact, then plays sit-down in place with a ≤0.35-unit settle.                                               |
| Close the action menu   | Click the backdrop, press Escape, or use the centre X      | Closes the menu without performing an action.                                                                                   |
| Stand up                | Any click or movement key while seated, or its button      | Plays stand-up, takes the short contact step, and unlocks queued movement.                                                      |
| Talk while chatting     | Send a chat message                                        | Plays a 3-second talk overlay and shows a speech bubble over the author.                                                        |

The default control mode is **click-to-move**. Click the ground to walk, double-click to jog. The
movement keys are tracked as held or not held, not as discrete presses. There is no gamepad support
or touch joystick. Shortcuts do nothing while the player types, while a panel is open or in the home editor.

## Control modes

The Settings panel exposes two control modes:

- **Click** (default): single click walks to the target at 1.6 units/s; double-click jogs at 3.4
  units/s; a WASD or arrow press cancels the current click target. The canvas cursor becomes a
  crosshair in click mode. A click inside a prop walks to the nearest reachable spot beside it. When
  the way is blocked, the avatar tries up to three other routes, then stops and says "I can't get
  there." Seated players are walked around.
- **Keyboard**: WASD/arrows drive the avatar directly, at a walk or, with `Shift`, at a jog; left clicks on the canvas are ignored.

The active mode is persisted in `the-simsis-preferences` alongside the locale and graphics tier.
Switching modes resets the click target and keyboard state so the new mode starts clean.

**Left walks, right acts** (TASK-087). A left click never opens a menu, enters a shop or goes through a door, so
walking past a sofa is only that. The right click works in both modes and does nothing where there is nothing to use. The first left
click on something that can be used says so, once each time the game is loaded. Choosing Sit sets a temporary
click target, so the walk-to-seat approach works in keyboard mode too; the next WASD press cancels it.

## Fullscreen and right-click behavior

The menu keeps camera reset and fullscreen as separate controls. Camera reset uses the
`Maximize` icon and only restores the default zoom and camera follow. Fullscreen uses `Maximize2`
when windowed and `Minimize2` when fullscreen; it requests
`document.documentElement.requestFullscreen()`, so the HUD, toast, and native panel dialogs stay inside
the fullscreen document. It uses the standard unprefixed Fullscreen API only. The button is enabled in
unsupported contexts; an unsupported or rejected request changes no state and shows one localized
`hud.fullscreenUnavailable` toast in the existing polite status region.

- The button's accessible name is `hud.fullscreen` (`Pantalla completa`) when windowed and
  `hud.exitFullscreen` (`Salir de pantalla completa`) when fullscreen. It is an action label, not
  `aria-pressed`.
- Enter and Space activate the native button; the browser owns `Esc`, and the `fullscreenchange`
  event updates the icon and label even when another tab or the browser chrome changes the state.
- The scene canvas resizes through the existing React Three Fiber viewport handling. No polling,
  extra WebGL context, or graphics-tier change is added.

Right-clicking the 3D scene uses what is there and suppresses the browser context menu, through a scene-layer ancestry check.
Chat text, the chat composer, native panel dialogs, and HUD controls are outside that scene subtree
and keep the browser default, so copying and pasting still use the native menu. This is a play-view
convenience, not copy protection. The scene guard is attached at the app root only to delegate
through the predicate and never stops event propagation or changes click, double-click, wheel, or
keyboard handling.

## Interacting with objects

Interactable props advertise their actions through the shared catalog in
[`interactables.ts`](../../packages/game-config/src/interactables.ts). The three benches expose a
single **Sit** action today.

1. Right-click anywhere on a bench. The click is hit-tested against the object's interaction radius, stops the current walk and
   opens the radial menu at the clicked screen position.
2. Hover or focus an action to see its localized tooltip. The menu is a `role="menu"` popover; `Tab`
   moves between actions, `Enter` activates one, and `Escape` closes it.
3. Choosing **Sit** picks the nearest free seat, closes the menu, and walks the character to the
   seat's **contact point** using the same A\* follower as click-to-move: the bench front face plus
   the character's measured shin depth (about `0.34` units from the seat centre). The clip starts only
   when the follower has stopped within `0.05` of that contact, so the shins touch the bench. SitDown
   then plays in place: XZ holds through source time `1.8 s`, moves at most the tiny `0.34`-unit
   contact-to-seat distance during `1.8–2.9 s`, and holds the seat after `2.9 s`. The seated pose
   lowers the character onto the seat surface during the same descent window.
   **Eat at the table** (café chairs, with an item in hand) uses the same walk and seat. The character
   first puts the dish on the table, which takes `1.9 s`, and then sits down and eats.
4. While seated, the avatar is locked to the seat. A left click or movement key sends `stand`.
   StandUp rises in place, holds the seat through source `1.2 s`, takes the small contact step only
   during `1.2–2.4 s`, and finishes at the contact point. The click destination or held movement is
   queued and starts only after stand-up reaches its visible end, so the character never teleports or
   walks out of the seat early. The contact point is outside the bench collider.
5. Moving during the sit-down cancels it at the current XZ, frees the server seat, and never snaps
   back or forward. If that point is inside the furniture footprint, the client first follows the
   catalog's current-point → contact recovery segment at normal Walk speed, then applies the latest
   destination. A right click on another seat or on a door while seated only stands the
   character up; ask again after standing.
6. If another player occupies the chosen seat, the server rejects the action with `seat-occupied` and
   the client cancels the sit-down in place with a localized toast. A seat farther than the server's
   interaction distance is rejected with `too-far`.

Sending chat in either mode triggers a three-second talk overlay on the author and a speech bubble
above the character. A seated author uses the seated talk clip; no extra input is required. A Talk
that arrives while an object transition owns the body waits and then plays only its remaining fresh
time.

The Wave button is `aria-disabled` while seated, while eating or drinking, or during a sit/stand/talk window and shows a
localized toast if activated. A Wave stays eligible to start for `500 ms` after the client observes
it; if an overlay, missing clip, or low LOD blocks it briefly it may still start when released, but
after `500 ms` it expires and cannot replay on a later mount or LOD return. A blocked Wave is never
silently consumed, and a running Wave stops as soon as an object or talk overlay takes the body.

## When movement is disabled

The keyboard hook applies these rules before it records a movement key:

1. If the event target is an `input`, `textarea`, `select`, or `contenteditable` element, ignore it.
   This keeps chat and the avatar name field usable.
2. If any panel is open (`useGameStore.getState().panel !== null`), ignore the key.
3. When a panel opens, reset all four movement flags. A key held at the moment of opening cannot keep
   the avatar moving behind the dialog.
4. Reset movement flags on window blur, so switching tabs does not leave the avatar walking.
5. While seated, a movement key or click starts the stand-up transition instead of moving; direct
   movement resumes only after it completes. A movement key during sit-down cancels the sit-down; a
   movement key during stand-up is held until the transition ends. A walk-to-seat request is
   cancelled by movement input.

Key state lives in a ref. The panel-open boolean is the only store subscription in the hook; the
avatar does not re-render on every key press. Action and seating changes use a separate low-frequency
external snapshot so the per-frame position remains outside React.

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

- A tap walks and a double tap jogs, in click mode. Holding a finger still for half a second acts, like the right click
  ([`sceneAction.ts`](../../apps/web/src/game/systems/sceneAction.ts)).
- Two fingers zoom the scene, and never the page. Icon controls are at least 44 × 44 CSS pixels.
- The menu and the gesture are at the bottom right, for the thumb.
- Browser fullscreen behaves as the browser allows. In a context that reports fullscreen as
  unavailable or rejects the request, the button stays enabled and shows the localized unsupported
  toast instead of claiming success.
- Right-click suppression follows the scene-layer predicate. Long-press or right-click over chat,
  panels, and HUD controls keeps the browser menu where the browser provides one; the scene guard is
  not a touch-callout suppression rule.
- The HUD uses safe-area insets; the chat stays over the keyboard of the phone.
- Panels become bottom sheets at 820 px and below, with a maximum height of about `88dvh`.
- No horizontal scrolling is expected at 390 × 844.
- `prefers-reduced-motion` disables HUD keyframe and transition motion and removes the panel
  backdrop blur on small screens.

> **Future season:** A touch joystick and gamepad support are not approved for the current phase.

## Accessibility behavior

- Every icon-only control has an accessible name from an i18n key (`hud.zoomIn`, `hud.zoomOut`,
  `hud.resetView`, `hud.fullscreen`, `hud.exitFullscreen`, `emote.wave`, `panel.close`, and the
  labels of the menu).
- The fullscreen button is an action (no `aria-pressed`) whose icon and localized name follow the
  real browser state. Enter and Space activate it, browser `Esc` exits, and an unsupported or rejected
  request shows one localized toast through the existing polite `role="status"` region.
- The Wave button is an action (no `aria-pressed`); it uses `aria-disabled` while cooling down or
  offline, with localized toast feedback through the existing polite `role="status"` region.
- The radial action menu is a `role="menu"` popover with `role="menuitem"` buttons. Each button has a
  localized accessible name, focus outlines, and a hover/focus tooltip. Escape and the centre close
  button dismiss it; the backdrop is clickable.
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

| Key                          | Spanish                                                                                       | English                                                                                    |
| ---------------------------- | --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `hud.hint`                   | `WASD o flechas para caminar · Mayús para trotar · Clic derecho para usar`                    | `WASD or arrows to walk · Shift to jog · Right-click to use`                               |
| `hud.hint.click`             | `Clic para caminar · Doble clic para trotar · Clic derecho para usar`                         | `Click to walk · Double-click to jog · Right-click to use`                                 |
| `hud.zoomIn`                 | `Acercar`                                                                                     | `Zoom in`                                                                                  |
| `hud.zoomOut`                | `Alejar`                                                                                      | `Zoom out`                                                                                 |
| `hud.resetView`              | `Centrar cámara`                                                                              | `Reset camera`                                                                             |
| `hud.fullscreen`             | `Pantalla completa`                                                                           | `Enter fullscreen`                                                                         |
| `hud.exitFullscreen`         | `Salir de pantalla completa`                                                                  | `Exit fullscreen`                                                                          |
| `hud.fullscreenUnavailable`  | `La pantalla completa no está disponible en este contexto.`                                   | `Fullscreen is not available in this context.`                                             |
| `settings.controls.mode`     | `Modo de control`                                                                             | `Control mode`                                                                             |
| `settings.controls.click`    | `Clic`                                                                                        | `Click`                                                                                    |
| `settings.controls.keyboard` | `Teclado`                                                                                     | `Keyboard`                                                                                 |
| `settings.controls.hint`     | `Clic para caminar · Doble clic para trotar · Clic derecho, o el dedo quieto, para usar algo` | `Click to walk · Double-click to jog · Right-click, or hold your finger, to use something` |
| `settings.controls.move`     | `WASD o flechas: caminar; con Mayús, trotar`                                                  | `WASD or arrows: walk; with Shift, jog`                                                    |
| `settings.controls.zoom`     | `Rueda del ratón, dos dedos o teclas + y -: zoom`                                             | `Mouse wheel, two fingers or the + and - keys: zoom`                                       |
| `settings.controls.chat`     | `Intro: abrir el chat y enviar; Esc: cerrarlo`                                                | `Enter: open the chat and send; Esc: close it`                                             |
| `hud.hint.touch`             | `Toca para caminar · Deja el dedo quieto para usar · Dos dedos para acercar`                  | `Tap to walk · Hold your finger to use · Two fingers to zoom`                              |
| `chat.placeholder`           | `Escribe un mensaje…`                                                                         | `Write a message…`                                                                         |
| `chat.send`                  | `Enviar`                                                                                      | `Send`                                                                                     |
| `panel.close`                | `Cerrar`                                                                                      | `Close`                                                                                    |
| `actions.sit`                | `Sentarse`                                                                                    | `Sit`                                                                                      |
| `actions.stand`              | `Levantarse`                                                                                  | `Stand up`                                                                                 |
| `action.menuLabel`           | `Acciones`                                                                                    | `Actions`                                                                                  |
| `action.close`               | `Cerrar menú de acciones`                                                                     | `Close action menu`                                                                        |
| `action.seatOccupied`        | `Ese asiento ya está ocupado.`                                                                | `That seat is already taken.`                                                              |
| `action.tooFar`              | `Acércate al objeto para interactuar.`                                                        | `Move closer to the object to interact.`                                                   |

This table quotes the current dictionary to explain the controls; it is not a translation source.

## Related sources

- [`sceneAction.ts`](../../apps/web/src/game/systems/sceneAction.ts) and
  [`sceneTarget.ts`](../../apps/web/src/game/systems/sceneTarget.ts) — the right click and the held finger, and what is under them.
- [`useKeyboard.ts`](../../apps/web/src/game/systems/useKeyboard.ts) — movement keys, typing-target
  guard, panel gating, blur reset, and click-mode cancel. Code wins.
- [`clickToMove.ts`](../../apps/web/src/game/systems/clickToMove.ts) — pure screen-to-world
  conversion used by the canvas click handler.
- [`CameraRig.tsx`](../../apps/web/src/game/systems/CameraRig.tsx) — wheel zoom, button zoom, zoom
  clamping, and camera reset.
- [`sceneContextMenu.ts`](../../apps/web/src/game/systems/sceneContextMenu.ts) — scene-layer
  ancestry predicate and the narrow `contextmenu` adapter.
- [`useFullscreen.ts`](../../apps/web/src/ui/hud/useFullscreen.ts) — standard Fullscreen API adapter,
  `fullscreenchange` store, and typed result.
- [`CameraTools.tsx`](../../apps/web/src/ui/hud/CameraTools.tsx), [`hudKeys.ts`](../../apps/web/src/ui/hud/hudKeys.ts) and
  [`pinchZoom.ts`](../../apps/web/src/game/systems/pinchZoom.ts) — the camera in the menu, the keys and the two fingers.
- [`PanelShell.tsx`](../../apps/web/src/ui/components/PanelShell.tsx) — native dialog open/close,
  backdrop, Escape, focus restoration, and the shared close context.
- [`AvatarPanel.tsx`](../../apps/web/src/ui/panels/AvatarPanel.tsx) — character selector, color
  swatches, hairstyle note, and save/reset.
- [`SettingsPanel.tsx`](../../apps/web/src/ui/panels/SettingsPanel.tsx) — graphics tier buttons,
  adapter selector, and the click/keyboard control mode toggle.
- [`ChatDock.tsx`](../../apps/web/src/ui/hud/ChatDock.tsx) — composer, Enter submission, and input
  limits.
- [`interactables.ts`](../../packages/game-config/src/interactables.ts) — click radius, seat poses,
  and contact points.
- [`actionExecutor.ts`](../../apps/web/src/game/interactions/actionExecutor.ts) — object click to
  approach walk, seat selection, and stand-up requests.
- [`ActionMenu.tsx`](../../apps/web/src/ui/hud/ActionMenu.tsx) — radial menu, tooltips, focus, and
  backdrop/Escape dismissal.
- [`styles/hud.css`](../../apps/web/src/styles/hud.css),
  [`styles/base.css`](../../apps/web/src/styles/base.css), and
  [`styles/panels.css`](../../apps/web/src/styles/panels.css) — touch targets, responsive
  breakpoints, reduced motion, and the click-mode canvas cursor.
- [`i18n.ts`](../../packages/game-config/src/i18n.ts) — control labels and accessible names.
- [TASK-001 completion spec](../specs/TASK-001-completion.md) — approved input and accessibility scope.
- [TASK-007 click-to-move spec](../specs/TASK-007-click-to-move.md) — approved control mode scope.
- [TASK-015 fullscreen and context-menu spec](../specs/TASK-015-fullscreen-and-contextmenu.md) —
  approved scene-only menu suppression and fullscreen-control scope.
- [TASK-015 evidence](../reviews/TASK-015/evidence.md) — focused suites and real-browser checks.
