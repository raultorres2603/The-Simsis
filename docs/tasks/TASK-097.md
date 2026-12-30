# TASK-097 — Pi production release tool

[Specification](../specs/TASK-097-release-tool.md) · [Operator guide](../technical/deployment.md#pi-release-flow)

- **Added:** `/simsis-release` and the model-callable `simsis_release` tool for release assessment, explicit exact-target approval, and read-only audits.
- **Changed:** The operator can follow a triggered release and get job/step timings, warning counts, and sampled public version and latency evidence in Pi.
- **Removed:** Nothing. Manual publication and the existing deployment and recovery workflow remain in place.

## Verification

The release tests exercise simulated publication and failure without writing to GitHub. Live read-only inspection found 19 commits on `main` since `v0.1.0` and correctly reported push CI as still running at that moment. The audit matched successful run `52586893853` and all nine HTTP samples confirmed the expected version and SHA across the web, API, and game server. Median end-to-end response times from the operator's network were 25, 60, and 66 ms, respectively. These samples are not a rendering benchmark. No live tag creation, publication, deployment, or recovery was exercised. The change is nonvisual.
