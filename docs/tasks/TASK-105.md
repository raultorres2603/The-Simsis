# TASK-105 — WebGPU as a choice, and the player's device in Settings

- **Status:** implemented; pull request open for the owner's review.
- **Specification:** [TASK-105](../specs/TASK-105-webgpu-default.md)
- **Evidence:** [measurements and open checks](../reviews/TASK-105/evidence.md)
- **Decision record:** [ADR-0010](../adr/ADR-0010-webgpu-beside-webgl.md)

WebGPU now draws the whole game like WebGL 2 and goes back to it by itself when it cannot work. It did not stay within the p95 limit in
every scene, so WebGL 2 stays the default and the owner decides. Settings has the selector of the engine and the device block. Automatic takes the dedicated card when it can draw the game.
