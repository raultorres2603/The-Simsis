# TASK-047 — Texture and Mesh Compression Pilot (KTX2/Basis, meshopt)

## Status

Planned. Blocked on approval: it needs the free MIT devDependency `@gltf-transform/cli` (and its
KTX2 encoder), and the repo rule "Do not add dependencies without approval".

## Goal

Cut texture memory and download size by converting a pilot set (plaza ground, mall floors, one GLB
prop pack) to KTX2/Basis textures and meshopt-compressed meshes, loaded with the free decoders that
ship with Three.js and served from the game's own origin (no runtime CDN).

## Scope

- DevOps: build `scripts/` pipeline commands and the CI size check.
- Principal Engineer: choose formats per texture role (UASTC for normals, ETC1S for albedo), wire
  `KTX2Loader` and `MeshoptDecoder`, measure memory and FPS before and after, keep WebP fallback.

## Documentation impact

- Required: yes
- Docs updated/verified: `docs/technical/assets-licensing.md`, `docs/technical/rendering-performance.md`.
- Reviewer result: pending.
