# TASK-075 — 30 FPS cap

## 1. Title and task ID

- **Title:** TASK-075 — 30 FPS cap
- **Task ID:** TASK-075
- **Spec path:** `docs/specs/TASK-075-frame-rate-cap.md`
- **Status:** implemented on branch `feature/task-074-wall-view` at the owner's request, not merged, not deployed.
- **Dependencies:** none.
- **Readiness:** no open decisions.

## 2. Context

The 3D scene was drawn at the refresh rate of the screen, up to 120 or 144 times per second. The owner decided that the
game does not need more than 30.

## 3. Goal

The 3D scene never draws more than 30 frames per second, and nothing in the game becomes slower, coarser or lower in
quality because of it.

## 4. Functional requirements

- The world and the character creator draw at most 30 frames per second, evenly spaced when the refresh rate of the screen
  is a multiple of 30. On other screens the average is still 30.
- Walking speed, animations and the 10 Hz position messages do not change.
- Adaptive quality aims at 30 FPS on every preset. The cap alone never lowers the quality.
- The interface (HTML and CSS) keeps the refresh rate of the screen.
- `?fpsCap=0` lifts the cap for benchmarks. There is no setting for players.

## 5. Non-functional requirements

Zero cost, no new dependencies, no React state per frame.

## 6. Out of scope

A player setting for the cap; the development probe pages, which stay uncapped.

## 7. Affected modules and files

| Path                                                                       | Change                                               |
| -------------------------------------------------------------------------- | ---------------------------------------------------- |
| `apps/web/src/game/settings/frameCap.ts`, `CappedFrameLoop.tsx`            | The cap and the loop that draws                      |
| `apps/web/src/game/GameCanvas.tsx`, `ui/illustrations/CharacterStudio.tsx` | Use the loop; `frameloop="never"`                    |
| `apps/web/src/game/settings/adaptiveQuality.ts`                            | One goal, 30 FPS; wider margin; recovery at the goal |
| `apps/web/src/game/settings/GraphicsConfig.ts`                             | High renders the water reflection on every frame     |
| `apps/web/src/game/scene/Characters.tsx`                                   | Position messages keep 10 Hz                         |
| `redrawOnResize.ts`, `WebGLContextGuard.tsx`, `SceneCompiler.tsx`          | Wait for drawn frames, not for screen refreshes      |
| `scripts/benchmark-fps.mjs`                                                | Adds `fpsCap=0`                                      |

## 8. Data and API contracts

None.

## 9. Security considerations

None. `?fpsCap=0` only affects the browser of whoever types it.

## 10. Free-tier and deployment impact

None. The position messages stay at 10 per second.

## 11. Acceptance criteria (testable)

- [x] **AC-01 — Cap.** 30 FPS on average on screens from 48 to 240 Hz, evenly spaced at 60, 120 and 240 Hz
      (`frameCap.test.ts`, and live at 120 Hz).
- [x] **AC-02 — Quality.** A machine that keeps up stays on its preset at 48, 50, 60, 75 and 144 Hz
      (`adaptiveQuality.test.ts`).
- [x] **AC-03 — Network.** One position message every 100 ms while walking (live).
- [x] **AC-04 — Pause.** The world stops while the character creator is open and continues after it (live).

## 12. Test scenarios

### TS-01 — Walk with the counter

1. Open `/?debugFps=1` in a development build. Expected: the counter settles at 30.
2. Walk, open and close the character creator, resize the window. Expected: still 30, no blank frame.

## 13. Open questions and assumptions

- **Assumption:** the cap covers the 3D canvases, not the interface.
- **Risk:** movement looks less smooth than at 60 FPS, and a click takes up to 33 ms to show instead of 17. Accepted by the
  owner's decision.

## 14. Documentation impact

- **Documentation required:** yes
- **Game Codex:** `docs/game/systems.md` — updated.
- **Engineering Manual:** `docs/technical/rendering-performance.md` — updated.
- **ADRs:** none — one constant, easy to reverse.
- **Templates/governance:** `AGENTS.md` — the frame-rate target.
- **Root/project docs:** none.
- **Historical records:** `docs/tasks/TASK-075.md`, `docs/reviews/TASK-075/evidence.md` — created.
- **Validation:** `npx pnpm docs:check`.
