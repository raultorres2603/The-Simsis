# Assets and Licensing

> **Status:** living
> **Owner:** engineering
> **Last reviewed:** 2026-12-08
> **Source of truth:** `apps/web/src/game/loaders/assetManifest.ts`, `THIRD_PARTY_NOTICES.md`
> **Related spec:** `docs/specs/TASK-003-visual-upgrade.md`, `docs/specs/TASK-003-character-selection.md`, `docs/specs/TASK-004-documentation-system.md`, `docs/specs/TASK-009-interaction-system.md`, `docs/specs/TASK-016-visual-fidelity.md`, `docs/specs/TASK-017-prop-fidelity.md`
> **Related code:** `scripts/verify-assets.mjs`, `apps/web/src/game/loaders/useAssetGLTF.ts`, `apps/web/src/game/scene/CharacterModel.tsx`, `apps/web/src/game/scene/CharacterActionOverlay.tsx`, `apps/web/src/game/loaders/ParkedPBRMaterial.tsx`, `apps/web/src/game/loaders/pbrTextureLifetime.ts`, `scripts/prepare-visual-fidelity-assets.py`, `scripts/prepare-prop-fidelity-assets.py`, `scripts/fetch-prop-fidelity-scripted.py`, `apps/web/src/game/scene/propMaterials.ts`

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
- **ShareTextures is manual-intake only:** the six TASK-017 ShareTextures groups were obtained by
  ordinary interactive browser download from named asset pages. No script, automation, API, hotlink,
  direct-file URL, Patreon, or Google Drive flow is permitted. Raw archives stay outside Git and the
  container context; only transformed WebP derivatives ship. See
  [ADR-0005](../adr/ADR-0005-sharetextures-manual-intake.md).
- **No user-generated assets:** there is no upload, URL import, or custom texture path.
- **No secrets in assets:** asset files must not contain credentials, tokens, personal data, or
  unexpected embedded scripts. Inspect downloaded files before committing.
- **Attribution is part of the change:** a new asset is not complete until the manifest, notices,
  and verifier all agree.

## Current inventory

The shipped set is **68 files totalling 16,253,850 bytes (15.50 MiB)** under
`apps/web/public/assets/`. The verifier's 2026-12-08 TASK-017 run is the source for the sizes and
hashes below. The absolute cap is **20,524,092 bytes** (the 16,329,788-byte TASK-016 cap plus a
4,194,304-byte net increase). The post-TASK-016 baseline is 44 files and 14,261,218 bytes, so the
effective ceiling is **18,455,522 bytes**; the current tree leaves 4,270,242 bytes unused under the
absolute cap (2,201,672 under the effective ceiling).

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

The TASK-016 24 derivatives total **2,125,734 bytes**; the post-TASK-016 tree was 44 files and
**14,261,218 bytes**.

### TASK-017 photographic sources

The six ShareTextures groups were obtained manually on 2026-12-08 from the exact asset pages below;
raw archives stayed outside the repository. The scripted `Playground Sand` source was fetched from
the literal Poly Haven URLs in spec §4.4. The garden albedo is derived from the already shipped
Leaf Set 001 albedo. Every source was checked with the exact received-file hashes recorded in the
manifest and [`asset-provenance.json`](../reviews/TASK-017/asset-provenance.json).

