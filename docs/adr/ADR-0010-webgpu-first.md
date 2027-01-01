# ADR-0010 — WebGPU first, the WebGL 2 renderer as the way back

> **Status:** proposed
> **Date:** 2027-01-01
> **Owner:** engineering
> **Last reviewed:** 2027-01-01
> **Source of truth:** `apps/web/src/game/liveRendererFactory.ts`, `apps/web/src/game/settings/rendererBackend.ts`
> **Related spec:** `docs/specs/TASK-105-webgpu-default.md`
> **Related code:** `apps/web/src/game/settings/`, `apps/web/src/game/webgpu/`, `apps/web/src/game/scene/nodePatches.ts`
> **Deciders:** User (asked for WebGPU by default in TASK-105; has to decide after the measurements)
> **Supersedes:** none
> **Superseded by:** none

## Not active yet

The measurements of TASK-105 failed one limit, so the default is still WebGL 2. The owner decides whether the first point of the decision
applies. The other points already hold for who chooses Automatic or WebGPU.

## Context

The game could draw with WebGPU only behind `?renderer=webgpu`. The materials of the game change the GLSL of three, which the WebGPU
renderer does not read, so each new effect had to be written twice and some were not.

## Decision

- The live game starts with `WebGPURenderer` on its WebGPU back end. When that cannot work, it uses `WebGLRenderer` with its own effects.
- The WebGL 2 back end inside `WebGPURenderer` is never used. It would be a third picture to keep equal.
- A material that changes a shader goes through `scene/nodePatches.ts`, which asks for both versions. A test fails when one is missing.
- WebGPU that fails in two sessions in a row is not tried again in that browser for a week, unless the player chooses an engine.

## Consequences

- Every change of a shader needs GLSL and TSL, and a look at both engines.
- Headless Chromium has no WebGPU adapter here: the automatic tests run on WebGL, and WebGPU needs a real browser.
- Who uses WebGPU downloads one more chunk. Who uses WebGL does not.

## Alternatives considered

- **Keep WebGL and offer WebGPU in Settings.** Few players would use it, and its version of each effect would fall behind again.
- **Only `WebGPURenderer`, with its WebGL 2 back end.** One set of materials, but another path to check and public measurements where it
  costs more processor time than the classic renderer.

## Related sources

- [Rendering and performance](../technical/rendering-performance.md) — measurements and how to repeat them.
- [ADR-0001](ADR-0001-zero-cost-stack.md) — the stack, which does not change.
