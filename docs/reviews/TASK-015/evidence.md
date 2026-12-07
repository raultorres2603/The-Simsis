# TASK-015 — Implementation evidence

> **Status:** living
> **Owner:** engineering
> **Last reviewed:** 2026-12-07
> **Source of truth:** `docs/specs/TASK-015-fullscreen-and-contextmenu.md`
> **Related spec:** `docs/specs/TASK-015-fullscreen-and-contextmenu.md`
> **Related code:** `apps/web/src/App.tsx`, `apps/web/src/game/systems/sceneContextMenu.ts`, `apps/web/src/ui/hud/ZoomControls.tsx`, `apps/web/src/ui/hud/useFullscreen.ts`, `packages/game-config/src/i18n.ts`

## 1. Result

TASK-015 is implemented on `feature/fullscreen-and-contextmenu` (cut from `main` at `93ef9da`;
spec/task commit `381fd3c`). The play view suppresses the browser context menu only over
`.scene-layer`; chat, the composer, native panels, and HUD controls keep the browser default. A
separate HUD `IconButton` toggles whole-document fullscreen through the standard unprefixed API, and
its icon and localized action label follow `document.fullscreenElement` through `fullscreenchange`.
Unsupported and rejected requests are inert and show one existing polite toast.

The two focused suites pass, all individual quality gates pass, and the browser matrix below was
observed in headed Chromium. The committed branch gate was also run in a clean worktree that excludes
the other concurrent workstream's untracked files: `pnpm check` exits 0 there. In the shared working
checkout, the same gate stops only on the unrelated untracked `docs/tasks/TASK-016.md`; see §9.

## 2. Environment

| Item               | Value                                                                                            |
| ------------------ | ------------------------------------------------------------------------------------------------ |
| Browser            | Chrome for Testing / Chromium 159.0.8154.6 (Playwright `chromium-1255` binary)                   |
| OS / session       | Linux (Bazzite), X11/XWayland `DISPLAY=:0`; the desktop output was blank/locked during the run   |
| Screen             | 1920 × 1080                                                                                      |
| Renderer           | `ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)`   |
| Desktop windowed   | 1440 × 900 CSS via CDP device metrics; real window content 1408 × 658 after metrics were cleared |
| Desktop fullscreen | 1920 × 967 CSS (browser fullscreen viewport)                                                     |
| Mobile viewport    | 390 × 844 CSS via CDP device emulation (`mobile: true`), DPR 1                                   |
| App URL            | `http://127.0.0.1:5173/` (Vite dev server; no tokens or credentials in the URL)                  |
| Commit             | `f5f3405` — implementation commit; this evidence file is part of it                              |
| Locales            | Spanish default; English checked and then restored to Spanish                                    |

The renderer is SwiftShader software rendering, so this run makes no GPU/FPS claim. The desktop
screen was blank/locked; page screenshots come from `Page.captureScreenshot`, not the desktop.

## 3. Commands and exact results

`npx pnpm` returned no output and hung in this environment (the wrapper was killed after 120 s). Per
the task fallback instruction, the repository-local `~/.local/share/pnpm/bin/pnpm` (12.26.0) was used
for the commands below.

### Focused suites

```text
$ pnpm --filter @the-simsis/web exec vitest run src/game/systems/sceneContextMenu.test.ts

 RUN  v5.1.2 /var/home/raultorraco/Documents/Projects/The Simsis/apps/web

 Test Files  1 passed (1)
      Tests  14 passed (14)
   Start at  20:32:04
   Duration  134ms (transform 63%, import 18%, tests 12%, worker 7%)
```

```text
$ pnpm --filter @the-simsis/web exec vitest run src/ui/hud/useFullscreen.test.ts

 RUN  v5.1.2 /var/home/raultorraco/Documents/Projects/The Simsis/apps/web

 Test Files  1 passed (1)
      Tests  15 passed (15)
   Start at  20:32:05
   Duration  156ms (import 36%, transform 33%, tests 26%, worker 4%)
```

### Full test run

```text
$ pnpm test
...
@the-simsis/validation:test: Test Files  1 passed (1)
@the-simsis/validation:test:      Tests  21 passed (21)
@the-simsis/game-config:test: Test Files  7 passed (7)
@the-simsis/game-config:test:      Tests  77 passed (77)
@the-simsis/web:test: Test Files  17 passed (17)
@the-simsis/web:test:      Tests  192 passed (192)
 Tasks:    3 successful, 3 total
```

