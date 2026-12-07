# TASK-015 — Scene-only context-menu suppression and dedicated fullscreen control

## 1. Title and task ID

- **Title:** TASK-015 — Scene-only context-menu suppression and dedicated fullscreen control
- **Task ID:** TASK-015
- **Spec path:** `docs/specs/TASK-015-fullscreen-and-contextmenu.md`
- **Status:** READY for implementation
- **Inspected state:** 2026-12-07, branch `main`, commit `93ef9da`. Inspected `AGENTS.md`, the
  canonical architecture handbook, art direction, documentation portal/governance/template,
  `docs/tasks/TASK-015.md`, the actual App/scene/HUD/input/store/style/i18n code, current Vitest
  configuration and suites, installed `lucide-react` 1.87.0 exports, browser interaction tooling,
  and every behaviorally affected document named in §14. The task record is untracked and
  Orchestrator-owned; it was not edited by the Specifier. MDN's current Fullscreen API documentation was also checked for
  `fullscreenEnabled`, request/exit Promises, `fullscreenchange`, and rejection behavior.
- **Dependencies:** None. Independent of TASK-014 post-processing and TASK-016 asset work.
- **Readiness:** No blocking product, architecture, cost, security, compatibility, or fallback
  decisions remain. The user confirmed a separate fullscreen button, visible HUD, and scene-only
  context-menu suppression on 2026-12-07. This spec selects dynamic accessible labels and the
  existing localized toast for failure feedback.
- **Acceptance criteria:** 14 testable criteria in §11.

## 2. Context

Right-clicking the play view currently invokes the browser's native context menu. `App` renders
`.scene-layer` around `GameCanvas`, with the interactive `.hud-layer` as a sibling
(`apps/web/src/App.tsx:34-42`). This structural boundary permits scene-only suppression without
interfering with copy/paste in chat, panels, or HUD controls. `GameCanvas` applies `scene-canvas`
to the React Three Fiber `Canvas` (`apps/web/src/game/GameCanvas.tsx:211-242`). The scene layer is
presentational and `aria-hidden`; the HUD is the keyboard/control surface.

The right action stack currently contains Wave, zoom in, zoom out, and a `Maximize` icon mapped to
`resetCamera` with `hud.resetView` (`apps/web/src/ui/hud/ZoomControls.tsx:6-31`). It does not enter
fullscreen. The user explicitly decided to preserve that camera-reset action and add a dedicated
fullscreen control rather than repurpose or relabel it.

The existing input handlers are narrow and must remain intact:

- `CameraRig.tsx:24-35` calls `preventDefault()` only for the canvas **`wheel`** event, registered
  with `{ passive: false }`; it has no `contextmenu` handler.
- `useKeyboard.ts:25-33,64-136` handles keyboard input, ignores typing targets and open UI, and
  resets held keys on blur. It has no mouse/context-menu handler.
- `ChatDock.tsx:45-61,125-143` prevents default only for chat form submission and owns a normal text
  input. Its transcript and input must retain native context-menu behavior.
- `GameCanvas.tsx:189-197` registers canvas `click` and `dblclick` handlers. TASK-015 must not alter
  their propagation, pointer coordinates, or click-to-move behavior.

`IconButton` already provides a native `type="button"`, an i18n-supplied `aria-label`, and optional
`pressed` (`apps/web/src/ui/components/IconButton.tsx`). The shared `.icon-button` and `.zoom-button`
styles provide 44 × 44 CSS-pixel targets (`apps/web/src/styles/hud.css:13-43,804-816`), while
`base.css:163-166` provides the global 3 px focus-visible outline. No new button primitive or CSS
system is needed.

Fullscreen is ephemeral browser-owned display state, not a player preference. It must not be added to the
persisted Zustand `the-simsis-preferences` state in `useGameStore.ts`. The repository already uses a
small external store plus `useSyncExternalStore` for browser-derived, non-persisted renderer state in
`apps/web/src/game/settings/rendererInfo.ts`; the same pattern is appropriate here because the
browser, another tab action, or `Esc` can change fullscreen independently of React. The existing
`showToast` action and polite `role="status"` toast (`ui/hud/Toast.tsx`) provide failure feedback
without another store or live region.

The web app uses Vitest's default Node environment: `apps/web/vite.config.ts` has no DOM test
environment, and neither jsdom, happy-dom, nor Testing Library is installed. Existing tests exercise
pure functions and external stores with typed fakes. Therefore TASK-015 must not assume or add a DOM
test package. Real browser evidence remains necessary for native menu and fullscreen behavior.

The installed `lucide-react` 1.87.0 package exports both `Maximize2` and `Minimize2`, verified in
`apps/web/node_modules/lucide-react/dist/lucide-react.d.ts` and its ESM export file. These provide a
distinct enter/exit icon pair while the existing camera reset retains `Maximize`.

## 3. Goal

Prevent the native context menu only when the player right-clicks the 3D scene, and add a separate,
keyboard-accessible HUD control that toggles the whole document in and out of browser fullscreen
while keeping the HUD and scene responsive. Button state must follow actual browser events, including
external `Esc`, and unsupported or rejected requests must produce one localized toast without a
crash or false success state. This is not pointer lock, kiosk mode, wake lock, a camera-reset
redesign, or a rendering/asset change.

## 4. Functional requirements

### 4.1 Scene-scoped context-menu suppression

- **FR-01 — Scene target predicate.** Add a narrowly typed `shouldSuppressContextMenu(target)` helper
  in `apps/web/src/game/systems/sceneContextMenu.ts`. It returns true only for an element target
  inside `.scene-layer` and false for null/non-element targets, HUD/panel targets, and editable
  targets. Use structural DOM ancestry (`Element.closest`), not viewport coordinates or tag guesses
  about the canvas. Explicitly exclude `input`, `textarea`, `select`, contenteditable elements, and
  `[data-ui-layer="true"]` even if such an element is later nested in the scene subtree.
