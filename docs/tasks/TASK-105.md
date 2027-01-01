# TASK-105 — WebGPU as the first engine, and the player's device in Settings

- **Status:** implemented; pull request open for the owner's review.
- **Specification:** [TASK-105](../specs/TASK-105-webgpu-default.md)
- **Evidence:** [measurements and open checks](../reviews/TASK-105/evidence.md)
- **Decision record:** [ADR-0010](../adr/ADR-0010-webgpu-first.md)

The game draws with WebGPU when the device can and goes back to WebGL 2 by itself when it cannot. Settings has the selector of the engine
and the device block. Automatic takes the dedicated card when it can draw the game.