Web 192 + game-config 77 + validation 21 = 290 tests.

### Individual gates

| Command             | Result                                                                                                                                                                   |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `pnpm lint`         | Exit 0 (ESLint, no findings)                                                                                                                                             |
| `pnpm typecheck`    | 6 successful, 6 total (including `@the-simsis/web` `tsc --noEmit`)                                                                                                       |
| `pnpm build`        | 3 successful, 3 total; web `index-DMXw_Vf0.js` 1,756.22 kB / 492.10 kB gzip                                                                                              |
| `pnpm docs:check`   | `docs:check: OK (86 docs, 639 internal links, 10 external links skipped, 0 warnings)` in the shared checkout; `82 docs, 638 internal links` in the clean branch worktree |
| `pnpm format:check` | Blocked in the shared checkout by unrelated `docs/tasks/TASK-016.md`; passes in the clean branch worktree                                                                |
| `pnpm check`        | Shared checkout stops at the same external `format:check` blocker; **exit 0** in the clean branch worktree                                                               |

Clean branch gate, run in a detached worktree at commit `eea4aa0` with the other workstream's
untracked files absent:

```text
$ git worktree add --detach /tmp/opencode/simsis-task015-clean eea4aa0
$ pnpm check
$ pnpm format:check && pnpm docs:check && pnpm lint && pnpm typecheck && pnpm test && pnpm build
...
docs:check: OK (82 docs, 638 internal links, 10 external links skipped, 0 warnings)
...
@the-simsis/web:test:      Tests  192 passed (192)
@the-simsis/game-config:test: Tests  77 passed (77)
@the-simsis/validation:test:  Tests  21 passed (21)
...
 Tasks:    3 successful, 3 total
clean_check_exit=0
```

The shared-checkout `pnpm check` failure is therefore an untracked-file artifact of concurrent
workstreams, not a committed-branch failure. The committed branch does not include
`docs/tasks/TASK-016.md`.

`prettier --check` on every file changed by TASK-015 passes; the only warning in the repository run
is the untracked `docs/tasks/TASK-016.md` file, which belongs to another workstream and was not
edited or staged.

## 4. Acceptance criteria

| AC    | Outcome                        | Evidence                                                                                                                                                                   |
| ----- | ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AC-01 | Pass                           | `sceneContextMenu.test.ts` + browser: scene target `CANVAS`, `prevented: true`, `cancelable: true`.                                                                        |
| AC-02 | Pass                           | Browser: chat input, HUD button, and panel `prevented: false`; copy/paste round-trip; wheel, click, double-click, WASD, chat, reset all exercised.                         |
| AC-03 | Pass                           | New button follows camera reset, uses `Maximize2`/`Minimize2`; reset keeps `Maximize` and `hud.resetView`.                                                                 |
| AC-04 | Pass                           | `useFullscreen.test.ts` external-event test + browser enter/exit; label/icon follow state; CDP `Escape` exited.                                                            |
| AC-05 | Pass                           | Fullscreen element `HTML`; canvas 1408×658 → 1920×967 CSS/backing; HUD visible; no overflow; ground click moved.                                                           |
| AC-06 | Pass                           | Unit coverage for disabled/missing/throw/reject, one typed failure, pending sharing; no new error path.                                                                    |
| AC-07 | Pass                           | 44×44, 3 px focus ring, native button, Enter and Space, `aria-label` dynamic, no `aria-pressed`, icons hidden.                                                             |
| AC-08 | Pass                           | Exact FR-14 keys in both dictionaries; typecheck passes; no hardcoded label/toast.                                                                                         |
| AC-09 | Pass                           | Diff: no store/persistence/socket/HTTP/DB/dependency/`webkit*`/renderer changes; event-driven only.                                                                        |
| AC-10 | Pass                           | `sceneContextMenu.test.ts`: 14 tests, including nested scene, null/non-element, editable/HUD, no propagation.                                                              |
| AC-11 | Pass                           | `useFullscreen.test.ts`: 15 tests for initial, enter, exit, external Esc, unsupported, missing, reject, pending, cleanup, locale.                                          |
| AC-12 | Pass with recorded limitations | Eight captures and raw measurements in §5–§7; native-menu and physical-device limitations in §9.                                                                           |
| AC-13 | Pass on the committed branch   | Both focused suites and every individual gate pass; clean-worktree `pnpm check` exits 0. The shared checkout's gate stops only on untracked `docs/tasks/TASK-016.md` (§9). |
| AC-14 | Pass                           | All required docs updated; `docs:check` passes (86/639 shared, 82/638 clean branch); TASK-015 files are Prettier-clean.                                                    |