| Asset            | Author                                                          | Source page                                                 | Intake method      | Retrieved  | License                                                        |
| ---------------- | --------------------------------------------------------------- | ----------------------------------------------------------- | ------------------ | ---------- | -------------------------------------------------------------- |
| Roof 10          | M.Tolga Arslan (processing), Ozgen Karagol Arslan (photography) | <https://www.sharetextures.com/textures/roof/roof-10>       | manual-browser     | 2026-12-08 | CC0 1.0 — <https://creativecommons.org/publicdomain/zero/1.0/> |
| Anigre 1         | M.Tolga Arslan (processing), Ozgen Karagol Arslan (photography) | <https://www.sharetextures.com/textures/wood/anigre-1>      | manual-browser     | 2026-12-08 | CC0 1.0 — <https://creativecommons.org/publicdomain/zero/1.0/> |
| Plaster 51       | M.Tolga Arslan (processing)                                     | <https://www.sharetextures.com/textures/plaster/plaster-51> | manual-browser     | 2026-12-08 | CC0 1.0 — <https://creativecommons.org/publicdomain/zero/1.0/> |
| Iron 1           | M.Tolga Arslan (processing)                                     | <https://www.sharetextures.com/textures/metal/iron-1>       | manual-browser     | 2026-12-08 | CC0 1.0 — <https://creativecommons.org/publicdomain/zero/1.0/> |
| Fabric 175       | M.Tolga Arslan (processing), Ozgen Karagol Arslan (photography) | <https://www.sharetextures.com/textures/fabric/fabric-175>  | manual-browser     | 2026-12-08 | CC0 1.0 — <https://creativecommons.org/publicdomain/zero/1.0/> |
| Ground 18        | M.Tolga Arslan (processing)                                     | <https://www.sharetextures.com/textures/ground/ground-18>   | manual-browser     | 2026-12-08 | CC0 1.0 — <https://creativecommons.org/publicdomain/zero/1.0/> |
| Playground Sand  | eye-candy.xyz                                                   | <https://polyhaven.com/a/playground_sand>                   | scripted-download  | 2026-12-08 | CC0 1.0 — <https://creativecommons.org/publicdomain/zero/1.0/> |
| Leaf Surface 512 | ambientCG                                                       | <https://ambientcg.com/a/LeafSet001>                        | repository-derived | 2026-12-08 | CC0 1.0 — <https://creativecommons.org/publicdomain/zero/1.0/> |

The ShareTextures terms and license pages were reviewed on 2026-12-08. Terms §1 dedicates the
downloadable assets under CC0 1.0 and permits modification and distribution; the same terms prohibit
automated/bulk downloading, API use, hotlinking, direct-download redistribution, and embedded
download flows. The project complies with the stricter combined reading: manual named-page intake,
transformed derivatives only, no direct file URLs, and no runtime contact. This document therefore
records **asset pages only** for ShareTextures; it does not list a direct asset-file URL.

Normal convention: the received ShareTextures normal maps were measured against their supplied
height maps and found to use the DirectX −Y convention. The offline converter inverts the green
channel once so every shipped normal is OpenGL +Y; this is recorded per group in the provenance.
The scripted Poly Haven sand normal is already OpenGL +Y.

### TASK-017 derived texture inventory

