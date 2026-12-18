# TASK-061 follow-up: WebGPU character pilot

## Goal

Exercise the existing character scene on native WebGPU and record compatibility before extending
the renderer to live maps. Verify the outstanding container, mobile and two-player checks against
the merged TASK-061 baseline.

## Scope and acceptance

1. Add an opt-in renderer to the existing development character lab. Report the backend that
   actually initializes, including Three.js's WebGL 2 fallback.
2. Run the same rigged character scene on the current WebGL renderer and on WebGPU. Require rendered
   geometry, a visible character, and zero GPU and browser errors for a passing smoke check.
3. Audit each game feature that needs a renderer-specific port. Keep a production cutover contingent
   on visual parity, graceful recovery and matched signed-in plaza and mall benchmarks.
4. Use the existing container and browser checks for mobile, multiplayer, and seated animation.
   Record failures at the specific assertion. Character expression shapes and authored hair
   geometry are separate asset changes and require their own visual acceptance.

## 14. Documentation impact

Update [Rendering and performance](../technical/rendering-performance.md) with the pilot command,
verified results and production migration gates. Run `pnpm docs:check` and `pnpm check`.