## 5. TS-06 — desktop scene and input matrix (1440 × 900)

Right-click matrix, with a window bubble listener recording the final `defaultPrevented` value:

| Target          | Element observed         | Cancelable | `defaultPrevented` | Native default |
| --------------- | ------------------------ | ---------- | ------------------ | -------------- |
| 3D scene        | `CANVAS`                 | true       | **true**           | Suppressed     |
| Chat composer   | `INPUT.chat-input`       | true       | **false**          | Available      |
| HUD zoom button | SVG `line` inside button | true       | **false**          | Available      |
| Settings panel  | `P.settings-hint`        | true       | **false**          | Available      |

- Copy/paste in the composer: typed `Hola TASK-015 copy paste`, selected all, copied, cleared, and
  pasted; the value round-tripped exactly.
- Wheel zoom: a `mouseWheel` at the scene center changed 143,286 of 1,296,000 pixels (11.06%) between
  the before/after page captures; the scene zoomed without an error.
- Click-to-move: position `(0.8, 5.4)` → `(0.9069, 5.2678)`, click target `(5.4119, -5.2618)`, no
  action menu opened.
- Double-click run: `isRunning() === true`, target `(5.5240, -5.3623)`.
- Chat submit: `Hola TASK-015 chat submit` appeared in the chat log.
- Keyboard mode WASD: W `(1.941, 3.808)` → `(1.821, 3.687)`, S → `(1.941, 3.808)`, A →
  `(1.821, 3.928)`, D → `(1.941, 3.808)`.
- Camera reset: clicked; no console error.
- Console: only the pre-existing drei `Html`/React 19 development warning, five times at page load
  (`Attempted to synchronously unmount a root…`). It is documented as pre-existing in
  `docs/technical/rendering-performance.md`; no TASK-015 error appears.

## 6. TS-07 — desktop fullscreen, accessibility, locale, resize

### Focus and static contract

| Value          | Observed                                                               |
| -------------- | ---------------------------------------------------------------------- |
| Element        | `BUTTON`, `type="button"`, class `icon-button zoom-button`             |
| Bounding box   | 44 × 44 CSS px                                                         |
| Focus          | Programmatic reset-button focus + trusted `Tab`; `:focus-visible` true |
| Outline        | `3px solid rgb(255, 227, 154)`, offset `2px`                           |
| `aria-label`   | `Pantalla completa`                                                    |
| `aria-pressed` | absent (`null`)                                                        |
| Icon           | `lucide-maximize-2`, `aria-hidden="true"`                              |

### Enter and measurements

| Measurement           | Windowed (real window, metrics cleared) | Fullscreen                   |
| --------------------- | --------------------------------------- | ---------------------------- |
| `innerWidth/Height`   | 1408 × 658                              | 1920 × 967                   |
| `fullscreenElement`   | `null`                                  | `HTML`                       |
| Canvas CSS            | 1408 × 658                              | 1920 × 967                   |
| Canvas backing        | 1408 × 658                              | 1920 × 967                   |
| Wrapper               | 1408 × 658                              | 1920 × 967                   |
| Label                 | `Pantalla completa`                     | `Salir de pantalla completa` |
| Icon                  | `lucide-maximize-2`                     | `lucide-minimize-2`          |
| HUD visible           | yes                                     | yes                          |
| Horizontal overflow   | none                                    | none                         |
| `document.hasFocus()` | true                                    | true                         |

Entry was activated with a trusted `Enter` key on the focused native button. A ground click while
fullscreen moved the avatar `(1.9411, 3.8076)` → `(2.0242, 3.9558)`. The Settings native dialog opened
and closed inside fullscreen using its close button. The scene, HUD, and toast stayed at the new
viewport size with no blur or second WebGL context.