| File                                                          | Dimensions |  Bytes | SHA-256                                                            |
| ------------------------------------------------------------- | ---------- | -----: | ------------------------------------------------------------------ |
| `/assets/textures/roof/clay_roof_albedo_1024.webp`            | 1024×1024  | 255394 | `b8a9aca05bcbc39fbb38b04c0c30e858c3986e40d07f052c48245cbf96df0626` |
| `/assets/textures/roof/clay_roof_albedo_512.webp`             | 512×512    |  69660 | `d1c4cf4408d30a4a3c7509d2c36763507bef36e39d1b36f63568e033f12ea51c` |
| `/assets/textures/roof/clay_roof_normal_512.webp`             | 512×512    |  66674 | `2083ff6d0459a05d209dfbaca7b0fc3358550bb954d99384587f2a2c850900e3` |
| `/assets/textures/roof/clay_roof_roughness_512.webp`          | 512×512    |   9044 | `d7cda9dc442fb10fe10d91c2934d1660140d7ba4481a5be42db95d775e3e294b` |
| `/assets/textures/wood/fine_wood_albedo_1024.webp`            | 1024×1024  | 425104 | `961837862df1840f62ba49c64a5b71ab94600b8e5e5df297fdaff82998387796` |
| `/assets/textures/wood/fine_wood_albedo_512.webp`             | 512×512    | 106900 | `dc5da249a6411d9e7e0675c80dd0ec027188fe90ac4a0911c14d65b464b14eb1` |
| `/assets/textures/wood/fine_wood_normal_512.webp`             | 512×512    |  28366 | `73bfd67149251adb6d68716fca0817c4efc2df33cbfb5f057f20afb305540895` |
| `/assets/textures/wood/fine_wood_roughness_512.webp`          | 512×512    |  49410 | `d176b5cbc863bca3dd9e6cde6be0f8bf704039e4cd1b619abce21cc22f27f41f` |
| `/assets/textures/masonry/mineral_plaster_albedo_512.webp`    | 512×512    |    526 | `db0eb5b0808196a9a9027588cb96f6ade05c8928867bf30603d6ac384936de53` |
| `/assets/textures/masonry/mineral_plaster_normal_512.webp`    | 512×512    |  89060 | `2ffc443f33da3a8f9d1d836472de5ac71ef9e65105629b6e881829c2fdafb893` |
| `/assets/textures/masonry/mineral_plaster_roughness_512.webp` | 512×512    |  38624 | `7bcc303d1a64b61b4da3a5df8c435c29c207af8c7603885c2fc9ea2a1a3b2f21` |
| `/assets/textures/metal/brushed_metal_albedo_512.webp`        | 512×512    |  87454 | `b280a1aab74922603dc325edd7a0c3ac70634435441e0c24570897a43655a146` |
| `/assets/textures/metal/brushed_metal_normal_512.webp`        | 512×512    |   2618 | `a5528f36c03b59fcf2d72bba098d63a2f33b4ec074886edd5953061b073c5c5c` |
| `/assets/textures/metal/brushed_metal_roughness_512.webp`     | 512×512    |  28062 | `34a439210d8af7f9dc04c5b8da0fef15cd9b743016b1081ac3faf46268297d81` |
| `/assets/textures/fabric/linen_albedo_512.webp`               | 512×512    | 114696 | `f7e0d08f41f18619c52769d0c4f2b1be599dec1b308d459ad67b4cfb4887a603` |
| `/assets/textures/fabric/linen_normal_512.webp`               | 512×512    | 133358 | `f6818857cfda6c07ffe750d7ac6eb31a4af960f07b8f7fb2f8501d57d2dafb1e` |
| `/assets/textures/fabric/linen_roughness_512.webp`            | 512×512    |  34604 | `e2f78e7d3cb8b862285d422b45a379d7f20456f1eac3e716bb025ef3f39a34eb` |
| `/assets/textures/soil/brown_soil_albedo_512.webp`            | 512×512    |  83424 | `020734f0c640abe0e2f53805f5d0f6fcd711cb2d84c5e82071775481e0ed2197` |
| `/assets/textures/soil/brown_soil_normal_512.webp`            | 512×512    |  84448 | `ce0fa21cf69351cc736e2e62480a98c45987ce3a82cced1297e861f1115fa2f1` |
| `/assets/textures/soil/brown_soil_roughness_512.webp`         | 512×512    |  14828 | `79ce6611baed8abd3de4af0521e32738cce8ccefa7cf37abf0e975aa9c400d04` |
| `/assets/textures/sand/playground_sand_albedo_512.webp`       | 512×512    |  94296 | `e6f4cf348b52e8a6bcb5627352005a49dd98aa4313ddf6c708944f93ae9d7e5a` |
| `/assets/textures/sand/playground_sand_normal_512.webp`       | 512×512    | 147486 | `45ea0daff03402c4da29c259f1140b01c72f2a55d7820ef79cd957566b161026` |
| `/assets/textures/sand/playground_sand_roughness_512.webp`    | 512×512    |   2206 | `363fe486286b826badbc695e2853afcef1d96b1c96ea34cb08ef6e51f7b5df8c` |
| `/assets/textures/garden/leaf_surface_albedo_512.webp`        | 512×512    |  26390 | `b79b73bada541904bcde0a23b70f5575e27e7cfd450599a614f4e89b5c609f0f` |

The 24 TASK-017 derivatives total **1,992,632 bytes**. The eight TASK-017 group caps sum to exactly
**4,194,304 bytes**, and no group may borrow another group's cap. The garden entry references the two
existing foliage data URLs, so `getAllAssetPaths()` counts those files once and returns exactly 68
paths.

### TASK-017 manual intake and offline conversion

The manual workflow is the one recorded in
[ADR-0005](../adr/ADR-0005-sharetextures-manual-intake.md): visit only the named asset pages, review
the CC0 indication and the current terms, choose the ordinary 1K download, and save the archive into
`<source-dir>/sharetextures/<group>/`. Never use "easy download", early access, Patreon, a cloud
mirror, a 2K/4K pack, or a similar-assets page. The scripted fetcher
(`scripts/fetch-prop-fidelity-scripted.py`) handles only the exact Poly Haven sand/fallback URLs and
never contacts ShareTextures.

