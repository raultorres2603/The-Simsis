# TASK-105 — WebGPU by default, and the player's device in Settings

## 1. Title and task ID

- **Title:** TASK-105 — WebGPU by default, and the player's device in Settings
- **Task ID:** TASK-105
- **Spec path:** `docs/specs/TASK-105-webgpu-default.md`
- **Status:** in progress on branch `feature/task-105-webgpu-default`, not merged or deployed.
- **Inspected state:** `main` at `788cb3b`, 2026-12-31.
- **Dependencies:** [WebGPU live effects](webgpu-live-effects.md), TASK-083 (light), TASK-094 (the veil).
- **Readiness:** the owner confirms the values of section 13 in the pull request; none blocks the implementation.

## 2. Context

The game can draw with WebGPU, but only with `?renderer=webgpu`. Bathroom, kitchen, home and sleep were delivered without a look at
that renderer, and several WebGL shader changes have no WebGPU version.

## 3. Goal

The game starts with WebGPU. When the browser or the graphics card cannot, it uses WebGL 2 and the player notices nothing else.
Settings shows the engine, the graphics card and what the browser tells about the processor.

## 4. Functional requirements

### The same picture

- Every material change made for WebGL has its WebGPU version. A test fails when one is missing.
- The veil of TASK-094 is a blocker: if it fails at any moment or angle, the change is not delivered.

### Choosing the engine

- The order is WebGPU, then the current `WebGLRenderer` with its own effects. The WebGL 2 mode inside `WebGPURenderer` is never used.
- Before the canvas is touched, the game asks for an adapter. No WebGPU, no adapter, a software adapter or one that lacks the core
  features means WebGL 2, and the WebGPU code is not downloaded.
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

- `the-simsis-preferences` gains `rendererPreference` (`auto`, `webgpu` or `webgl`). A saved value without it reads as `auto`.
- `the-simsis-renderer-health` is new and local: failed sessions in a row, the open sessions and until when WebGL is kept.

## 9. Security considerations

The device data stays in the page. Nothing new is sent, and what is read from storage is validated.

## 10. Free-tier and deployment impact

None. No new dependency, asset or request.