### Exit paths

- Space: focused the button, sent a trusted `Space`; fullscreen cleared, canvas returned to
  1408 × 658, label/icon returned to `Pantalla completa` / `maximize-2`.
- External `Esc`: re-entered fullscreen, then sent `Escape`. Focused and window-targeted XTEST escape
  attempts did not reach the fullscreen window because the desktop is blank/locked; a CDP
  `Input.dispatchKeyEvent` `Escape` exited fullscreen (`document.fullscreenElement === null`) and the
  HUD returned to the enter state. The app registers no `Esc` handler; unit tests assert the only
  document key/window listener is `fullscreenchange`.

### Locale

| State              | `lang` | Fullscreen label    | Icon         |
| ------------------ | ------ | ------------------- | ------------ |
| English windowed   | `en`   | `Enter fullscreen`  | `maximize-2` |
| English fullscreen | `en`   | `Exit fullscreen`   | `minimize-2` |
| English restored   | `en`   | `Enter fullscreen`  | `maximize-2` |
| Spanish restored   | `es`   | `Pantalla completa` | `maximize-2` |

The English HUD also showed `Neighborhood chat` and the English utility labels. The session was
returned to Spanish before the browser closed.

## 7. TS-08 — 390 × 844 viewport

| Measurement          | Windowed                           | Fullscreen                                  | Restored                           |
| -------------------- | ---------------------------------- | ------------------------------------------- | ---------------------------------- |
| `innerWidth/Height`  | 390 × 844                          | 390 × 844 (emulated kept)                   | 390 × 844                          |
| `fullscreenElement`  | `null`                             | `HTML`                                      | `null`                             |
| Canvas CSS / backing | 390 × 844 / 390 × 844              | 390 × 844 / 390 × 844                       | 390 × 844 / 390 × 844              |
| Fullscreen button    | 44 × 44 at right 380, top 706      | 44 × 44                                     | 44 × 44                            |
| Label / icon         | `Pantalla completa` / `maximize-2` | `Salir de pantalla completa` / `minimize-2` | `Pantalla completa` / `maximize-2` |
| Horizontal overflow  | none                               | none                                        | none                               |
| HUD                  | visible, usable                    | visible, usable                             | visible, usable                    |
| Chat input           | visible                            | visible                                     | visible                            |

Right-clicking the mobile-width composer produced `prevented: false`. Fullscreen was entered through
the button and exited with `Space`; the viewport stayed at the emulated 390 × 844 because the CDP
device-metrics override remains active while the real browser window is fullscreen. This is
desktop-browser viewport emulation, not a physical iOS/Android device.

## 8. Documentation impact

Updated in this change:

- `docs/game/controls.md` — scene-only right-click, the separate fullscreen action, keyboard/`Esc`,
  dynamic labels, toast, native menus, mobile notes, vocabulary, and related sources.
- `docs/game/hud.md` — fullscreen in the zoom stack, `Maximize2`/`Minimize2` versus reset's
  `Maximize`, event-driven state, HUD visibility, resize, accessibility, and related sources.
- `docs/game/content-voice.md` — approved fullscreen/exit/unavailable terminology, parity note, and
  the three quoted dictionary lines.
- `docs/technical/rendering-performance.md` — root-element fullscreen, R3F resize ownership, unchanged
  DPR/tiers, no polling/per-frame work, and the manual transition checks.
- `docs/technical/testing.md` — the two suites, focused commands, browser matrix, totals (web 192,
  game-config 77, validation 21), and the new change-type guidance.
- `docs/reviews/TASK-015/evidence.md` — this file and the eight captures.

Verified unchanged, no edit required:

- `docs/game/systems.md` — TASK-015 adds browser-chrome/HUD controls, not a gameplay, room, economy,
  or world system. No statement contradicts the implementation.
- `docs/technical/architecture.md` — no runtime boundary, network, persistence, or state-store
  architecture change; the canonical handbook already covers the browser/DOM split.

`pnpm docs:check` result after this file and the docs updates:

```text
$ pnpm docs:check
$ node scripts/check-docs.mjs
docs:check: OK (86 docs, 639 internal links, 10 external links skipped, 0 warnings)
```