- **FR-02 — Cancel only the matching event.** Wire a `handleSceneContextMenu` event adapter through
  the existing React composition in `apps/web/src/App.tsx`. On a cancelable `contextmenu` whose target
  satisfies FR-01, call `preventDefault()` exactly once. For every other target, leave
  `defaultPrevented` false. The listener may be attached at `.app-root` only to delegate through the
  predicate; suppression itself remains strictly scene-scoped. Do not attach a document/window
  listener.
- **FR-03 — Do not disturb other input.** The adapter must not call `stopPropagation` or
  `stopImmediatePropagation`, and must not intercept `pointerdown`, `mousedown`, `mouseup`, `click`,
  `dblclick`, `auxclick`, `wheel`, or keyboard events. Do not change `CameraRig`, `useKeyboard`,
  `ChatDock`, `GameCanvas`, or their current handlers. The guard applies to normal play, not the
  dev-only asset-probe early return.
- **FR-04 — Preserve native behavior elsewhere.** Right-click/long-press browser behavior in chat
  text, the chat composer, native dialogs/panels, and HUD controls remains browser-default. In
  particular, users can still invoke the native menu to copy or paste editable text. No global CSS
  `user-select` or `touch-callout` change is approved.

### 4.2 Dedicated fullscreen control

- **FR-05 — Add, do not repurpose.** Add one new `IconButton` to `.zoom-actions` in
  `apps/web/src/ui/hud/ZoomControls.tsx`, immediately after the existing camera-reset button. Keep
  zoom, Wave, camera reset, their ordering, labels, and callbacks unchanged. Use `Maximize2` when
  windowed and `Minimize2` when fullscreen, each at the existing 20 px icon size and
  `aria-hidden="true"`. Do not substitute the existing `Maximize` reset icon or add a second camera
  action.
- **FR-06 — Standard browser API only.** On activation, synchronously begin the request from the
  native button's click/keyboard activation path, before any `await`: call
  `document.documentElement.requestFullscreen()` when `document.fullscreenElement` is null, or
  `document.exitFullscreen()` otherwise. Pass no `keyboardLock` option. Do not implement
  `webkitRequestFullscreen`, `webkitExitFullscreen`, or other prefixed fallbacks: the approved target
  is the standard modern API, and untyped legacy branches would be unverified dead code. Unsupported
  browsers use FR-10 instead.
- **FR-07 — Browser state is authoritative.** Derive `isFullscreen` from
  `document.fullscreenElement !== null`. Update it only by synchronizing from that property initially
  and on each document `fullscreenchange` event. Never set it optimistically from a click or Promise
  resolution, and never poll with timers or animation frames. An external browser exit, including
  `Esc`, therefore updates the icon and accessible label without another button activation.
- **FR-08 — Event subscription lifecycle.** Implement `apps/web/src/ui/hud/useFullscreen.ts` as a
  local browser-state module/hook using `useSyncExternalStore`, following the stable-snapshot pattern
  of `rendererInfo.ts`. Register `fullscreenchange` while at least one subscriber exists and remove it
  when the last subscriber unsubscribes. The snapshot must be a stable primitive boolean and the
  server snapshot must be false. Do not read a changing browser global afresh on every React render.
- **FR-09 — Serialize activations.** While an enter/exit Promise is pending, repeated activation must
  share/await that operation rather than issue a competing request or display duplicate failure
  toasts. After settlement, the next activation uses the latest actual `fullscreenElement` state.
  Both synchronous throws and asynchronous rejections are caught; no rejection escapes to the console
  as an unhandled Promise.
- **FR-10 — Chosen failure behavior: inert request plus toast.** Keep the button enabled. If
  `document.fullscreenEnabled === false`, either required standard method is absent, or request/exit
  throws or rejects, perform no further state change and show exactly one
  `hud.fullscreenUnavailable` toast through the existing `showToast`. Return a typed unsuccessful
  result to the component rather than throwing. Re-synchronize from `fullscreenElement` after every
  settlement. Do not show a success toast, change the icon/label optimistically, disable the button
  permanently, retry automatically, or open a panel. Do not add a separate `fullscreenerror` toast
  path that could duplicate the Promise rejection feedback.
- **FR-11 — Whole-app fullscreen and resize.** Request fullscreen on `document.documentElement`, not
  the canvas, so `Hud`, toast, and native panel dialogs remain inside the fullscreen document. Reuse
  the existing full-viewport `.app-root`/`.scene-layer`/`.scene-canvas` sizing and React Three Fiber
  resize handling. Do not add a resize polling loop, manually set backing resolution from React, or
  recreate the WebGL context. Entering and exiting must produce a correctly sized, sharp scene and
  preserve CSS-pixel click-to-move alignment.

### 4.3 Accessibility, state ownership, and localization

- **FR-12 — Dynamic accessible-name pattern.** Use the native `IconButton` without its `pressed`
  prop. This spec deliberately selects an action-label change, not `aria-pressed`: the windowed
  accessible name is `t('hud.fullscreen')` and the fullscreen accessible name is
  `t('hud.exitFullscreen')`. The accessible name and icon follow FR-07's actual state. Native Enter
  and Space activation, the existing 3 px focus-visible ring, and the 44 × 44 minimum target are
  required. Add no custom `Esc` key handler and no new animation; the browser owns fullscreen `Esc`.
- **FR-13 — Local ephemeral state, existing toast store.** Fullscreen state lives only in the local
  `useFullscreen` external-store/hook module. Do not add fullscreen fields/actions to `useGameStore`,
  its persisted partial state, `useRoomStore`, or a second UI store. `ZoomControls` may read the
  existing `showToast` action solely for FR-10. State is neither persisted nor restored after reload.
- **FR-14 — Add exactly these i18n keys.** Extend both dictionaries in
  `packages/game-config/src/i18n.ts`, adjacent to the existing `hud.*` controls. `MessageKey` remains
  derived from Spanish and English remains `Record<MessageKey, string>` so missing English entries
  fail type checking.

