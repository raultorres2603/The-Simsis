# TASK-015: Suppress the browser context menu and make the HUD button enter real fullscreen

## Status

approved — final review APPROVED 2026-12-07 (round 2). PR open:
https://github.com/raultorres2603/The-Simsis/pull/2 (base `main`). Branch
`feature/fullscreen-and-contextmenu` (`381fd3c..0439d1a`) pushed. **CI blocked by a platform-wide
GitHub Actions outage** (major_outage at PR creation; no runs queue even after close/reopen);
GitGuardian passed; local gate green (`pnpm check` exit 0 clean worktree + shared checkout). A
scheduled re-check will update the PR when Actions recovers. Merge is the user's call.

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
- Docs updated/verified: done in-branch — `docs/game/controls.md`, `docs/game/hud.md`,
  `docs/game/content-voice.md`, `docs/technical/rendering-performance.md`, `docs/technical/testing.md`
  (table repair `3960922`); verify-only `docs/game/systems.md` and `docs/technical/architecture.md`
  recorded unchanged in evidence
- Evidence: `pnpm docs:check` OK (86 docs, 639 internal links, 0 warnings); `pnpm format:check` clean;
  clean-worktree `pnpm check` exit 0; re-review re-confirmed both at branch tip
- Reviewer result: **approved** (round 2)

## Implementation

Complete per spec (Implementer report, 2026-12-07): new `sceneContextMenu.ts(.test.ts)` and
`useFullscreen.ts(.test.ts)`; modified `App.tsx`, `ZoomControls.tsx`, `i18n.ts` (exactly the three
FR-14 keys); §14 docs updated. 14 + 15 focused tests pass; full suite 290 tests; lint/typecheck/build
pass; clean-worktree `pnpm check` exit 0. Shared-checkout gate was blocked only by untracked
`docs/tasks/TASK-016.md` formatting (since fixed repo-side). Browser evidence: 8 PNGs +
`docs/reviews/TASK-015/evidence.md`; environmental limitations recorded honestly (software renderer,
CDP-injected Esc, mobile emulation, native-menu capture). No store/network/dependency changes.
Commits: `f5f3405` (feat), `a8719fb`, `eea4aa0`, `28a006f` (evidence records).

## Review

Round 1 (2026-12-07): **CHANGES_REQUESTED** — single Medium finding, merged table rows at
`docs/technical/testing.md:198`; all other ACs pass. Fixed operationally in commit `3960922`
(+2/-1, docs only, prettier + docs:check verified).
Round 2 (2026-12-07): **APPROVED** — Reviewer independently verified the fix (single file, rows match
`main`), re-ran focused tests (29/29) and `docs:check`/`format:check`, and confirmed all 14 ACs pass
with documentation accuracy complete. Residual (non-defect) evidence limits: SwiftShader software
renderer (no FPS claims), 390×844 emulated rather than physical mobile, native-menu screenshot
surface limitation, CDP-injected `Esc`, fullscreen re-entry needed fresh automation sessions.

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