The offline converter (`scripts/prepare-prop-fidelity-assets.py`) has a required `--source-dir` and
**no network capability**. It validates the selection record (frozen group, exact asset page,
retrieval/review dates, downloader note, received hashes, no direct ShareTextures URL), rejects
unexpected archive members, encryption, absolute paths, drive letters, `..`, backslashes, symlinks,
nested archives, duplicate case-insensitive names, oversized or decompression-bomb images, and
truncated JPEG/PNG/WebP input. It reads only the basecolor/normal/roughness members into memory and
writes the exact §4.6 paths. The garden derivative fills every transparent/semitransparent pixel
from the nearest originally opaque RGB with an exact Euclidean distance transform, removes alpha,
and preserves the existing normalized luma. The utility fails closed on any group or total cap.

Regeneration command (only when intentionally regenerating; the committed app builds without
Python):

```sh
python3 scripts/fetch-prop-fidelity-scripted.py \
  --source-dir /tmp/opencode/task017-assets \
  --selection /tmp/opencode/task017-assets/source-selection.json \
  --groups sand --review-date 2026-12-08

python3 scripts/prepare-prop-fidelity-assets.py \
  --source-dir /tmp/opencode/task017-assets \
  --output apps/web/public/assets/textures \
  --provenance docs/reviews/TASK-017/asset-provenance.json \
  --confirm-cc0-review 2026-12-08
```

The sanitized decision record is
[`source-selection.json`](../reviews/TASK-017/source-selection.json); raw archives remain outside
Git. The Python negative/no-network suite is
`python3 scripts/test_prepare_prop_fidelity_assets.py`.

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
  dimension implied by each new filename, a real alpha channel only in the foliage albedo, and an
  opaque RGB garden albedo;
- the HDR is a Radiance file;
- exactly 68 unique files ship; every manifest path is unique; the filesystem contains no unlisted
  public asset; the total is at most 20,524,092 bytes (net +4,194,304) with every TASK-016 and
  TASK-017 group cap and the 5 MiB per-file cap; the eight TASK-017 caps sum to 4,194,304;
- every photographic entry carries provider and intake-method provenance; ShareTextures entries use
  the exact asset page, CC0 1.0, a sanitized downloader note, and received-file hashes, and expose no
  `downloadUrls`; scripted entries use the exact §4.4 URLs; the garden entry retains the Leaf Set 001
  source and reuses the foliage data paths;
- no direct ShareTextures asset-file URL appears in the manifest, notices,
  `source-selection.json`, or `asset-provenance.json`;
- the notices reference every file, title, author, source, and license, and the verifier rejects raw
  PNG/ZIP public files and any JPEG beyond the four legacy grass maps;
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

- The verifier enforces the exact 20,524,092-byte absolute cap, the 4,194,304-byte net-increase cap,
  exactly 68 unique files, the fifteen per-group caps, and a 5 MiB per-file cap.
- TASK-017 payload arithmetic: one 512 RGBA8+mip texture is 1,398,102 B; a 512 three-map set is
  4,194,306 B; a 1024 albedo plus two 512 data maps is 8,388,610 B. The Low net payload is
  7 × 4,194,306 + 1,398,102 = 30,758,244 B (29.33 MiB); the Medium/High/Ultra net payload is
  2 × 8,388,610 + 5 × 4,194,306 + 1,398,102 = 39,146,852 B (37.33 MiB). The measured scene estimate
  is lower because the replaced procedural 256×256 maps leave the scene: Low is +21.0 MiB,
  Medium/High/Ultra +29.0 MiB.
- Only the 1K HDRI and the 1K/512 photographic sets ship. The eight TASK-017 caps sum to exactly
  4,194,304 bytes; no group may borrow another's cap. No 2K/4K, KTX2, or new model ships.
- The fourteen character/animation GLBs total about 7.05 MiB; the CC0 bench, humanoid, grass, HDRI,
  and the 24 TASK-016 + 24 TASK-017 derivatives account for the rest.