| Key                         | Spanish (default)                                           | English                                        |
| --------------------------- | ----------------------------------------------------------- | ---------------------------------------------- |
| `hud.fullscreen`            | `Pantalla completa`                                         | `Enter fullscreen`                             |
| `hud.exitFullscreen`        | `Salir de pantalla completa`                                | `Exit fullscreen`                              |
| `hud.fullscreenUnavailable` | `La pantalla completa no está disponible en este contexto.` | `Fullscreen is not available in this context.` |

No other player-facing prose may be hardcoded.

## 5. Non-functional requirements

- **Zero cost and no new dependencies.** Use React, browser DOM APIs, Vitest, and installed
  `lucide-react` only. Do not change `package.json`, lockfiles, Vitest environment packages, or add a
  fullscreen/context-menu library.
- **No network or persistence.** Add no HTTP route, WebSocket message, payload field, database table,
  migration, RLS policy, local-storage preference, analytics event, or provider call. Existing room
  cadence and chat behavior are unchanged.
- **Performance.** All new work is event-driven. No React state writes, subscriptions, DOM queries, or
  layout measurements occur in `useFrame` or per frame. No continuous resize observer is added by this
  task; React Three Fiber retains ownership of canvas resizing. Graphics tier, DPR cap, camera,
  post-processing, models, and textures are unchanged.
- **Reliability.** Actual browser state wins after enter, exit, rejection, external `Esc`, and repeated
  activation. Listener cleanup and pending-request handling prevent leaks, duplicate requests, stale
  icon state, and unhandled rejections.
- **Determinism.** Unit tests use typed fake document/event adapters with explicit Promise resolution
  and event dispatch. They must not depend on wall-clock delays, a real OS window, polling, or a new
  DOM implementation.
- **Cross-platform.** Use standard DOM TypeScript types and browser APIs. Desktop and mobile-viewport
  checks must distinguish real browser behavior from emulation. Unsupported mobile/embedded contexts
  follow the same localized toast path rather than claiming fullscreen success.
- **Accuracy.** Documentation and evidence must describe the camera reset and fullscreen controls as
  separate actions. A 390 × 844 desktop-browser viewport is not evidence of physical iOS/Android
  support; any unavailable physical-device check is a recorded limitation, not a guessed pass.
- **Accessibility.** Preserve WCAG 2.2 AA HUD behavior: native button semantics, localized textual
  accessible state/action, visible focus, 44 × 44 CSS-pixel target, keyboard operation, and polite
  textual failure feedback. No state is communicated by icon/color alone and no motion is added.
- **i18n.** All artifacts and tests are English; player copy uses the exact Spanish/English keys in
  FR-14. Spanish remains the default and both dictionaries stay complete.
- **Security.** No secrets, permissions-policy changes, iframe changes, credential handling, or new
  trust boundary. Fullscreen initiation remains tied to a user activation and all browser errors are
  contained. Context-menu suppression is a UX behavior, not a copy-protection or security control.
- **Maintainability.** Reuse `IconButton`, `showToast`, `Toast`, existing styles, shared i18n, and the
  renderer-info external-store pattern. Keep DOM adaptation in the two small new modules and avoid
  unrelated refactors.
- **Reviewability.** The diff, focused Node/Vitest suites, real-browser desktop/mobile evidence, and
  `npx pnpm check` must independently demonstrate every acceptance criterion. Do not claim native
  browser behavior from jsdom or a screenshot alone.

## 6. Out of scope

- Pointer lock, mouse capture, raw mouse input, or changing right-click into a game action.
- Screen Wake Lock, keyboard lock, kiosk mode, always-on-top behavior, or automatic fullscreen on load.
- Hiding, auto-hiding, restyling, or simplifying HUD chrome in fullscreen.
- Repurposing, renaming, or changing the behavior/icon of camera reset, zoom, or Wave.
- Global app/document context-menu suppression, copy/paste prevention, or touch-callout suppression.
- Legacy prefixed fullscreen APIs, polyfills, or broad cross-browser compatibility rewrites.
- Physical mobile-device procurement/certification; only available real-browser evidence is required.
- Pointer/touch movement controls, gamepad support, or new gameplay commands.
- TASK-014 post-processing, renderer tiers, DPR, performance retuning, or graphics configuration.
- TASK-016 models, textures, animations, asset fidelity, licensing, or asset manifests.
- Worker/Durable Object, protocol, Supabase, migration, RLS, deployment, CI, or Compose changes.
- New dependencies, React component-test framework, jsdom/happy-dom, or browser E2E framework.

## 7. Affected modules and files

### New files

| Path                                                 | Purpose                                                                                                                              |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `apps/web/src/game/systems/sceneContextMenu.ts`      | Pure scene/editable-target predicate and narrow `contextmenu` event adapter.                                                         |
| `apps/web/src/game/systems/sceneContextMenu.test.ts` | Node/Vitest coverage for prevented scene events and untouched HUD/input/panel events.                                                |
| `apps/web/src/ui/hud/useFullscreen.ts`               | Standard Fullscreen API adapter, typed operation result, stable external snapshot, and `useSyncExternalStore` hook.                  |
| `apps/web/src/ui/hud/useFullscreen.test.ts`          | Typed-fake coverage for enter, exit, external `Esc` event, unsupported/rejected requests, listener cleanup, and repeated activation. |
| `docs/reviews/TASK-015/evidence.md`                  | Implementer-recorded commands, exact results, browser/OS/viewport details, accessibility checks, measurements, and limitations.      |
| `docs/reviews/TASK-015/*.png`                        | The specifically named desktop/mobile evidence captures listed in TS-06 through TS-08.                                               |

### Modified files

