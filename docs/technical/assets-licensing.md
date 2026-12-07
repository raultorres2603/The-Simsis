# Assets and Licensing

> **Status:** living
> **Owner:** engineering
> **Last reviewed:** 2026-12-07
> **Source of truth:** `apps/web/src/game/loaders/assetManifest.ts`, `THIRD_PARTY_NOTICES.md`
> **Related spec:** `docs/specs/TASK-003-visual-upgrade.md`, `docs/specs/TASK-003-character-selection.md`, `docs/specs/TASK-004-documentation-system.md`, `docs/specs/TASK-009-interaction-system.md`
> **Related code:** `scripts/verify-assets.mjs`, `apps/web/src/game/loaders/useAssetGLTF.ts`, `apps/web/src/game/scene/CharacterModel.tsx`, `apps/web/src/game/scene/CharacterActionOverlay.tsx`

## Purpose

Define the asset policy, the current inventory, the attribution flow, the verification script, and
the intake checklist. Every shipped asset must be traceable to an author, source, and license.
TASK-003 Phase 3.1 is approved. The character-selection extension and Phases 3.2–3.5 are implemented
and approved by independent review (2026-12-05).

## Policy

- **Allowed:** CC0 assets, CC-BY assets with correct attribution, and the Mixamo license for
  user-provided character work (free account, no payment card). Every asset must have a recorded
  author, source URL, license, and modification note.
- **Forbidden:** asset rips, leaked content, unlicensed textures/models/fonts/audio, copied
  characters or UI from another game, paid asset marketplaces, and any source that requires a
  payment card or a paid subscription.
- **Same-origin only:** the app serves assets from `apps/web/public/assets/` through the Vite dev
  server or the built web bundle. Do not load models, textures, or HDRIs from a third-party URL at
  runtime.
- **No user-generated assets:** there is no upload, URL import, or custom texture path.
- **No secrets in assets:** asset files must not contain credentials, tokens, personal data, or
  unexpected embedded scripts. Inspect downloaded files before committing.
- **Attribution is part of the change:** a new asset is not complete until the manifest, notices,
  and verifier all agree.

## Current inventory

The shipped set is 20 files totalling 11.57 MiB under `apps/web/public/assets/`. The verifier's
2026-12-06 run is the source for the sizes and hashes below.

### CC0 assets