- Prefer compressed GLB, 1K textures for the working set, and lazy loading. Do not ship an asset just
  because it is free.
- Git LFS is not configured. Do not add it without approval.
- Do not add a CDN or paid asset host. The app serves assets from its own origin.

## Intake checklist

1. Identify the asset and confirm its license on the source page. Save the source URL and author.
2. Inspect the file: valid GLB/PNG/JPEG/HDR, no unexpected extensions, no embedded scripts or
   credentials. For GLB, check `extensionsRequired`; only `KHR_mesh_quantization` and
   `EXT_texture_webp` are allowed. For ShareTextures, use the manual named-page workflow in
   [ADR-0005](../adr/ADR-0005-sharetextures-manual-intake.md) and never record a direct file URL.
3. Place it under the appropriate `apps/web/public/assets/` subdirectory (or run the offline
   converter for a photographic group).
4. Add a typed entry to `assetManifest.ts` with title, author, source, license, modifications, path,
   and required clips, texture variants, or `clipRole`; photographic entries also carry provider,
   intake method, dates, and received/derived evidence.
5. Update `THIRD_PARTY_NOTICES.md` with the same attribution, and the TASK-017 provenance files when
   regenerating.
6. Run `node scripts/verify-assets.mjs`; fix any signature, provenance, direct-URL, notice, ignore,
   or budget failure.
7. Run the web tests and build:
   `npx pnpm --filter @the-simsis/web test` and `npx pnpm --filter @the-simsis/web build`.
8. Confirm the production bundle does not include the dev probe and that the asset is copied under
   `dist/assets/`.
9. Update [Rendering and performance](rendering-performance.md) and, when the look changes,
   [07 — Art Bible](../game/art-bible.md).

## Verification

```sh
node scripts/verify-assets.mjs
python3 scripts/test_prepare_prop_fidelity_assets.py
npx pnpm --filter @the-simsis/web test
npx pnpm --filter @the-simsis/web build
```

Evidence:

- [Asset pipeline evidence](../reviews/TASK-003/phase-3.1-evidence.md)
- [Character-selection evidence](../reviews/TASK-003/character-selection-evidence.md)
- [Phase 3.2 evidence](../reviews/TASK-003/phase-3.2-evidence.md)
- [Phase 3.1 review](../reviews/TASK-003/phase-3.1-review.md)
- [TASK-009 interaction evidence](../reviews/TASK-009/evidence.md)
- [TASK-017 evidence](../reviews/TASK-017/evidence.md)

The latest verifier run (2026-12-08, TASK-017) reported **68 files, 16,253,850 bytes**, every group
under cap, a net increase of 1,992,632 bytes, and `All checks passed.` The TASK-017 Python suite
passes 24 tests with socket creation disabled during the valid conversion. The Phase 3.1 review
approved the pipeline and recorded follow-ups for cache disposal, phase-aware budgets, and
provenance notes; the later phases addressed the character intake and left the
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
- [`propMaterials.ts`](../../apps/web/src/game/scene/propMaterials.ts) — canonical TASK-017 material presets.
- [`prepare-prop-fidelity-assets.py`](../../scripts/prepare-prop-fidelity-assets.py) and
  [`fetch-prop-fidelity-scripted.py`](../../scripts/fetch-prop-fidelity-scripted.py) — TASK-017 offline
  converter and scripted fetcher.
- [ADR-0005](../adr/ADR-0005-sharetextures-manual-intake.md) — manual provider-access policy.
- [TASK-017 source selection](../reviews/TASK-017/source-selection.json) and
  [provenance](../reviews/TASK-017/asset-provenance.json).
- [TASK-003 visual upgrade spec](../specs/TASK-003-visual-upgrade.md) — asset policy and phases.
- [TASK-003 character-selection spec](../specs/TASK-003-character-selection.md) — Mixamo intake,
  idle correction, and extension allowlist.
- [Mixamo asset review](../reviews/TASK-003/mixamo-assets-review.md) — user-provided source inventory.
- [Architecture handbook](../LIFE_SIMULATOR_AI_ARCHITECTURE.md) — asset hosting and zero-cost rules.
- [07 — Art Bible](../game/art-bible.md) — visual target and avoid list.