| Path                                      | Change                                                                                                         |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `apps/web/src/App.tsx`                    | Delegate `contextmenu` through the scene-target predicate without altering scene/HUD composition.              |
| `apps/web/src/ui/hud/ZoomControls.tsx`    | Add the dedicated fullscreen `IconButton`, dynamic icon/name, hook call, and existing-toast failure handling.  |
| `packages/game-config/src/i18n.ts`        | Add the three approved keys to Spanish and English beside existing `hud.*` labels.                             |
| `docs/game/controls.md`                   | Document scene-only right-click behavior, fullscreen keyboard/`Esc` behavior, accessibility, and new labels.   |
| `docs/game/hud.md`                        | Add the fullscreen control to the zoom stack and document state/failure/HUD-visible behavior.                  |
| `docs/game/content-voice.md`              | Record the new control/failure terminology without duplicating the dictionary as a source of truth.            |
| `docs/technical/rendering-performance.md` | Add the fullscreen-resize ownership note and manual verification expectations.                                 |
| `docs/technical/testing.md`               | Add the two suites, focused commands, browser evidence requirements, and actual dated results after execution. |
| `docs/tasks/TASK-015.md`                  | Orchestrator-only status/spec/docs/evidence/review updates; not an Implementer scratch file.                   |

### Explicitly untouched

| Path / area                                                                              | Reason                                                                                     |
| ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `apps/web/src/game/GameCanvas.tsx`                                                       | Existing R3F canvas sizing and click/double-click input already satisfy the task.          |
| `apps/web/src/game/systems/CameraRig.tsx`                                                | Its canvas `wheel` prevention and camera behavior are unrelated and must not regress.      |
| `apps/web/src/game/systems/useKeyboard.ts`                                               | Existing typing/panel/blur keyboard guards remain authoritative.                           |
| `apps/web/src/ui/hud/ChatDock.tsx`                                                       | Chat submission, text selection, and native context menus remain unchanged.                |
| `apps/web/src/ui/components/IconButton.tsx`                                              | Native button, dynamic label, and optional omitted `pressed` already support the design.   |
| `apps/web/src/state/useGameStore.ts`, `useRoomStore.ts`                                  | No persisted or second UI state; only the existing `showToast` action is consumed.         |
| `apps/web/src/styles/base.css`, `apps/web/src/styles/hud.css`                            | Existing fullscreen-independent sizing, focus ring, and 44 px target rules are sufficient. |
| `apps/web/vite.config.ts`, `apps/web/package.json`, `package.json`, `pnpm-lock.yaml`     | No test environment, dependency, script, or build change.                                  |
| `apps/api/**`, `apps/game-server/**`, `packages/game-types/**`, `packages/validation/**` | No server or wire contract change.                                                         |
| `supabase/**`                                                                            | No persistence, Auth, migration, or RLS change.                                            |
| `docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md`, `docs/art-direction.md`, `docs/reference/**`   | Canonical/reference sources are unchanged.                                                 |
| `compose.yaml`, `.github/**`, deployment configuration                                   | No infrastructure, CI, or deployment work.                                                 |

## 8. Data and API contracts

### 8.1 Context-menu browser contract

`sceneContextMenu.ts` exposes the following internal contracts; names are required so App and tests
share one predicate rather than duplicating selectors:

| Export                              | Contract                                                                                                                                                                                                                 |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `shouldSuppressContextMenu(target)` | Accepts `EventTarget \| null`; returns a boolean. True only for an element within `.scene-layer` and outside editable/HUD exclusions in FR-01. No side effects.                                                          |
| `handleSceneContextMenu(event)`     | Accepts the narrow React/native event shape needed for `target`, `preventDefault()`, and default-prevention inspection. Calls only `preventDefault()` when the predicate is true. No propagation or other event changes. |

The browser event is `contextmenu`; its default action is prevented only for matching scene targets.
The selectors and event type are an internal UI contract, not a network or shared-package contract.

### 8.2 Fullscreen browser and hook contract

The standard browser properties/methods are authoritative:

- `document.fullscreenEnabled`: false means the current document/context cannot use fullscreen.
- `document.fullscreenElement`: null means windowed; non-null means fullscreen. The UI derives its
  boolean solely from this value after synchronization.
- `document.documentElement.requestFullscreen()`: enters whole-app fullscreen and returns a Promise.
- `document.exitFullscreen()`: exits the document's current fullscreen state and returns a Promise.
- `fullscreenchange` on `document`: the sole external-change notification used by the hook. No
  `webkit*` member, keyboard lock, polling, or fullscreen option is part of the contract.

`useFullscreen.ts` exposes `useFullscreen()` returning:

| Field              | Type / meaning                                                                                                                                         |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `isFullscreen`     | Stable boolean snapshot from `fullscreenchange` synchronization; never an optimistic request flag.                                                     |
| `toggleFullscreen` | `() => Promise<'entered' \| 'exited' \| 'unavailable'>`; catches all API failures. Repeated activation during one pending operation shares its result. |

`ZoomControls` shows `hud.fullscreenUnavailable` only for `'unavailable'`; `'entered'` and `'exited'`
need no success toast. The browser event, not the returned verb, controls subsequent rendering.

### 8.3 Existing runtime contracts

- `IconButton.label` supplies `aria-label`; `pressed` is deliberately omitted for this action-label
  pattern. Children are decorative icons with `aria-hidden="true"`.
- `useGameStore.showToast(message)` and `Toast`'s existing polite status region are reused unchanged.
- The persisted `the-simsis-preferences` schema/version and all Zustand state shapes remain unchanged.
- Protocol version, `packages/game-types` messages, validation schemas, HTTP routes, WebSocket
  cadence/payloads, room admission, positions, economy, inventory, ownership, and rewards are unchanged.
- Supabase schemas, migrations, RLS, environment variables, and deployment configuration are unchanged.

## 9. Security considerations

