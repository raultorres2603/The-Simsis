# ADR-0010 — WebGPU beside WebGL 2, chosen in Settings

> **Status:** proposed
> **Date:** 2027-01-01
> **Owner:** engineering
> **Last reviewed:** 2027-01-01
> **Source of truth:** `apps/web/src/game/liveRendererFactory.ts`, `apps/web/src/game/settings/rendererBackend.ts`
> **Related spec:** `docs/specs/TASK-105-webgpu-default.md`
> **Related code:** `apps/web/src/game/settings/`, `apps/web/src/game/webgpu/`, `apps/web/src/game/scene/nodePatches.ts`
> **Deciders:** User (asked for WebGPU by default in TASK-105)
> **Supersedes:** none
> **Superseded by:** none

## Context

The game could draw with WebGPU only behind `?renderer=webgpu`. The materials of the game change the GLSL of three, which the WebGPU
renderer does not read, so each new effect had to be written twice and some were not.

## Decision

- The live game draws with `WebGLRenderer` unless the player chooses WebGPU or Automatic in Settings. Those start `WebGPURenderer` on its
  WebGPU back end, and go back to `WebGLRenderer` with its own effects when it cannot work.
- WebGPU is not the default because it did not stay within the limits set before measuring: p95 rises more than 1.5 ms in several scenes,
  though no scene loses 5 % of the frames. Making it the default is one constant, `DEFAULT_RENDERER_PREFERENCE`, and a decision of the owner.
- The WebGL 2 back end inside `WebGPURenderer` is never used. It would be a third picture to keep equal.
- A material that changes a shader goes through `scene/nodePatches.ts`, which asks for both versions. A test fails when one is missing.
- With two graphics cards, the dedicated one draws if it can show its picture on the page, and the integrated one otherwise.
- WebGPU that fails in two sessions in a row is not tried again in that browser for a week, unless the player chooses an engine.

## Consequences

- Every change of a shader needs GLSL and TSL, and a look at both engines.
- Headless Chromium has no WebGPU adapter here: the automatic tests run on WebGL, and WebGPU needs a real browser.
- Who uses WebGPU downloads one more chunk. Who uses WebGL does not.

## Alternatives considered

- **WebGPU by default, as the task asked.** Frames are less evenly spaced: the processor needs a more variable time to prepare each one.
  Showing every frame one refresh later would hide it, at the cost of 8 to 17 ms more before the game answers the player.
- **Only `WebGPURenderer`, with its WebGL 2 back end.** One set of materials, but another path to check and public measurements where it
  costs more processor time than the classic renderer.

## Related sources

- [Rendering and performance](../technical/rendering-performance.md) — measurements and how to repeat them.
- [ADR-0001](ADR-0001-zero-cost-stack.md) — the stack, which does not change.
