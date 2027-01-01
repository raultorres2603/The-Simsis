# TASK-105 — WebGPU beside WebGL 2, and the player's device in Settings

## 1. Title and task ID

- **Title:** TASK-105 — WebGPU beside WebGL 2, and the player's device in Settings
- **Task ID:** TASK-105
- **Spec path:** `docs/specs/TASK-105-webgpu-default.md`
- **Status:** implemented on branch `feature/task-105-webgpu-default`, not merged or deployed.
- **Inspected state:** `main` at `788cb3b`, 2026-12-31.
- **Dependencies:** [WebGPU live effects](webgpu-live-effects.md), TASK-083 (light), TASK-094 (the veil).
- **Readiness:** the owner confirms the values of section 13 in the pull request; none blocks the implementation.

## 2. Context

The game can draw with WebGPU, but only with `?renderer=webgpu`. Bathroom, kitchen, home and sleep were delivered without a look at
that renderer, and several WebGL shader changes have no WebGPU version.

## 3. Goal

The goal was a game that starts with WebGPU. When the browser or the graphics card cannot, it uses WebGL 2 and the player notices nothing else.
Settings shows the engine, the graphics card and what the browser tells about the processor.

**Result:** WebGPU did not meet the p95 limit of section 5 in every scene, so the game still starts with WebGL 2, as that section says.

## 4. Functional requirements

### The same picture

- Every material change made for WebGL has its WebGPU version. A test fails when one is missing.
- The veil of TASK-094 is a blocker: if it fails at any moment or angle, the change is not delivered.

### Choosing the engine

- For Automatic the order is WebGPU, then the current `WebGLRenderer` with its own effects. The WebGL 2 mode inside `WebGPURenderer` is never used.
- Before the canvas is touched, the game asks for an adapter. No WebGPU, no adapter, a software adapter or one that lacks the core
  features means WebGL 2, and the WebGPU code is not downloaded.
- With two cards, Automatic in the graphics adapter uses the dedicated one if it can draw on the page, and the integrated one if not.
- A start that takes more than 8 s goes to WebGL 2. Only the work of the graphics card counts, not the download of the code.
- A lost graphics card goes to WebGL 2 for the rest of the session. After two failed sessions in a row, that browser starts with
  WebGL 2 for 7 days, or until the player chooses an engine. A mark is saved before the start, so a tab that dies counts too.
- `?renderer=webgpu` and `?renderer=webgl` win over the setting and the memory, and do not change either.
- Settings offers Automatic, WebGPU and WebGL 2. If WebGPU is chosen and cannot be used, WebGL 2 stays and the reason is shown.
- The loading screen is shown while an engine starts. A change of engine keeps the room, the place and what the player was doing.

### The device in Settings

- Engine: the one that draws, with the reason when it is not the one asked for.
- Graphics card: the model, cleaned. With WebGPU the name comes from a separate 1 × 1 WebGL 2 context, which is released at once. If its
  maker is not the one of the WebGPU adapter, only what the adapter says is shown. An approximate name is marked as such.
- Processor: logical cores, architecture and performance tier when the browser gives them, and that the model cannot be known.
- Whatever is missing says "Not available". A button copies the data.

## 5. Non-functional requirements

- Limits, set before measuring: in no scene does WebGPU lose more than 5 % of the frames or 1.5 ms at p95 against WebGL on the same
  build and machine. If one does and it cannot be fixed, WebGL stays the default and the owner decides.
- Zero GPU errors in 15 minutes over all maps.
- The automatic tests keep working where there is no WebGPU.
- The device data is shown and nothing else: not stored, not sent, not logged.

## 6. Out of scope

New effects, WebGPU-only features, the avatar studio in WebGPU, and any change of the room protocol or the database.

## 7. Affected modules and files

| Path                                       | What                                                                   |
| ------------------------------------------ | ---------------------------------------------------------------------- |
| `apps/web/src/game/settings/`              | Choice of the engine, memory of failures, WebGPU check, device data    |
| `apps/web/src/game/liveRendererFactory.ts` | The start with a time limit and the way back to WebGL                  |
| `apps/web/src/game/webgpu/`                | Skin, leaf cards, spray, contact shadows, edges, vertex arrays, shadow |
| `apps/web/src/game/scene/`                 | Descriptors for the WebGPU versions, blurred picture, thumbnails       |
| `apps/web/src/boot/`, `App.tsx`            | The loading screen over a change of engine                             |
| `apps/web/src/ui/panels/`                  | The selector and the device block                                      |
| `packages/game-config/src/i18n.ts`         | Texts in Spanish and English                                           |

## 8. Data and API contracts

- `the-simsis-preferences` gains `rendererPreference` (`auto`, `webgpu` or `webgl`). It is saved only when it is not the default,
  so a later change of the default reaches whoever made no choice.
- `the-simsis-renderer-health` is new and local: failed sessions in a row, the open sessions and until when WebGL is kept.

## 9. Security considerations

The device data stays in the page. Nothing new is sent, and what is read from storage is validated.

## 10. Free-tier and deployment impact

None. No new dependency, asset or request.

## 11. Performance considerations

The limits are those of section 5 and were written before the measurements. Both engines are compared on the same production build, in
turns, three rounds, on the Intel and the NVIDIA card of the reference laptop, in a real Chrome. The browser without a window cannot
start WebGPU. Results: [`docs/reviews/TASK-105/evidence.md`](../reviews/TASK-105/evidence.md).

## 12. Rollout and rollback

`DEFAULT_RENDERER_PREFERENCE` in `settings/rendererBackend.ts` is `webgl`. `auto` there makes WebGPU the default: both engines are in the
build and there is no data to migrate. A single player can choose WebGL 2 in Settings, and
support can ask for `?renderer=webgl`.

## 13. Owner confirmation

These values were proposed in the task and used as they were. The owner confirms them in the pull request.

| Value                          | Chosen                                | Why                                                                    |
| ------------------------------ | ------------------------------------- | ---------------------------------------------------------------------- |
| Longest start of WebGPU        | 8 s, without the download of the code | A slow connection says nothing about the graphics card                 |
| Memory of WebGL after failures | 7 days, after two sessions in a row   | One failure can be a driver update; two in a row are a pattern         |
| Selector of the engine         | Automatic, WebGPU, WebGL 2            | WebGL 2 is the default; the reason is shown when WebGPU cannot be used |
| Test of the dedicated card     | 4 s at most                           | A card that cannot show its picture must not hold the start            |
| Frames with the card           | 3                                     | Two lose refreshes on a fast card; without a limit they come in bursts |
| Longest download of its code   | 30 s                                  | A connection that stalls must not hold the loading screen              |
| Button to copy the device data | Yes                                   | The player decides whom to send it to                                  |

## 14. Documentation impact

- **Documentation required:** yes.
- **Game Codex:** `docs/game/hud.md`: the selector and the device block.
- **Engineering Manual:** `docs/technical/rendering-performance.md` (choice of the engine, measurements) and
  `docs/technical/development.md` (the `?renderer=` values and how to test each engine).
- **ADR:** `docs/adr/ADR-0010-webgpu-beside-webgl.md` and the index.
- **Records:** `docs/tasks/TASK-105.md` and `docs/reviews/TASK-105/evidence.md`.