- The feature adds no server authority boundary. Positions, economy, inventory, ownership, rewards,
  and room admission remain server-authoritative and untouched; RLS remains required on every
  user-owned table but no table or policy changes here.
- No client input is sent to a server. The only new event data is a local DOM target used for ancestry
  checks; it is not serialized, logged, persisted, or trusted for game state.
- `requestFullscreen()` must be invoked directly from user activation without a preceding timer or
  awaited operation. Browser permission, iframe `allowfullscreen`, and Permissions Policy denials are
  expected failures and receive the same non-sensitive localized toast.
- Catch synchronous and asynchronous browser errors without exposing raw DOMException text in player
  copy or creating an unhandled rejection. Do not log credentials, URLs with tokens, or environment
  values in evidence.
- Do not change iframe attributes, Permissions Policy, CSP, CORS, or deployment headers to force
  fullscreen availability.
- Context-menu suppression is not a security feature and must not be described as preventing copying
  or protecting assets. HUD/panel native copy/paste remains available.
- No secrets, provider credentials, paid services, new dependencies, or privileged browser APIs beyond
  standard fullscreen are introduced.

## 10. Free-tier and deployment impact

| Area                               | Task use                                          | Free-tier / deployment impact                                   | Guardrail                                                           |
| ---------------------------------- | ------------------------------------------------- | --------------------------------------------------------------- | ------------------------------------------------------------------- |
| Web/Vite/React                     | Local DOM events, one HUD button, one local hook  | No hosting, bundle-service, provider, or paid dependency change | Use installed React/lucide and browser APIs; run existing web build |
| Three.js/React Three Fiber         | Existing automatic canvas resize only             | No new asset, renderer tier, GPU service, or CDN usage          | No WebGL recreation, polling, DPR, or effects changes               |
| Cloudflare Workers/Durable Objects | None                                              | No requests, WebSocket messages, storage, CPU, or quota change  | Keep `apps/api` and `apps/game-server` untouched                    |
| Supabase                           | None                                              | No database/Auth usage, migration, RLS, or free-tier change     | Keep `supabase/**` and credentials untouched                        |
| Local Node/Podman/browser          | Existing Vitest, quality gate, and manual browser | Local CPU only; no paid runner/service                          | No Compose/CI changes; report actual local evidence                 |
| Deployment                         | None                                              | No deployment or provider-limit assumption                      | Do not deploy or alter headers/iframe policy for this task          |

## 11. Acceptance criteria (testable)

- [ ] **AC-01 — Scene menu is suppressed.** In a real browser, right-clicking the canvas and a
      presentational scene descendant produces no native context menu; focused unit coverage shows a
      cancelable matching `contextmenu` becomes `defaultPrevented === true` and no propagation method
      is called.
- [ ] **AC-02 — Native menus and existing input survive outside the scene.** Unit and browser checks
      show `defaultPrevented === false` for chat input/transcript, editable content, panels, and HUD
      controls. Native copy/paste menu invocation still works, and wheel zoom, WASD/arrows, chat
      submit, click-to-move, double-click run, and camera reset behave as before.
- [ ] **AC-03 — A separate real fullscreen toggle exists.** The new button follows camera reset and
      uses `Maximize2`/`Minimize2`; activation calls the standard root-element request/exit methods.
      The existing `Maximize` + `hud.resetView` button still only resets the camera.
- [ ] **AC-04 — State follows browser events, including `Esc`.** Enter and button-exit update only
      after actual fullscreen state synchronization. A browser-initiated `Esc` exit dispatches
      `fullscreenchange`, clears `isFullscreen`, and restores the enter icon and
      `hud.fullscreen` accessible name without polling or another click.
- [ ] **AC-05 — Fullscreen keeps the HUD and resize correct.** On desktop enter,
      `document.documentElement` is the fullscreen element; after button-exit and external-`Esc` exit,
      `document.fullscreenElement` is null. HUD/toast remain visible and usable, no horizontal overflow
      appears, the canvas CSS/backing dimensions track each new viewport under the existing DPR cap,
      and a post-transition ground click maps to the intended scene location without blur or WebGL
      recreation.
- [ ] **AC-06 — Unsupported and rejected requests are graceful.** With `fullscreenEnabled === false`,
      absent methods, synchronous throw, and asynchronous rejection, the app does not crash or emit an
      unhandled rejection, shows exactly one localized `hud.fullscreenUnavailable` toast per actual
      attempt, retains browser-derived icon/label state, and performs no automatic retry. Repeated
      activation during a pending request creates neither a second request nor duplicate toast.
- [ ] **AC-07 — Keyboard and accessible presentation pass.** The control is a native `IconButton`,
      has a 44 × 44 CSS-pixel minimum target and visible 3 px focus ring, activates with Enter and
      Space, has decorative icons, and uses the dynamic `aria-label` pattern with no `aria-pressed`.
      Spanish and English names match FR-14, and the failure toast uses the existing polite status
      region. No custom keyboard handler or new animation is introduced.
- [ ] **AC-08 — i18n is complete and exact.** Spanish remains default and contains all three keys;
      English contains the same keys with the exact FR-14 values. Type checking and focused locale
      assertions pass, with no hardcoded fullscreen/user-facing copy in `ZoomControls`.
- [ ] **AC-09 — Architecture, performance, and cost boundaries hold.** Diff inspection shows no
      fullscreen field in Zustand/persistence, no second UI store, no per-frame React/DOM work, no new
      socket/HTTP/database contract, no new dependency, no `webkit*` path, and no rendering,
      post-processing, asset, server, Supabase, CI, Compose, or deployment change.
- [ ] **AC-10 — Context-menu unit suite is meaningful.** `sceneContextMenu.test.ts` covers a direct
      canvas target, a nested scene descendant, null/non-element targets, chat/input/editable targets,
      panel/HUD targets, and the no-propagation/no-other-event contract using the existing Node/Vitest
      environment without adding jsdom.
