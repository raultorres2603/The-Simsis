# Assets and Licensing

> **Status:** living
> **Owner:** engineering
> **Last reviewed:** 2026-12-08
> **Source of truth:** `apps/web/src/game/loaders/assetManifest.ts`, `THIRD_PARTY_NOTICES.md`
> **Related spec:** `docs/specs/TASK-003-visual-upgrade.md`, `docs/specs/TASK-003-character-selection.md`, `docs/specs/TASK-004-documentation-system.md`, `docs/specs/TASK-009-interaction-system.md`, `docs/specs/TASK-016-visual-fidelity.md`
> **Related code:** `scripts/verify-assets.mjs`, `apps/web/src/game/loaders/useAssetGLTF.ts`, `apps/web/src/game/scene/CharacterModel.tsx`, `apps/web/src/game/scene/CharacterActionOverlay.tsx`, `apps/web/src/game/loaders/ParkedPBRMaterial.tsx`, `apps/web/src/game/loaders/pbrTextureLifetime.ts`, `scripts/prepare-visual-fidelity-assets.py`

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

The shipped set is **44 files totalling 14,261,218 bytes (13.60 MiB)** under
`apps/web/public/assets/`. The verifier's 2026-12-08 run is the source for the sizes and hashes
below. The absolute cap is **16,329,788 bytes**, a net increase of at most **4,194,304 bytes** over
the 12,135,484-byte pre-TASK-016 baseline.

### CC0 assets

