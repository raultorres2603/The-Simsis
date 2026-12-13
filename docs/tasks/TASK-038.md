# TASK-038 — Building texture quality

## Status

in review — buildings use physical-size PBR wall, roof, glass, and trim surfaces; all repository
gates pass. The pull request is open against `main`; merge remains with Lead.

## Goal

Bring the Cafe, Residence, House, and their trim to the same medium-high realism as the TASK-016/017
ground, road, and bench textures: real stucco/render albedo and normals, believable glass, roofing
that reads as tiles, and subtle dirt and tint variation, without stretching and without costing
Low-tier frame time.

## Scope

- Two CC0 Poly Haven wall sets (`White Stucco 02`, `Plastered Wall 02`) as 1024 albedo + 512
  normal/roughness WebP derivatives, with a 512 albedo for Low.
- `buildingSurface.ts`: a pure-string shader patch applied to per-consumer material clones. It
  replaces the map, normal, and roughness UV with a metre-based world projection so tile size is
  physical (2.2 m walls, 2.0 m roof, 1.6 m trim/plinth) and identical on every face. Roofs use a
  slope-aligned frame instead of the dominant axis.
- Tier levels: Low (0) projection only; Medium (1) adds value-noise tint variation, ground grime
  and roughness variation; High/Ultra (2) adds faint rain streaks.
- Three presets: `building.stucco`, `building.render`, `building.glass` (the existing 512 car-paint
  maps with a near-zero normal scale, low roughness, mild metalness, stronger reflection, a darker
  blue-grey tint so it stops reading as white).
- Wire Cafe (render shell, stucco foundation), Residence and House (stucco walls and plinths, wood
  trim, roof, glass).
- `scripts/prepare-building-textures.py` (reproducible intake), `scripts/capture-plaza.mjs`
  (plaza screenshot tool), verifier updates, notices and licensing records.

## Out of scope

- Water, roads (TASK-021 kerbed road hero stays rejected), deployment, and merging.
- `DistantScene.tsx` houses: they stay on the existing facade/roof/glass presets because they are
  small and far, and their box UVs would need the patch for no visible gain.
- Baked ambient occlusion and a mesh-based edge-wear pass (see Implementation).

## Constraints

- Low keeps `textureScale 0.5`, loads only 512 variants, and adds no extra texture lookups or noise.
- Net asset growth 599,408 B for 8 files, under the 4 MiB net budget; `scripts/verify-assets.mjs`
  group cap `building` 655,360 B.
- CC0 only, attribution recorded in `THIRD_PARTY_NOTICES.md` and `docs/technical/assets-licensing.md`.
- No key-shaped values in committed files; the capture and benchmark tools read the session from a
  path argument outside the repository.

## Dependencies

TASK-016/017 PBR pipeline (`assetManifest.ts`, `ParkedPBRMaterial`, `propMaterials.ts`), TASK-035
account gate (tools inject a stored session).

## Spec

No separate spec; the Lead brief is the acceptance source.

## Documentation impact

- Required: yes.
- Updated: `docs/technical/rendering-performance.md` (TASK-038 section),
  `docs/technical/assets-licensing.md`, `THIRD_PARTY_NOTICES.md`, `docs/reviews/TASK-038/evidence.md`.
- Checked, no update needed: `README.md`, `docs/art-direction.md`, `docs/technical/testing.md`.

## Implementation

Why buildings looked flat: rounded-box and box geometry carry 0..1 UVs per face, so a `[2, 2]`
repeat produced about 4.6 m tiles whose density differed per face; the old masonry albedo was a
526-byte flat image; tints were pastel; the glass preset was pale. The world projection removes
the per-face stretching without touching any geometry.

`patchBuildingShaderSource` only rewrites three shader chunks and adds two varyings. Three.js
`Material.clone()` does not copy `onBeforeCompile`, so the patch is applied to the per-consumer
clone and keyed by `customProgramCacheKey` (`building-surface:<kind>:<level>`): one program per
kind and tier. Surface kinds: `wall`, `plinth`, `roof`, `trim`.

Decisions recorded:

- **AO:** no baked AO map ships. Contact darkening comes from the ground-grime gradient and the
  existing shadow/hemisphere lighting; adding a map per set would cost bytes for a flat-lit result.
- **Edge wear:** prototyped and dropped. A derivative-based edge mask caused artifacts on smooth
  cone normals and fillets; the plinth and eave grime gradient carry the same weathering cue.
- **Glass:** reflection comes from the existing HDRI on Medium+; Low has no HDRI, so the darker tint
  and roughness 0.2 carry it.

## Verification

```sh
pnpm lint && pnpm typecheck && pnpm test && node scripts/verify-assets.mjs
pnpm docs:check && pnpm format:check
node scripts/capture-plaza.mjs --url http://localhost:5173/ --session <session.json> \
  --tier high --out docs/reviews/TASK-038/after --dpr 2 --hide-hud --shot plaza=0 --shot plaza-zoom=8
node scripts/benchmark-fps.mjs --url http://localhost:5173/ --tier low --tier medium --tier high \
  --tier ultra --dpr 1 --adapter integrated --session <session.json> --out <file>.json
```

Results are in [`docs/reviews/TASK-038/evidence.md`](../reviews/TASK-038/evidence.md).

## Review

Pending independent review.

## Open questions / blockers

None.