- [ ] **AC-11 — Fullscreen unit suite covers the state machine.** `useFullscreen.test.ts` proves
      initial/windowed state, enter, exit, external `Esc` via event, unsupported/disabled API, missing
      methods, sync/async rejection, non-optimistic state, repeated pending activation, actual-state
      re-synchronization, subscriber notification, and last-unsubscribe listener cleanup using typed
      fakes and deterministic Promises.
- [ ] **AC-12 — Desktop and mobile-viewport evidence is complete.**
      `docs/reviews/TASK-015/evidence.md` records the exact browser/version, OS, commit, viewport,
      steps, observed results, DOM/accessibility values, canvas measurements, console result, and all
      screenshots/limitations required by TS-06 through TS-08. At 390 × 844 it records either the real
      enter/exit path or the unsupported-toast path; it does not present emulation as physical-device
      certification.
- [ ] **AC-13 — Focused and full quality gates pass.** The two focused Vitest commands in §12 pass,
      `npx pnpm check` exits 0 (format, docs, lint, typecheck, tests, build), and no test/lint/docs rule
      is weakened. Any unavailable manual browser capability is reported precisely rather than marked
      as a passing automated check.
- [ ] **AC-14 — Documentation impact is satisfied.** Every required §14 path is updated or explicitly
      verified unchanged, metadata reviewed dates reflect actual verification, `npx pnpm docs:check`
      and `npx pnpm format:check` pass, and the evidence/task records link the actual results without
      rewriting unrelated historical records.

## 12. Test scenarios

### TS-01 — Context-menu predicate and default prevention (unit)

1. Run `npx pnpm --filter @the-simsis/web exec vitest run src/game/systems/sceneContextMenu.test.ts`.
2. Use real cancelable `Event` objects where practical, or a narrow typed event fake whose
   `preventDefault()` changes `defaultPrevented`; model element ancestry with typed `closest` fakes.
   Do not add jsdom or change the Vitest environment.
3. Exercise the canvas, a nested scene descendant, null/non-element targets, chat input, transcript,
   contenteditable, native panel, HUD button, and an editable element artificially nested in the scene.
4. Expected: only scene non-editable targets become default-prevented; every editable/HUD/panel target
   remains false. `preventDefault` is called once for a match, and propagation/other mouse events are
   untouched.

### TS-02 — Fullscreen enter is event-driven (unit)

1. Run `npx pnpm --filter @the-simsis/web exec vitest run src/ui/hud/useFullscreen.test.ts`.
2. Install a typed fake document with `fullscreenEnabled === true`, null `fullscreenElement`, a
   controllable root `requestFullscreen()` Promise, and event-listener spies. Subscribe to the
   external snapshot.
3. Invoke toggle and assert no optimistic fullscreen snapshot before the fake browser sets its root as
   `fullscreenElement` and dispatches `fullscreenchange`; then resolve the request.
4. Expected: result is `'entered'`, one root request occurred, snapshot becomes true only from actual
   state/event synchronization, and subscribers are notified without per-frame work.

### TS-03 — Exit, external `Esc`, and listener lifecycle (unit)

1. Begin with the fake root in `fullscreenElement`; invoke toggle and model `exitFullscreen()` plus
   the browser event.
2. Separately enter, then simulate browser-owned `Esc` solely by setting `fullscreenElement = null`
   and dispatching `fullscreenchange`, without calling toggle.
3. Unsubscribe the last listener and dispatch another event.
4. Expected: button exit returns `'exited'`; both external and requested exits clear the snapshot and
   update consumers; no application `Esc` handler exists; document listener registration/removal is
   balanced and no post-unsubscribe notification occurs.

### TS-04 — Unsupported, rejected, and repeated activation (unit)

1. Cover `fullscreenEnabled === false`, missing request method, missing exit method, synchronous throw,
   and Promise rejection for enter and exit.
2. Assert the typed result and snapshot after each path; model the component's one-toast mapping for
   `'unavailable'` without requiring React DOM.
3. Hold one request pending, invoke toggle repeatedly, then reject/resolve it and perform a fresh
   activation after actual state changes.
4. Expected: no thrown/unhandled error, no optimistic state, one typed failure per actual operation,
   one in-flight API request, no duplicate toast mapping, no automatic retry, and subsequent toggles
   use the latest `fullscreenElement`.

### TS-05 — Locale and static accessibility contract

1. Assert all three FR-14 keys and exact values in both `translations.es` and `translations.en` from a
   focused existing-convention unit suite (the fullscreen suite may own these assertions).
2. Inspect `ZoomControls` and `IconButton`: native button, i18n `label`, decorative `Maximize2` or
   `Minimize2`, omitted `pressed`, and preserved reset button.
3. Expected: `MessageKey`/English record type checking passes, no hardcoded label/toast exists, and
   the action-label pattern is unambiguous.

### TS-06 — Manual desktop scene and input regression

1. At 1440 × 900 in a real browser, load the normal play view in Spanish with the console open and
   clean. Record browser/version, OS, commit, URL (without tokens), and graphics tier.
2. Right-click the canvas and a visible scene overlay. Then right-click selected chat transcript text,
   the chat composer containing text, an open native panel, and a HUD button; invoke the native menu
   and verify ordinary copy/paste behavior in the composer.
3. Exercise wheel zoom, WASD/arrow movement, click-to-move, double-click run, chat Enter submit,
   camera reset, and panel open/close. Confirm none was changed by the event guard.
4. Capture `contextmenu-hud.png` with the native menu visibly open over chat or a panel. For the
   scene's absent menu, record the exact observed negative result in `evidence.md`; do not pretend a
   screenshot alone proves an absent transient menu.
5. Expected: native menu appears only outside the scene; all prior input behavior works and no new
   console error occurs.

### TS-07 — Manual desktop fullscreen, accessibility, locale, and resize