| Asset                  | Author             | Source                                                       | License | File(s)                                                                                              | Size        | SHA-256                                                            |
| ---------------------- | ------------------ | ------------------------------------------------------------ | ------- | ---------------------------------------------------------------------------------------------------- | ----------- | ------------------------------------------------------------------ |
| Animated Human         | Quaternius         | Poly Pizza / Quaternius                                      | CC0 1.0 | `models/characters/humanoid.glb`                                                                     | 698,560 B   | `ce4d543e82e455d5a1253798c9759f12b9eec74929ddbca464447eeaa3a42c5d` |
| Bench                  | Quaternius         | Poly Pizza / Quaternius                                      | CC0 1.0 | `models/props/bench.glb`                                                                             | 21,952 B    | `9e923fef29388cca35f8eb473e95bc5ef32fea733682e9e54b6b944e3c055204` |
| Grass Ground           | Charlotte Baglioni | [Poly Haven](https://polyhaven.com/a/grass_ground)           | CC0     | `textures/grass/grass_ground_diff_1k.jpg`, `grass_ground_nor_gl_1k.jpg`, `grass_ground_rough_1k.jpg` | 2,515,290 B | `a79cc5ed…`, `7000e2cc…`, `111341f9…`                              |
| Kiara 7 Late-Afternoon | Greg Zaal          | [Poly Haven](https://polyhaven.com/a/kiara_7_late-afternoon) | CC0     | `hdri/kiara_7_late-afternoon_1k.hdr`                                                                 | 1,510,522 B | `d17787e1e404b601e2ec5a2e5910aa739130ad25477d1da8220cec4ca7291eb5` |

The three grass hashes in order are:

- `grass_ground_diff_1k.jpg` — `a79cc5ed65af0f80261b39a383b64a8c5272c5144d724deb43dbc29f0e4cd19b`
- `grass_ground_nor_gl_1k.jpg` — `7000e2ccd479bb7b66dcdf4faef7b47554324566886314ca620cbf03e274e826`
- `grass_ground_rough_1k.jpg` — `111341f948b7e073edf7ac6add8777e1bf10df8959400df3863243e89bbc8c08`

### Mixamo characters and animations

The source files are user-provided Mixamo FBX downloads under `assets-src/mixamo/`. Only the
optimized GLBs below ship.

| Asset     | Source file (under `assets-src/mixamo/`)   | Shipped file                      | Size        | SHA-256                                                            |
| --------- | ------------------------------------------ | --------------------------------- | ----------- | ------------------------------------------------------------------ |
| Remy      | `character/Remy.fbx`                       | `models/characters/remy.glb`      | 2,442,948 B | `ff409c5b176337d1c642a72238daaeae9ca1402a48b4e7b8bbb558fd82738479` |
| Kate      | `character/Kate.fbx`                       | `models/characters/kate.glb`      | 3,250,284 B | `58eb82a58aba1b550e9f1c49531512f31729a1f137c5efe232053d1be8959b60` |
| Remy Idle | `animations/male-locomotion/idle.fbx`      | `models/animations/remy-idle.glb` | 70,000 B    | `9fd4ef15010a7a82426c95389764022d7edd0046f685060f857bff78e83ddf33` |
| Kate Idle | `animations/female-locomotion/idle.fbx`    | `models/animations/kate-idle.glb` | 85,016 B    | `ddde807d0ebb2a3db7f6105ebee25507e4ee978d4718ea68af156621eef997e2` |
| Remy Walk | `animations/male-locomotion/walking.fbx`   | `models/animations/remy-walk.glb` | 68,988 B    | `4a9311aeaf957431c28e0b3312340f6ab05a83afbcf3b8260d751dc4cd562ec0` |
| Remy Run  | `animations/male-locomotion/running.fbx`   | `models/animations/remy-run.glb`  | 61,748 B    | `e242a3618911298b4a8249e6158f7c4d4838da393c7f18e3674547a4ccec8fe3` |
| Kate Walk | `animations/female-locomotion/walking.fbx` | `models/animations/kate-walk.glb` | 69,608 B    | `ebd7e43554530733bd94d8779dee03781b499782a86b4b4ceee62fa4cc4b3616` |
| Kate Run  | `animations/female-locomotion/running.fbx` | `models/animations/kate-run.glb`  | 61,680 B    | `26b58e772078811afa22ca3420a1d0deee1822dad31e009fc514afa0b66d7e01` |

Shared animation-only GLBs (Mixamo License, `https://helpx.adobe.com/creative-cloud/faq/mixamo-faq.html`):

| Asset           | Source file (under `assets-src/mixamo/`)         | Shipped file                            | License        | Clip             | Size      | SHA-256                                                            |
| --------------- | ------------------------------------------------ | --------------------------------------- | -------------- | ---------------- | --------- | ------------------------------------------------------------------ |
| Wave            | `animations/common-gestures/waving.fbx`          | `models/animations/wave.glb`            | Mixamo License | `Wave`           | 116,476 B | `74eddd3f939aa6b604a75e229139766debc37bf32ff3a3d6438021617eebb271` |
| Sit Down        | `animations/common-gestures/sitting.fbx`         | `models/animations/sit-down.glb`        | Mixamo License | `SitDown`        | 141,164 B | `80735949b9bf6fdf1a713c0e87c65d4b4401778e14ff8aa2001874f37f6a0636` |
| Sitting         | `animations/male-locomotion/sitting idle.fbx`    | `models/animations/sitting.glb`         | Mixamo License | `Sitting`        | 56,336 B  | `b3e6a3cc612ccdead1ecb4bf8649199951510551f12ced173a11db8960e47897` |
| Stand Up        | `animations/common-gestures/stand up.fbx`        | `models/animations/stand-up.glb`        | Mixamo License | `StandUp`        | 141,776 B | `53b9e9ceeca8e057ee292271a62065542a4c98978ea53f52a4c34c741f735da1` |
| Talking         | `animations/common-gestures/talking-1.fbx`       | `models/animations/talking.glb`         | Mixamo License | `Talking`        | 157,636 B | `d031794d5e573d90eb9b8242f336de5a6dfa88250280d9b7cf4b99b8b5a85b61` |
| Sitting Talking | `animations/common-gestures/sitting talking.fbx` | `models/animations/sitting-talking.glb` | Mixamo License | `SittingTalking` | 665,500 B | `b8405a3240847cf49cd6c7168f117c44050296e837de7ce9d75a72b4487b7df1` |

All fourteen character/animation GLBs are glTF 2.0. The character files require `EXT_texture_webp` and
use `KHR_materials_specular` / `KHR_materials_volume`; they do not require Draco or Meshopt. The
locomotion and interaction files contain one named clip each (`Idle`, `Walk`, `Run`, `Wave`,
`SitDown`, `Sitting`, `StandUp`, `Talking`, or `SittingTalking`). The animation-only files contain no
meshes, skins, textures, or cameras.

### Idle correction and clip preparation

The character GLBs embed one character clip (source name `mixamo.com`, renamed `Idle`), but that clip
is a seated pose, not a standing idle. The runtime therefore ignores the embedded clip and loads a
separate idle GLB per character. A missing or unusable idle source throws, so the asset boundary
renders the procedural fallback instead of a static T-pose.

The preparation pipeline:

1. Convert each FBX to glTF 2.0 with Assimp 6.0.6 (Fedora package
   `assimp-6.0.6-1.fc45.x86_64`).
2. Optimize the character GLBs with float positions (no quantization), WebP textures at 1024 px, and
   the named meshes/materials preserved.
3. Recompress the idle/walk/run GLBs with geometry and texture compression disabled to preserve
   keyframe precision.
4. Rename the character's sole clip to `Idle` and the idle/walk/run clips to `Idle`/`Walk`/`Run` with
   a one-off glTF JSON edit or the glTF Transform Document API. Clip renaming is preparation tooling,
   not a runtime or build dependency.

Tool versions and provenance: Assimp 6.0.6 (`assimp-6.0.6-1.fc45.x86_64`), `gltf-transform` CLI
`4.5.1`, and user-provided source assets on 2026-12-05 and 2026-12-06. The source filenames are
`Remy.fbx`, `Kate.fbx`, `male-locomotion/idle.fbx`, `male-locomotion/walking.fbx`,
`male-locomotion/running.fbx`, `female-locomotion/idle.fbx`, `female-locomotion/walking.fbx`,
`female-locomotion/running.fbx`, `common-gestures/waving.fbx`, `common-gestures/sitting.fbx`,
`male-locomotion/sitting idle.fbx`, `common-gestures/stand up.fbx`,
`common-gestures/talking-1.fbx`, and `common-gestures/sitting talking.fbx` under
`assets-src/mixamo/`. Intermediate GLBs were staged in `/tmp/opencode/task003-probe/` and
`/tmp/opencode/task009-assets/`; only the optimized files under `apps/web/public/assets/` ship.

The TASK-009 interaction clips use the same pipeline: Assimp export, glTF Transform optimize with
geometry and texture compression disabled to preserve keyframes, then a one-off clip rename
(`SitDown`, `Sitting`, `StandUp`, `Talking`, `SittingTalking`). The wave clip follows the same
animation-only process with the `Wave` name.

Conversion commands. These are the actual Assimp 6.0.6 invocations, using its default GLB export:

```sh
assimp export assets-src/mixamo/character/Remy.fbx /tmp/opencode/task003-probe/remy.glb
assimp export assets-src/mixamo/character/Kate.fbx /tmp/opencode/task003-probe/kate.glb
assimp export assets-src/mixamo/animations/male-locomotion/idle.fbx /tmp/opencode/task003-probe/idle.glb
assimp export assets-src/mixamo/animations/female-locomotion/idle.fbx /tmp/opencode/task003-probe/f-idle.glb
assimp export assets-src/mixamo/animations/male-locomotion/walking.fbx /tmp/opencode/task003-probe/m-walk.glb
assimp export assets-src/mixamo/animations/male-locomotion/running.fbx /tmp/opencode/task003-probe/m-run.glb
assimp export assets-src/mixamo/animations/female-locomotion/walking.fbx /tmp/opencode/task003-probe/f-walk.glb
assimp export assets-src/mixamo/animations/female-locomotion/running.fbx /tmp/opencode/task003-probe/f-run.glb
```

Optimization and clip-rename commands, run from `/tmp/opencode/task003-probe/` with glTF Transform
4.5.1:

```sh
# Character GLBs: float positions, WebP 1024, preserved meshes/materials.
npx --yes @gltf-transform/cli optimize remy.glb remy-noq.glb \
  --compress false --texture-compress webp --texture-size 1024 \
  --join false --join-named false --simplify false --palette false
npx --yes @gltf-transform/cli optimize kate.glb kate-noq.glb \
  --compress false --texture-compress webp --texture-size 1024 \
  --join false --join-named false --simplify false --palette false

# Idles: same optimize without texture compression. Outputs are intermediates.
npx --yes @gltf-transform/cli optimize idle.glb remy-idle-opt.glb \
  --compress false --texture-compress false \
  --join false --join-named false --simplify false --palette false
npx --yes @gltf-transform/cli optimize f-idle.glb kate-idle-opt.glb \
  --compress false --texture-compress false \
  --join false --join-named false --simplify false --palette false

# Gaits: same optimize without texture or geometry compression. Outputs are intermediates.
npx --yes @gltf-transform/cli optimize m-walk.glb remy-walk-opt.glb \
  --compress false --texture-compress false \
  --join false --join-named false --simplify false --palette false
npx --yes @gltf-transform/cli optimize m-run.glb remy-run-opt.glb \
  --compress false --texture-compress false \
  --join false --join-named false --simplify false --palette false
npx --yes @gltf-transform/cli optimize f-walk.glb kate-walk-opt.glb \
  --compress false --texture-compress false \
  --join false --join-named false --simplify false --palette false
npx --yes @gltf-transform/cli optimize f-run.glb kate-run-opt.glb \
  --compress false --texture-compress false \
  --join false --join-named false --simplify false --palette false

# Clip rename: one-off preparation script, not a runtime or build dependency.
# The exact invocation form is `node rename-clip.mjs <input>.glb <output>.glb Idle|Walk|Run`.
node rename-clip.mjs remy-idle-opt.glb remy-idle.glb Idle
node rename-clip.mjs kate-idle-opt.glb kate-idle.glb Idle
node rename-clip.mjs remy-walk-opt.glb remy-walk.glb Walk
node rename-clip.mjs remy-run-opt.glb remy-run.glb Run
node rename-clip.mjs kate-walk-opt.glb kate-walk.glb Walk
node rename-clip.mjs kate-run-opt.glb kate-run.glb Run
```

The character outputs `remy-noq.glb` and `kate-noq.glb` become the shipped `remy.glb` and `kate.glb`;
the six animation outputs become `remy-idle.glb`, `kate-idle.glb`, `remy-walk.glb`, `remy-run.glb`,
`kate-walk.glb`, and `kate-run.glb`. The `-opt` animation filenames are intermediate names used only
for the rename step. The shipped character files use float positions rather than
`KHR_mesh_quantization`; this is a recorded deviation because normalized quantized positions made
`computeModelFit` read a 2-unit bind-pose box. The files remain within the 5 MiB per-file and 15 MiB
total budgets.

## Asset sources and provenance

The canonical machine-readable inventory is
[`assetManifest.ts`](../../apps/web/src/game/loaders/assetManifest.ts). It carries title, author,
source URL, original source when applicable, license, license URL, modifications, file paths, texture
variants, required clips, and the character `clipRole`. The human-readable attribution is
[`THIRD_PARTY_NOTICES.md`](../../THIRD_PARTY_NOTICES.md); the verifier checks that every manifest
file, title, author, source, license, and basename appears there.

`scripts/verify-assets.mjs` checks:

- every manifest path exists under `apps/web/public` and has a valid signature;
- GLBs are glTF 2.0 and require only `KHR_mesh_quantization` or `EXT_texture_webp` (no Draco/Meshopt
  decoder);
- required clips are present;
- textures are JPEGs with plausible dimensions;
- the HDR is a Radiance file;
- the total stays under the 15 MiB phase budget and each file stays under 5 MiB;
- the notices reference every file, title, author, source, and license;
- `.gitignore` and `.containerignore` do not exclude the public asset directory and do exclude the
  raw `assets-src` tree.

The verifier is a local script and is not wired into `pnpm check` or CI. Run it explicitly after an
asset change. Wiring it into the gate is a known follow-up, not a current guarantee.

## Repository hygiene

- `assets-src/` is ignored by `.gitignore` and `.containerignore`; `git ls-files assets-src` returns
  nothing.
- The raw source tree is about 124 MB on disk. It is untracked from the current index, but it remains
  in prior Git history because removing it requires a destructive history rewrite that is not
  authorized.
- Only optimized files under `apps/web/public/assets/` ship. Do not copy raw FBX, source textures, or
  the entire `assets-src` tree into the public directory or the image build context.

## Scale guardrails

- The verifier enforces a 15 MiB phase budget and a 5 MiB per-file cap. The broader TASK-003 library
  ceiling is not the current enforced limit.
- Only the 1K HDRI and the 1K grass PBR set ship. The 2K HDRI would consume most of the remaining
  budget; it is not included, so High/Ultra use the 1K map with a higher environment intensity.
- The fourteen character/animation GLBs total about 7.05 MiB; the CC0 bench, humanoid, grass,
  and HDRI account for the rest.
- Prefer compressed GLB, 1K textures for the working set, and lazy loading. Do not ship an asset just
  because it is free.
- Git LFS is not configured. Do not add it without approval.
- Do not add a CDN or paid asset host. The app serves assets from its own origin.

## Intake checklist

1. Identify the asset and confirm its license on the source page. Save the source URL and author.
2. Inspect the file: valid GLB/PNG/JPEG/HDR, no unexpected extensions, no embedded scripts or
   credentials. For GLB, check `extensionsRequired`; only `KHR_mesh_quantization` and
   `EXT_texture_webp` are allowed.
3. Place it under the appropriate `apps/web/public/assets/` subdirectory.
4. Add a typed entry to `assetManifest.ts` with title, author, source, license, modifications, path,
   and required clips, texture variants, or `clipRole`.
5. Update `THIRD_PARTY_NOTICES.md` with the same attribution.
6. Run `node scripts/verify-assets.mjs`; fix any signature, clip, extension, notice, ignore, or budget
   failure.
7. Run the web tests and build:
   `npx pnpm --filter @the-simsis/web test` and `npx pnpm --filter @the-simsis/web build`.
8. Confirm the production bundle does not include the dev probe and that the asset is copied under
   `dist/assets/`.
9. Update [Rendering and performance](rendering-performance.md) and, when the look changes,
   [07 — Art Bible](../game/art-bible.md).

## Verification

```sh
node scripts/verify-assets.mjs
npx pnpm --filter @the-simsis/web test
npx pnpm --filter @the-simsis/web build
```

Evidence:

- [Asset pipeline evidence](../reviews/TASK-003/phase-3.1-evidence.md)
- [Character-selection evidence](../reviews/TASK-003/character-selection-evidence.md)
- [Phase 3.2 evidence](../reviews/TASK-003/phase-3.2-evidence.md)
- [Phase 3.1 review](../reviews/TASK-003/phase-3.1-review.md)
- [TASK-009 interaction evidence](../reviews/TASK-009/evidence.md)

The latest verifier run (2026-12-07) reported 20 files and 11.57 MiB total, with all checks passing.
The Phase 3.1 review approved the pipeline and recorded follow-ups for cache disposal, phase-aware
budgets, and provenance notes; the later phases addressed the character intake and left the
verifier-not-in-`pnpm check` follow-up open.

## Related sources

- [`assetManifest.ts`](../../apps/web/src/game/loaders/assetManifest.ts) — canonical asset inventory.
- [`THIRD_PARTY_NOTICES.md`](../../THIRD_PARTY_NOTICES.md) — human-readable attribution.
- [`verify-assets.mjs`](../../scripts/verify-assets.mjs) — signatures, clips, extensions, notices,
  raw-source ignore, and budget.
- [`useAssetGLTF.ts`](../../apps/web/src/game/loaders/useAssetGLTF.ts),
  [`usePBRMaterial.ts`](../../apps/web/src/game/loaders/usePBRMaterial.ts), and
  [`CharacterModel.tsx`](../../apps/web/src/game/scene/CharacterModel.tsx) — loaders and runtime use.
- [`AssetProbe.tsx`](../../apps/web/src/game/dev/AssetProbe.tsx) — the dev-only probe.
- [TASK-003 visual upgrade spec](../specs/TASK-003-visual-upgrade.md) — asset policy and phases.
- [TASK-003 character-selection spec](../specs/TASK-003-character-selection.md) — Mixamo intake,
  idle correction, and extension allowlist.
- [Mixamo asset review](../reviews/TASK-003/mixamo-assets-review.md) — user-provided source inventory.
- [Architecture handbook](../LIFE_SIMULATOR_AI_ARCHITECTURE.md) — asset hosting and zero-cost rules.
- [07 — Art Bible](../game/art-bible.md) — visual target and avoid list.