| Asset                  | Author             | Source                                                       | License | File(s)                                                                                                                                                                                                 | Size        | SHA-256                                                            |
| ---------------------- | ------------------ | ------------------------------------------------------------ | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- | ------------------------------------------------------------------ |
| Animated Human         | Quaternius         | Poly Pizza / Quaternius                                      | CC0 1.0 | `models/characters/humanoid.glb`                                                                                                                                                                        | 698,560 B   | `ce4d543e82e455d5a1253798c9759f12b9eec74929ddbca464447eeaa3a42c5d` |
| Bench                  | Quaternius         | Poly Pizza / Quaternius                                      | CC0 1.0 | `models/props/bench.glb`                                                                                                                                                                                | 21,952 B    | `9e923fef29388cca35f8eb473e95bc5ef32fea733682e9e54b6b944e3c055204` |
| Grass Ground           | Charlotte Baglioni | [Poly Haven](https://polyhaven.com/a/grass_ground)           | CC0 1.0 | `textures/grass/grass_ground_diff_1k.jpg`, `grass_ground_nor_gl_1k.jpg`, `grass_ground_rough_1k.jpg`, `grass_ground_albedo_512.webp`, `grass_ground_normal_512.webp`, `grass_ground_roughness_512.webp` | 2,714,680 B | see the TASK-016 inventory and the notices                         |
| Kiara 7 Late-Afternoon | Greg Zaal          | [Poly Haven](https://polyhaven.com/a/kiara_7_late-afternoon) | CC0     | `hdri/kiara_7_late-afternoon_1k.hdr`                                                                                                                                                                    | 1,510,522 B | `d17787e1e404b601e2ec5a2e5910aa739130ad25477d1da8220cec4ca7291eb5` |

The three grass hashes in order are:

- `grass_ground_diff_1k.jpg` — `a79cc5ed65af0f80261b39a383b64a8c5272c5144d724deb43dbc29f0e4cd19b`
- `grass_ground_nor_gl_1k.jpg` — `7000e2ccd479bb7b66dcdf4faef7b47554324566886314ca620cbf03e274e826`
- `grass_ground_rough_1k.jpg` — `111341f948b7e073edf7ac6add8777e1bf10df8959400df3863243e89bbc8c08`

### TASK-016 photographic sources

All sources below were rechecked against the provider licence pages on 2026-12-08 immediately
before download. Poly Haven states that all of its assets are CC0; ambientCG states that all of
its assets are CC0 1.0. Only the exact URLs below were fetched; raw JPG/ZIP files stayed in a
temporary cache outside the repository. The committed result is 24 WebP derivatives prepared by
[`scripts/prepare-visual-fidelity-assets.py`](../../scripts/prepare-visual-fidelity-assets.py):
Lanczos resizing; WebP quality 88/95/90 with method 6; Rec.709 luma normalization to the stated
grayscale range for palette-controlled albedo; the exact car-paint crop; foliage alpha composition
with four-pixel RGB dilation; and metadata stripping.

| Asset            | Author                                                       | Source page                                | License                                                        | Retrieved (UTC)                     | Files                                                                                                                                                                                    |
| ---------------- | ------------------------------------------------------------ | ------------------------------------------ | -------------------------------------------------------------- | ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Asphalt Floor    | eye-candy.xyz                                                | <https://polyhaven.com/a/asphalt_floor>    | CC0 1.0 — <https://creativecommons.org/publicdomain/zero/1.0/> | 2026-12-08                          | `asphalt_floor_albedo_1024.webp`, `asphalt_floor_albedo_512.webp`, `asphalt_floor_normal_512.webp`, `asphalt_floor_roughness_512.webp`                                                   |
| Pavement 01      | Rob Tuytel                                                   | <https://polyhaven.com/a/pavement_01>      | CC0 1.0 — <https://creativecommons.org/publicdomain/zero/1.0/> | 2026-12-08                          | `pavement_01_albedo_1024.webp`, `pavement_01_albedo_512.webp`, `pavement_01_normal_512.webp`, `pavement_01_roughness_512.webp`                                                           |
| Beige Wall 001   | Dimitrios Savva (photography) and Rico Cilliers (processing) | <https://polyhaven.com/a/beige_wall_001>   | CC0 1.0 — <https://creativecommons.org/publicdomain/zero/1.0/> | 2026-12-08                          | `beige_wall_001_albedo_1024.webp`, `beige_wall_001_albedo_512.webp`, `beige_wall_001_normal_512.webp`, `beige_wall_001_roughness_512.webp`                                               |
| Bark Brown 02    | Rob Tuytel                                                   | <https://polyhaven.com/a/bark_brown_02>    | CC0 1.0 — <https://creativecommons.org/publicdomain/zero/1.0/> | 2026-12-08                          | `bark_brown_02_albedo_512.webp`, `bark_brown_02_normal_512.webp`, `bark_brown_02_roughness_512.webp`                                                                                     |
| Blue Metal Plate | Rob Tuytel                                                   | <https://polyhaven.com/a/blue_metal_plate> | CC0 1.0 — <https://creativecommons.org/publicdomain/zero/1.0/> | 2026-12-08                          | `car_paint_albedo_512.webp`, `car_paint_normal_512.webp`, `car_paint_roughness_512.webp`                                                                                                 |
| Leaf Set 001     | ambientCG                                                    | <https://ambientcg.com/a/LeafSet001>       | CC0 1.0 — <https://creativecommons.org/publicdomain/zero/1.0/> | 2026-12-08                          | `leaf_cluster_albedo_alpha_512.webp`, `leaf_cluster_normal_512.webp`, `leaf_cluster_roughness_512.webp`                                                                                  |
| Grass Ground     | Charlotte Baglioni                                           | <https://polyhaven.com/a/grass_ground>     | CC0 1.0 — <https://creativecommons.org/publicdomain/zero/1.0/> | 2026-12-06 (JPG), 2026-12-08 (WebP) | `grass_ground_diff_1k.jpg`, `grass_ground_nor_gl_1k.jpg`, `grass_ground_rough_1k.jpg`, `grass_ground_albedo_512.webp`, `grass_ground_normal_512.webp`, `grass_ground_roughness_512.webp` |

Exact download URLs are recorded per asset in
[`THIRD_PARTY_NOTICES.md`](../../THIRD_PARTY_NOTICES.md) and
[`asset-provenance.json`](../reviews/TASK-016/asset-provenance.json).

### TASK-016 derived texture inventory

| File                                                          | Dimensions |  Bytes | SHA-256                                                            |
| ------------------------------------------------------------- | ---------- | -----: | ------------------------------------------------------------------ |
| `/assets/textures/road/asphalt_floor_albedo_1024.webp`        | 1024×1024  | 452256 | `57fdd08842cf4e48587188128c3b389fb9b2298ad3a3564dce9ca75b40ac55d2` |
| `/assets/textures/road/asphalt_floor_albedo_512.webp`         | 512×512    | 104438 | `3813ff3cee83d898db2b73a1954574c6687a3cd793dec467956d4abbe086098b` |
| `/assets/textures/road/asphalt_floor_normal_512.webp`         | 512×512    | 162376 | `1e4c3fe3a0e997513c3b4631160c4dbc321774c112c0a0b1c4189dc2a038dd01` |
| `/assets/textures/road/asphalt_floor_roughness_512.webp`      | 512×512    |  20958 | `3b4e797d93e7a19e79c6e851d84f9de5ea4706c9bbc40c62b1c3e309041782b7` |
| `/assets/textures/pavement/pavement_01_albedo_1024.webp`      | 1024×1024  | 296606 | `a36ca3db718d8b40f907b33c7a6a332f79f8e60597210eed1b35f0debf1b795f` |
| `/assets/textures/pavement/pavement_01_albedo_512.webp`       | 512×512    |  82320 | `2a2437cf1e83b3e400feae9260a5833f992aff582664b3c478b164f35dea34f5` |
| `/assets/textures/pavement/pavement_01_normal_512.webp`       | 512×512    |  79542 | `d6099f2d030fca6dc8b576cff2814c325e65f923bd430e464430f4a39fdc513d` |
| `/assets/textures/pavement/pavement_01_roughness_512.webp`    | 512×512    |  61862 | `658915d8a225df3a1434b348f8f537b5bfabb119db3b0ac4f5d5ae7eab27e6c5` |
| `/assets/textures/facade/beige_wall_001_albedo_1024.webp`     | 1024×1024  | 161186 | `4c7c007031dae921f7080b8b76244588a646f13e28842053ce933ea246f1721c` |
| `/assets/textures/facade/beige_wall_001_albedo_512.webp`      | 512×512    |  41694 | `1ea11dc1a67c4728273ef34e1d2b6d1e32e29d34c98a45f6f75ca5edb700adf9` |
| `/assets/textures/facade/beige_wall_001_normal_512.webp`      | 512×512    |  40992 | `cd14b3f217742cfb63f83d70708391372dbf5fc4342c0a6e6a8768128899fa41` |
| `/assets/textures/facade/beige_wall_001_roughness_512.webp`   | 512×512    |  29394 | `dce307eeeae588b930ebfba74172c8316780e726a3345b5f49a1dfe87f9ec6f5` |
| `/assets/textures/grass/grass_ground_albedo_512.webp`         | 512×512    |  56298 | `f8ef3a8906953549348a687380001f6aaff2c22288b8d18157867f25a7252cf3` |
| `/assets/textures/grass/grass_ground_normal_512.webp`         | 512×512    | 141334 | `e33456240287e32088c3600219c31b29b392d2e703fdec910dc5c903ff7ecbab` |
| `/assets/textures/grass/grass_ground_roughness_512.webp`      | 512×512    |   1758 | `787e5be80e6b0722b850a0f7e78b5c8ffec68ff4b7d6e85a253507e307a6f718` |
| `/assets/textures/bark/bark_brown_02_albedo_512.webp`         | 512×512    |  94786 | `5f97f37a2c2c2ab1d20f147c8a1674a35a3087faf97ff8d64996f5e1ba76efba` |
| `/assets/textures/bark/bark_brown_02_normal_512.webp`         | 512×512    | 156666 | `cbb9668b9ce7f313d403616d156361eb1255e9746ed4bef4e8a57c31e9be4c02` |
| `/assets/textures/bark/bark_brown_02_roughness_512.webp`      | 512×512    |  56698 | `4ba5c8bd7f71edd6e138903256e2ee4ce03e69a5646d0fd1bf1e566ff57a8440` |
| `/assets/textures/car/car_paint_albedo_512.webp`              | 512×512    |  20808 | `fda1fa30e943c8451d601faae3f2bf0f685cb4cea5e2fca4477fe4b469e3bb04` |
| `/assets/textures/car/car_paint_normal_512.webp`              | 512×512    |   6048 | `194fcce6d7f1aa307876dd91215419d2ff6d7b60d8f7a9bf3273c938909de285` |
| `/assets/textures/car/car_paint_roughness_512.webp`           | 512×512    |   1116 | `9e4c7ea46f1d6f89e77810cb5fbbbf921db853d6e59a784a51f914e78c7e8daf` |
| `/assets/textures/foliage/leaf_cluster_albedo_alpha_512.webp` | 512×512    |  28750 | `a1dbe0c1011119c05e646155e3f738d1c730daba4ed853ff8d6f5d011d5d8a07` |
| `/assets/textures/foliage/leaf_cluster_normal_512.webp`       | 512×512    |  21236 | `1d77318823f9754d9e21d522bee5f1863ecb17a2ea5cd208e947504f670cff22` |
| `/assets/textures/foliage/leaf_cluster_roughness_512.webp`    | 512×512    |   6612 | `8527ac7d8b79e983189e438410d98a205b1c1d04a634eec77ff57db743dab7ee` |

The 24 derivatives total **2,125,734 bytes**; the full asset tree is 44 files and
**14,261,218 bytes** (13.60 MiB).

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
- textures are JPEGs or WebPs with plausible dimensions, power-of-two WebP sizes, the 512/1024
  dimension implied by each new filename, and a real alpha channel in the foliage albedo;
- the HDR is a Radiance file;
- every manifest path is unique, the filesystem contains no unlisted public asset, and the total is
  at most 16,329,788 bytes (net +4 MiB) with every §4.7 group cap and the 5 MiB per-file cap;
- the seven photographic entries carry `retrievedAt` and HTTPS `downloadUrls`, use license
  `CC0 1.0`, and the notices reference every file, title, author, source, and license;
- `.gitignore` and `.containerignore` do not exclude the public asset directory and do exclude the
  raw `assets-src` tree.

The verifier is a local script and is not wired into `pnpm check` or CI. Run it explicitly after an
asset change. Wiring it into the gate is a known follow-up, not a current guarantee.

## TASK-016 preparation utility

`scripts/prepare-visual-fidelity-assets.py` is an opt-in host utility, never imported by the app,
build, container, or quality gate. It uses only Python 3 and Pillow (12.3.0 on the preparation host),
installs nothing, downloads only the literal CC0 URLs in the specification into a caller-selected
temporary cache, verifies JPEG/ZIP structure, and fails closed without
`--confirm-cc0-review YYYY-MM-DD`. It writes the 24 WebP derivatives and a JSON provenance report
containing the actual UTC download dates, source URLs, transformations, dimensions, bytes, and
SHA-256 values. Cached files keep their original retrieval date on a re-run. The committed result
builds and runs without Python. The regeneration command is:

```sh
python3 scripts/prepare-visual-fidelity-assets.py \
  --cache /tmp/opencode/task016-assets \
  --output apps/web/public/assets/textures \
  --provenance docs/reviews/TASK-016/asset-provenance.json \
  --confirm-cc0-review 2026-12-08
```

## Repository hygiene

- `assets-src/` is ignored by `.gitignore` and `.containerignore`; `git ls-files assets-src` returns
  nothing.
- The raw source tree is about 124 MB on disk. It is untracked from the current index, but it remains
  in prior Git history because removing it requires a destructive history rewrite that is not
  authorized.
- Only optimized files under `apps/web/public/assets/` ship. Do not copy raw FBX, source textures, or
  the entire `assets-src` tree into the public directory or the image build context.

## Scale guardrails

- The verifier enforces the exact 16,329,788-byte absolute cap, the 4 MiB net-increase cap, the
  seven per-group caps, and a 5 MiB per-file cap.
- Only the 1K HDRI and the 1K/512 grass PBR sets ship. The 2K HDRI would consume most of the
  remaining budget; it is not included, so High/Ultra use the 1K map with a higher environment
  intensity.
- The fourteen character/animation GLBs total about 7.05 MiB; the CC0 bench, humanoid, grass,
  HDRI, and the 24 TASK-016 derivatives account for the rest.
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

The latest verifier run (2026-12-08) reported 44 files and 14,261,218 bytes total, with all checks
passing.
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