1. At 1440 × 900, Tab to the new button. Record its computed bounding box (at least 44 × 44), computed
   focus outline, `aria-label="Pantalla completa"`, and absence of `aria-pressed`. Capture
   `desktop-windowed-focus.png` with the focus ring visible.
2. Activate with keyboard Enter. Record `document.fullscreenElement === document.documentElement`,
   the exit accessible name/icon, viewport dimensions, canvas `getBoundingClientRect()` width/height,
   and canvas backing width/height before and after transition. Capture `desktop-fullscreen.png`
   showing the HUD still visible.
3. While fullscreen, open/close a panel and its toast-capable action as available, click a known
   ground location, and verify the avatar path starts at the intended position. Activate the button
   with Space to exit and verify restoration.
4. Enter again and press the browser's `Esc`; do not click the button. Record the event-driven label
   and icon change and the restored canvas dimensions. Capture `desktop-restored.png`.
5. Switch to English and repeat enough of the enter/exit flow to record `Enter fullscreen` and `Exit
fullscreen`; return to Spanish. Capture `desktop-english.png` with one English state visible.
6. Expected: native keyboard operation, textual accessible state, visible HUD/toast/dialog, sharp and
   correctly aligned scene on every transition, unchanged DPR tier, no extra WebGL context, and no
   console errors. Include all raw before/after measurements in `evidence.md`.

### TS-08 — Manual 390 × 844 viewport and unsupported limitation

1. Set a real browser viewport to 390 × 844 and load normal play. Verify no horizontal overflow,
   reachable zoom/reset/fullscreen controls, 44 × 44 targets, legible HUD, and chat/panel context-menu
   behavior where right-click emulation is available. Capture `mobile-windowed.png`.
2. Activate fullscreen through the button and exit once with the button and once with browser `Esc`
   where the browser supports those paths. Record the same root state and canvas measurements as
   TS-07; capture `mobile-fullscreen.png` and `mobile-restored.png`.
3. If this browser/context reports fullscreen unsupported, do not fabricate the previous step: record
   `document.fullscreenEnabled`, the absent/present methods, the single Spanish toast, unchanged
   accessible state, and capture `mobile-unavailable-toast.png` instead. Unit tests already cover
   forced rejection; a real rejection may additionally be recorded if naturally reproducible.
4. Identify the run explicitly as desktop-browser viewport emulation unless a physical device was
   actually used. Record any untested physical iOS/Android support as a limitation.
5. Expected: usable responsive HUD and either correct resize/state behavior or the specified graceful
   fallback, with no crash or misleading success.

### TS-09 — Full quality and documentation verification

1. Run the two focused commands from TS-01/TS-02, then `npx pnpm check`.
2. Run `npx pnpm docs:check` and `npx pnpm format:check` explicitly for evidence even though the full
   gate includes them.
3. Review the actual diff against §6/§7/§9/§10 and verify every §14 document and link.
4. Expected: all executed commands exit 0; evidence contains exact results/counts from output, not
   assumed totals. No container cold-start or network smoke is required because container, protocol,
   server, and database code are untouched; any browser/manual blocker is stated exactly.

## 13. Open questions and assumptions

### Open questions

None. The specification is decision-complete and **READY for implementation**.

Resolved decisions:

- Add a dedicated fullscreen button; preserve camera reset unchanged.
- Request fullscreen on `document.documentElement`; keep the HUD visible.
- Use dynamic localized accessible names rather than `aria-pressed`.
- Use an enabled button with inert failed request plus one existing localized toast for unsupported or
  rejected fullscreen; do not disable it or silently pretend success.
- Support the standard modern Fullscreen API only; no prefixed legacy branch.

### Assumptions

- The normal browser target exposes `contextmenu` as a cancelable bubbling event and standard
  fullscreen as Promise-based methods. Deviations are handled by the unsupported/rejected path.
- Existing R3F resize handling responds to the root document's fullscreen viewport change. TS-07/TS-08
  must verify this rather than infer it; a failure is a task defect, not permission to add polling or
  alter graphics configuration.
- Native browser `Esc` remains available and emits `fullscreenchange`. The app does not intercept it;
  browser/OS-specific behavior is recorded in manual evidence.
- The available Node 24 runtime supports the current Vitest suites and lightweight `Event`/typed-fake
  testing. No DOM package is needed or approved.
- A Chromium/browser capable of manual desktop and mobile-viewport checks is available locally. If a
  native fullscreen or context-menu check cannot run, the Implementer records the precise blocker and
  does not claim that criterion passed.
- Existing scene/HUD sibling composition remains unchanged. The editable/HUD exclusions are defensive
  and do not authorize moving interactive controls into the presentational scene layer.

### Risks and mitigations

| Risk                                                                         | Mitigation                                                                                                                                         |
| ---------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| **FS-01 — Overbroad suppression breaks copy/paste or HUD menus.**            | Structural scene predicate plus explicit editable/HUD exclusions, negative unit cases, and TS-06 native-menu checks.                               |
| **FS-02 — Optimistic UI lies after rejection or external `Esc`.**            | `fullscreenElement` is the sole source, `fullscreenchange` drives a stable external snapshot, and TS-02/TS-03/TS-04 cover event/rejection paths.   |
| **FS-03 — Rapid activation creates competing requests or duplicate toasts.** | Share one in-flight operation, re-read actual state after settlement, and test repeated pending activation.                                        |
| **FS-04 — Fullscreen resize blurs the scene or breaks click coordinates.**   | Request the root element, retain existing R3F sizing, record CSS/backing dimensions, and test ground clicks after each transition.                 |
| **FS-05 — Test plan assumes unavailable jsdom or browser APIs.**             | Keep Node/Vitest with typed fakes for state/event logic and real-browser evidence for native behavior; add no dependency.                          |
| **FS-06 — Mobile emulation is misreported as device support.**               | Record browser/context and `fullscreenEnabled`, use the toast path when necessary, and label all emulation/physical-device limitations explicitly. |
| **FS-07 — A second fullscreen error path duplicates feedback.**              | Handle failure once through the caught Promise result and existing `showToast`; do not add a `fullscreenerror` toast listener.                     |

