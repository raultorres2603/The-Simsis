# TASK-105 — WebGPU as the first engine, and the player's device in Settings

- **Status:** stopped for a decision of the owner; no pull request yet.
- **Specification:** [TASK-105](../specs/TASK-105-webgpu-default.md)
- **Evidence:** [measurements and open checks](../reviews/TASK-105/evidence.md)
- **Decision record:** [ADR-0010](../adr/ADR-0010-webgpu-first.md)

WebGPU has the missing materials, the way back to WebGL 2, the selector and the device block. One scene fails the p95 limit, so WebGL 2
stays the default. The owner decides whether to accept that scene, and the open checks come before the pull request.
