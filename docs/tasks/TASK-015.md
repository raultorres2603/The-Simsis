# TASK-015: Suppress the browser context menu and make the HUD button enter real fullscreen

## Status

implementing — spec READY (approved by Orchestrator 2026-12-07); Implementer dispatched on
`feature/fullscreen-and-contextmenu`

## Goal

Two play-session UX fixes the user asked for:

1. Right-clicking the game view opens the browser context menu, which interrupts play. Suppress it
   over the 3D scene layer only (never over text inputs, the chat field, or panels where users copy).
2. The HUD has a "reset camera" button rendered with a `Maximize` icon (`ZoomControls.tsx`), but there
   is no real fullscreen control. Add a button that enters the browser/OS fullscreen state
   (Fullscreen API) so the game plays on the whole device screen.

## Scope

- A context-menu guard scoped to the `scene-layer` / canvas element, active during play.
- A real Fullscreen API toggle in the HUD (enter/exit, reflect state via `fullscreenchange`), with
  keyboard focus, `aria-label`, reduced-motion-safe behavior, and a graceful fallback where
  fullscreen is unsupported or blocked.
- New i18n keys in `@the-simsis/game-config` for the button label and any toast; Spanish default,
  English complete.
- Tests for the context-menu guard and the fullscreen state hook; evidence for manual UI checks.

### Current code facts (from Orchestrator reading)

- No `contextmenu` / `preventDefault` and no Fullscreen API usage exist in `apps/**` today.
- `apps/web/src/ui/hud/ZoomControls.tsx` renders `Maximize` mapped to `resetCamera` (label
  `hud.resetView`). This button is camera reset, not fullscreen; the task adds a distinct fullscreen
  control rather than silently overloading reset.
- `apps/web/src/App.tsx` mounts the scene under `.scene-layer` (`aria-hidden`), the HUD under `Hud`.
- i18n keys live in `packages/game-config/src/i18n.ts` (e.g. `hud.zoomIn`, `hud.resetView`).

## Out of scope

- Screen Wake Lock, pointer lock, or kiosk mode (optional improvements the Specifier may note).
- Any change to the post-processing pipeline (TASK-014) or to asset fidelity (TASK-016).
- Global `contextmenu` suppression app-wide.

## Constraints

- Keep the fixed stack; no new dependencies.
- Do not break click-to-move, chat, or the existing keyboard/input handling in
  `CameraRig.tsx`, `useKeyboard.ts`, `ChatDock.tsx`.
- Accessibility: native buttons, visible focus, 44px touch targets, text label via `aria-label`.
- HUD chrome must stay legible in fullscreen; the scene canvas must resize correctly on enter/exit.
- All artifacts in English; user-facing strings through `MessageKey`-checked i18n.
- Branch `feature/fullscreen-and-contextmenu` cut from `main`.

## Dependencies

- None. Independent of TASK-014 and TASK-016.

## Spec

`docs/specs/TASK-015-fullscreen-and-contextmenu.md` — **READY**, 14 acceptance criteria, no open
questions. Key decisions locked in the spec: dedicated button added after camera reset (`Maximize2` /
`Minimize2`), whole-document fullscreen via `document.documentElement.requestFullscreen()` with no
legacy prefixes, state derived only from `fullscreenElement` + `fullscreenchange`
(`useSyncExternalStore`, rendererInfo pattern, not in the persisted store), one localized
`hud.fullscreenUnavailable` toast on unsupported/rejected paths, Node/Vitest typed-fake suites
without jsdom.

## Documentation impact

- Required: yes
- Spec section: `docs/specs/TASK-015-fullscreen-and-contextmenu.md` §14
- Required updates (from §14): `docs/game/controls.md`, `docs/game/hud.md`,
  `docs/game/content-voice.md`, `docs/technical/rendering-performance.md`, `docs/technical/testing.md`
- Verify-only (record result in evidence): `docs/game/systems.md`, `docs/technical/architecture.md`
- Not changed (with reason in §14): ADRs, templates/governance, root docs, indexes, canonical
  handbook, art direction; evidence + named screenshots under `docs/reviews/TASK-015/`
  (`evidence.md`, `desktop-windowed-focus.png`, `desktop-fullscreen.png`, `desktop-restored.png`,
  `desktop-english.png`, `contextmenu-hud.png`, `mobile-windowed.png`, plus
  `mobile-fullscreen.png`/`mobile-restored.png` or fallback `mobile-unavailable-toast.png`)
- Docs updated/verified: pending implementation
- Evidence: pending (`npx pnpm docs:check`, `npx pnpm format:check`, full `npx pnpm check`)
- Reviewer result: pending

## Implementation

In progress by the Implementer on branch `feature/fullscreen-and-contextmenu` (cut from `main` at
`93ef9da`). Expected new files: `apps/web/src/game/systems/sceneContextMenu.ts(.test.ts)`,
`apps/web/src/ui/hud/useFullscreen.ts(.test.ts)`; modified: `App.tsx`, `ZoomControls.tsx`,
`packages/game-config/src/i18n.ts`, plus the §14 docs. Evidence: `docs/reviews/TASK-015/`.

## Review

Pending.

## Verification

- Right-click over the scene does not open the browser menu; right-click over chat text and panels
  still allows normal copy/context behavior.
- Fullscreen button enters and exits device fullscreen; the icon and `aria-label` reflect state;
  canvas resizes without blurring; `Esc` exits and the button updates.
- `npx pnpm check` green; manual desktop + mobile viewport runs recorded in
  `docs/reviews/TASK-015/evidence.md`.

## Open questions / blockers

- Resolved with the user on 2026-12-07: **(a) add a dedicated fullscreen button** and keep "Centrar
  cámara" as camera reset. Fullscreen keeps the HUD visible (default; revisit only if the user asks).
- Remaining: none blocking.