## 14. Documentation impact

- **Documentation required:** yes.
- **Reason:** TASK-015 changes documented player controls, HUD anatomy/copy, accessibility behavior,
  browser resize expectations, and the test matrix. Existing controls/HUD documents enumerate the zoom
  stack but no fullscreen control, and the rendering/testing manuals need the verified resize and new
  unit/manual evidence paths.
- **Game Codex:**
  - `docs/game/controls.md` — **update.** Add scene-only right-click behavior and the separate
    fullscreen control; document keyboard Enter/Space, browser `Esc`, dynamic accessible labels,
    unsupported-context toast, and unchanged chat/panel native menus. Add TASK-015 to `Related spec`
    and relevant new source paths to `Related code`; update `Last reviewed` only after verification.
  - `docs/game/hud.md` — **update.** Add fullscreen to the right zoom stack, distinguish
    `Maximize2`/`Minimize2` from camera reset's `Maximize`, and describe visible HUD, event-driven
    state, toast fallback, resize, and 44 px/focus behavior. Update related spec/code metadata after
    verification.
  - `docs/game/content-voice.md` — **update.** Add the approved fullscreen/exit/unavailable
    terminology to the relevant HUD-copy guidance and link `packages/game-config/src/i18n.ts` as the
    dictionary source; do not create a competing translation source. Update related spec metadata and
    reviewed date after checking both locales.
  - `docs/game/systems.md` — **verify; no update expected.** These are browser-chrome/HUD controls,
    not gameplay systems, economy, room, or world behavior. Record the verification in
    `docs/reviews/TASK-015/evidence.md`; edit only if an existing statement directly contradicts the
    implemented behavior.
- **Engineering Manual:**
  - `docs/technical/rendering-performance.md` — **update.** Add a concise fullscreen-resize note:
    root-element fullscreen retains the DOM HUD, R3F owns resize, existing DPR/tier values do not
    change, no per-frame React or polling is added, and CSS/backing dimensions plus click alignment
    are manually checked on enter/exit. Link TASK-015 and its evidence; make no new FPS claim.
  - `docs/technical/testing.md` — **update.** Add
    `apps/web/src/game/systems/sceneContextMenu.test.ts` and
    `apps/web/src/ui/hud/useFullscreen.test.ts`, their focused commands and typed-fake/Node approach,
    and the TS-06 through TS-08 desktop/mobile manual evidence requirements. Update current-suite
    counts only from actual dated output and add TASK-015 to related specs/code.
  - `docs/technical/architecture.md` — **verify; no update expected.** No runtime boundary,
    network, persistence, or state-store architecture changes. Record that verification; do not
    duplicate the canonical handbook.
- **ADRs:** `none` — this is a reversible, local UX implementation using existing React/DOM patterns;
  it changes no stack, provider, cost, security, persistence, deployment, multiplayer, or durable
  architectural decision. Keep `docs/adr/README.md` and existing ADRs unchanged.
- **Templates/governance:** `none` — `docs/templates/spec.md`,
  `docs/technical/documentation.md`, `AGENTS.md`, and `.opencode/agents/*.md` already cover this
  work; no process, ownership, or artifact-shape change is approved.
- **Root/project docs:** `none` — `README.md` setup/gameplay summary needs no change for this small HUD
  fix; `THIRD_PARTY_NOTICES.md` is unchanged because no asset/dependency is added;
  `docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md`, `docs/art-direction.md`, `docs/README.md`, and
  `docs/game/README.md`/`docs/technical/README.md` indexes remain accurate because no document is
  created or removed.
- **Historical records:**
  - `docs/specs/TASK-015-fullscreen-and-contextmenu.md` — **create with this specification.** It is
    the in-flight scope/acceptance record; later code and current docs become source of truth after
    completion.
  - `docs/tasks/TASK-015.md` — **Orchestrator updates** status, spec link, documentation-impact
    completion, implementation/review status, evidence links, and any real blocker. The Implementer
    supplies results but does not rewrite history or self-approve review.
  - `docs/reviews/TASK-015/evidence.md` — **Implementer creates** with exact focused/full-gate command
    results, source diff/compliance notes, desktop/mobile steps, raw DOM/canvas/accessibility values,
    browser/version/OS/commit/viewports, screenshots, documentation verification, and limitations.
  - `docs/reviews/TASK-015/desktop-windowed-focus.png`,
    `docs/reviews/TASK-015/desktop-fullscreen.png`,
    `docs/reviews/TASK-015/desktop-restored.png`,
    `docs/reviews/TASK-015/desktop-english.png`,
    `docs/reviews/TASK-015/contextmenu-hud.png`, and
    `docs/reviews/TASK-015/mobile-windowed.png` — **required captures** as described in TS-06/TS-07/TS-08.
  - `docs/reviews/TASK-015/mobile-fullscreen.png` and
    `docs/reviews/TASK-015/mobile-restored.png` — **required when the real browser supports the mobile-
    viewport enter/exit path**; otherwise `docs/reviews/TASK-015/mobile-unavailable-toast.png` is the
    required fallback capture, with the unsupported context recorded rather than claimed as success.
  - Existing `docs/tasks/**`, `docs/specs/**`, and `docs/reviews/**` records — **unchanged** except the
    TASK-015 records named above.
- **Validation:** run `npx pnpm docs:check`, `npx pnpm format:check`, and the complete `npx pnpm check`.
  Manually verify changed metadata paths and Markdown links/fragments, both locale dictionaries,
  controls-versus-HUD terminology, the fullscreen-resize note, test counts against real output, and
  all required evidence files. The Reviewer independently checks every listed document and confirms
  that no unrelated historical, canonical, template/governance, ADR, root, or index file changed.
