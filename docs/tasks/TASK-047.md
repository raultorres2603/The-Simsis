# TASK-047 — Texture and Mesh Compression Pilot (KTX2/Basis, meshopt)

## Status

Implemented in two branches, not merged, not deployed. The owner approved the free MIT
devDependency `@gltf-transform/cli`.

- Pipeline (DevOps): `chore/task-047-asset-pipeline`, PR #40.
- Runtime wiring and measurements (Principal Engineer): `feature/task-047-runtime-loaders`,
  stacked on PR #40.

## Goal

Cut texture memory and download size by converting a pilot set (plaza ground, mall floors, one GLB
prop pack) to KTX2/Basis textures and meshopt-compressed meshes, loaded with the free decoders that
ship with Three.js and served from the game's own origin (no runtime CDN).

## Scope

- DevOps: build `scripts/` pipeline commands and the CI size check.
- Principal Engineer: choose formats per texture role (UASTC for normals, ETC1S for albedo), wire
  `KTX2Loader` and `MeshoptDecoder`, measure memory and FPS before and after, keep WebP fallback.

## Result

- The plaza grass and five props load KTX2/meshopt by default; `?ktx2=0` turns the pilot off.
- Intel iGPU, plaza, interleaved, 3 repeats: +11% FPS on Medium, +15% on High, +14% on Ultra; Low
  unchanged at the 60 FPS cap. Grass texture memory on High about −75% (BPTC instead of RGBA8).
  Download of the pilot set about −12% including the transcoder.
- Unit tests: `game/loaders/compressedAssets.test.ts` (URL mapping, default and opt-out, every
  optimized file exists, transcoder self-hosted).
- Evidence: `docs/reviews/TASK-047/runtime-pilot.md`, `docs/reviews/TASK-047/pipeline-sizes.md`.

## Not verified

- Discrete and mobile GPUs; browsers without a compressed format (they get an uncompressed
  transcode).
- Mall floors: KTX2 files exist but are not wired; their UASTC normals are larger than the sources.
- No WebP fallback when a KTX2 file fails to load.
- No independent review.

## Documentation impact

- Required: yes
- Docs updated/verified: `docs/technical/assets-licensing.md`, `docs/technical/rendering-performance.md`.
- Reviewer result: self-review, not independent.