## 9. Limitations and external blocker

- **Native context-menu capture.** `contextmenu-hud.png` is the page at the moment the composer menu
  was open. Chrome's native menu is a browser surface outside the page renderer and is not included in
  `Page.captureScreenshot`. The X desktop was blank/locked, so `import`, `spectacle`, and
  `ffmpeg -f x11grab` returned a black 1920 × 1080 image. The `defaultPrevented` matrix in §5 is the
  evidence that the default was allowed; no menu screenshot is claimed.
- **XTEST `Esc`.** The blank/locked desktop prevented XTEST key delivery to the fullscreen window.
  CDP `Input.dispatchKeyEvent Escape` exited fullscreen, and the app has no `Esc` handler; the unit
  test asserts only `fullscreenchange` is registered.
- **Physical mobile.** 390 × 844 is desktop-browser emulation. Physical iOS/Android fullscreen and
  context-menu behavior were not tested.
- **Repeated fullscreen cycles in one headed window.** After exiting fullscreen, a second
  `requestFullscreen()` from the same unlocked automation window was rejected with `TypeError: not
granted` once the OS window lost focus. Each browser phase was therefore run in a fresh Chromium
  session. The hook suite covers repeated pending activation, settlement, and actual-state
  re-synchronization; this is a local window-focus limitation, not an observed product failure.
- **Software renderer.** SwiftShader provided WebGL; no FPS or GPU claim is made.
- **`npx pnpm` wrapper.** It hung without output; the repository-local `pnpm` binary was used and is
  recorded in §3.
- **External `format:check` blocker.** `docs/tasks/TASK-016.md` is untracked and owned by another
  concurrent workstream. Prettier reports it as unformatted, so the global `format:check` and
  `pnpm check` exit 1. Per the task instruction it was not edited, staged, or committed. Every file
  changed by TASK-015 passes `prettier --check`. A clean detached worktree at `eea4aa0` without that
  untracked file ran `pnpm check` exit 0 (§3), so the committed branch has no remaining TASK-015 gate
  failure.

  ```text
  $ pnpm format:check
  $ prettier --check .
  Checking formatting...
  [warn] docs/tasks/TASK-016.md
  [warn] Code style issues found in the above file. Run Prettier with --write to fix.
  [ELIFECYCLE] Command failed with exit code 1.

  $ pnpm check
  $ pnpm format:check && pnpm docs:check && pnpm lint && pnpm typecheck && pnpm test && pnpm build
  ...
  [ELIFECYCLE] Command failed with exit code 1.
  ```

  Focused per-file check:

  ```text
  $ prettier --check <TASK-015 code and docs>
  Checking formatting...
  All matched files use Prettier code style!
  ```

## 10. Evidence files

- [`contextmenu-hud.png`](contextmenu-hud.png) — composer right-click with the native default
  allowed; the browser menu itself is not part of the page surface.
- [`desktop-windowed-focus.png`](desktop-windowed-focus.png) — 1440 × 900, fullscreen button focused
  with the 3 px ring.
- [`desktop-fullscreen.png`](desktop-fullscreen.png) — 1920 × 967 fullscreen with the HUD visible.
- [`desktop-restored.png`](desktop-restored.png) — restored 1408 × 658 window after the external
  `Esc` exit.
- [`desktop-english.png`](desktop-english.png) — English HUD and `Enter fullscreen` label.
- [`mobile-windowed.png`](mobile-windowed.png) — 390 × 844 emulated viewport.
- [`mobile-fullscreen.png`](mobile-fullscreen.png) — fullscreen state at the emulated 390 × 844
  viewport.
- [`mobile-restored.png`](mobile-restored.png) — restored emulated 390 × 844 viewport.

The focused test files are
[`sceneContextMenu.test.ts`](../../../apps/web/src/game/systems/sceneContextMenu.test.ts) and
[`useFullscreen.test.ts`](../../../apps/web/src/ui/hud/useFullscreen.test.ts). The implementation is
in [`sceneContextMenu.ts`](../../../apps/web/src/game/systems/sceneContextMenu.ts),
[`useFullscreen.ts`](../../../apps/web/src/ui/hud/useFullscreen.ts), `App.tsx`, and `ZoomControls.tsx`.
