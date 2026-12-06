# Third-Party Notices

This project uses the following third-party assets under their respective licenses. Every file
shipped under `apps/web/public/assets/` is listed here with its author, source, license, and
modifications. The canonical machine-readable inventory is
`apps/web/src/game/loaders/assetManifest.ts`; `scripts/verify-assets.mjs` checks that every manifest
file exists, has the expected signature, and is referenced in this document.

Last updated: 2026-12-06 for TASK-006.

## 3D Models

| Asset          | Author / copyright holder | Source                                                                         | License                                                        | Files          | Modifications                                                                                                                                                                                                                                                                                                               |
| -------------- | ------------------------- | ------------------------------------------------------------------------------ | -------------------------------------------------------------- | -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Animated Human | Quaternius                | <https://poly.pizza/m/c3Ibh9I3udk> (original author: <https://quaternius.com>) | CC0 1.0 — <https://creativecommons.org/publicdomain/zero/1.0/> | `humanoid.glb` | None by this project. The GLB is used as downloaded from Poly Pizza; Poly Pizza converted the original FBX to GLB. The file has no `extensionsUsed` or `extensionsRequired` entries. Embedded clips: ArmatureAction.002, Death, Idle, Jump, Punch, Run, Walk, Working (the source names carry a `Human Armature\|` prefix). |
| Bench          | Quaternius                | <https://poly.pizza/m/jLxjFxFRpw> (original author: <https://quaternius.com>)  | CC0 1.0 — <https://creativecommons.org/publicdomain/zero/1.0/> | `bench.glb`    | None by this project. The GLB is used as downloaded from Poly Pizza; Poly Pizza converted the original FBX to GLB. The file has no `extensionsUsed` or `extensionsRequired` entries.                                                                                                                                        |

### Mixamo characters and animations

| Asset     | Author / copyright holder | Source                    | License                                                                       | Files           | Modifications                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| --------- | ------------------------- | ------------------------- | ----------------------------------------------------------------------------- | --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Remy      | Mixamo (Adobe)            | <https://www.mixamo.com/> | Mixamo License — <https://helpx.adobe.com/creative-cloud/faq/mixamo-faq.html> | `remy.glb`      | User-provided `Remy.fbx` converted to glTF 2.0 with assimp, then optimized with glTF Transform v4.5.1 using float positions (no quantization), WebP textures at 1024 px, and separate named meshes/materials (`Shoes`, `Tops`, `Bottoms`, `Hair`, `Body`, `Eyelashes`, `Eyes`). The embedded `mixamo.com` clip is a seated pose and is not used for playback; idle comes from the separate idle file. At runtime only quaternion tracks play; root translation and scale are removed.                       |
| Kate      | Mixamo (Adobe)            | <https://www.mixamo.com/> | Mixamo License — <https://helpx.adobe.com/creative-cloud/faq/mixamo-faq.html> | `kate.glb`      | User-provided `Kate.fbx` converted to glTF 2.0 with assimp, then optimized with glTF Transform v4.5.1 using float positions (no quantization), WebP textures at 1024 px, and separate named meshes/materials (`Ch21_Pants`, `Ch21_Shirt`, `Ch21_Body`, `Ch21_Shoes`, `Ch21_Eyelasshes`, `Ch21_Hair`). The embedded `mixamo.com` clip is a seated pose and is not used for playback; idle comes from the separate idle file. At runtime only quaternion tracks play; root translation and scale are removed. |
| Remy Idle | Mixamo (Adobe)            | <https://www.mixamo.com/> | Mixamo License — <https://helpx.adobe.com/creative-cloud/faq/mixamo-faq.html> | `remy-idle.glb` | User-provided `idle.fbx` (male locomotion) converted to glTF 2.0 with assimp and recompressed with glTF Transform v4.5.1 without geometry or texture compression to preserve keyframes. The clip was renamed `Idle`. At runtime only quaternion tracks play; root translation and scale are removed and assimp helper-node rotations are remapped to their base bones.                                                                                                                                      |
| Kate Idle | Mixamo (Adobe)            | <https://www.mixamo.com/> | Mixamo License — <https://helpx.adobe.com/creative-cloud/faq/mixamo-faq.html> | `kate-idle.glb` | User-provided `idle.fbx` (female locomotion) converted to glTF 2.0 with assimp and recompressed with glTF Transform v4.5.1 without geometry or texture compression to preserve keyframes. The clip was renamed `Idle`. At runtime only quaternion tracks play; root translation and scale are removed and assimp helper-node rotations are remapped to their base bones.                                                                                                                                    |
| Remy Walk | Mixamo (Adobe)            | <https://www.mixamo.com/> | Mixamo License — <https://helpx.adobe.com/creative-cloud/faq/mixamo-faq.html> | `remy-walk.glb` | User-provided `walking.fbx` (male locomotion) converted to glTF 2.0 with assimp and recompressed with glTF Transform v4.5.1 without geometry or texture compression to preserve keyframes. The clip was renamed `Walk`. At runtime only quaternion tracks play; root translation and scale are removed and assimp helper-node rotations are remapped to their base bones.                                                                                                                                   |
| Remy Run  | Mixamo (Adobe)            | <https://www.mixamo.com/> | Mixamo License — <https://helpx.adobe.com/creative-cloud/faq/mixamo-faq.html> | `remy-run.glb`  | User-provided `running.fbx` (male locomotion) converted to glTF 2.0 with assimp and recompressed with glTF Transform v4.5.1 without geometry or texture compression to preserve keyframes. The clip was renamed `Run`. At runtime only quaternion tracks play; root translation and scale are removed and assimp helper-node rotations are remapped to their base bones.                                                                                                                                    |
| Kate Walk | Mixamo (Adobe)            | <https://www.mixamo.com/> | Mixamo License — <https://helpx.adobe.com/creative-cloud/faq/mixamo-faq.html> | `kate-walk.glb` | User-provided `walking.fbx` (female locomotion) converted to glTF 2.0 with assimp and recompressed with glTF Transform v4.5.1 without geometry or texture compression to preserve keyframes. The clip was renamed `Walk`. At runtime only quaternion tracks play; root translation and scale are removed and assimp helper-node rotations are remapped to their base bones.                                                                                                                                 |
| Kate Run  | Mixamo (Adobe)            | <https://www.mixamo.com/> | Mixamo License — <https://helpx.adobe.com/creative-cloud/faq/mixamo-faq.html> | `kate-run.glb`  | User-provided `running.fbx` (female locomotion) converted to glTF 2.0 with assimp and recompressed with glTF Transform v4.5.1 without geometry or texture compression to preserve keyframes. The clip was renamed `Run`. At runtime only quaternion tracks play; root translation and scale are removed and assimp helper-node rotations are remapped to their base bones.                                                                                                                                  |
| Wave      | Mixamo (Adobe)            | <https://www.mixamo.com/> | Mixamo License — <https://helpx.adobe.com/creative-cloud/faq/mixamo-faq.html> | `wave.glb`      | User-provided `waving.fbx` (common gesture) converted to glTF 2.0 with assimp, recompressed with glTF Transform v4.5.1 without geometry or texture compression to preserve keyframes. The clip was renamed `Wave`. Animation-only: no meshes, skins, textures, or cameras. At runtime only quaternion tracks play; root translation and scale are removed and assimp helper-node rotations are remapped to their base bones. Shared by both Remy and Kate presets.                                          |

The character GLBs use `EXT_texture_webp` as a required extension and also list
`KHR_materials_specular`/`KHR_materials_volume` as used extensions; `KHR_mesh_quantization` is allowed
by the verifier when a future asset needs it. No Draco or Meshopt compression is used, so the runtime
never downloads a third-party decoder. Raw Mixamo FBX files stay in the git-ignored, container-ignored
`assets-src/` tree and are not shipped.

## Textures

| Asset        | Author / copyright holder | Source                                 | License                                                    | Files                                                                                 | Modifications                                                                                                           |
| ------------ | ------------------------- | -------------------------------------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Grass Ground | Charlotte Baglioni        | <https://polyhaven.com/a/grass_ground> | CC0 — <https://creativecommons.org/publicdomain/zero/1.0/> | `grass_ground_diff_1k.jpg`, `grass_ground_nor_gl_1k.jpg`, `grass_ground_rough_1k.jpg` | None. The 1K JPG variants are used as downloaded; no color or content edits. The normal map is the OpenGL (+Y) variant. |

## Environment Maps

| Asset                  | Author / copyright holder | Source                                           | License                                                    | Files                           | Modifications                                   |
| ---------------------- | ------------------------- | ------------------------------------------------ | ---------------------------------------------------------- | ------------------------------- | ----------------------------------------------- |
| Kiara 7 Late-Afternoon | Greg Zaal                 | <https://polyhaven.com/a/kiara_7_late-afternoon> | CC0 — <https://creativecommons.org/publicdomain/zero/1.0/> | `kiara_7_late-afternoon_1k.hdr` | None. The 1K HDR variant is used as downloaded. |

## Fonts

Fredoka and Nunito are bundled from `@fontsource-variable` (SIL Open Font License 1.1). No font
files were added by TASK-003 Phase 3.1.

## Mixamo and character licensing

Remy and Kate are user-provided Mixamo characters, and their locomotion clips come from Mixamo's
free animation library. Mixamo (<https://www.mixamo.com>) content is used under the
[Mixamo License](https://helpx.adobe.com/creative-cloud/faq/mixamo-faq.html) with no payment card.
The eight shipped derivative GLBs — two characters plus idle, walk, and run for each — plus the shared Wave animation are listed above with their source filenames and modifications.

The CC0 **Animated Human** by Quaternius remains shipped as the `?assetProbe=1` validation asset. It
includes Idle and Walk clips (plus Run, Jump, Punch, Death, and Working). It is not the player
character.

Raw Mixamo downloads remain in `assets-src/`, which is excluded from Git and the container build
context. Only the optimized files under `apps/web/public/assets/` ship. The asset verifier allows
only `KHR_mesh_quantization` and `EXT_texture_webp` as required extensions, so no external decoder is
downloaded.

## Verification

- The 1K Grass Ground and Kiara 7 files were downloaded from Poly Haven's official file host and
  their MD5 hashes match the Poly Haven API metadata.
- `humanoid.glb` and `bench.glb` were downloaded from Poly Pizza's static GLB host after checking
  each model page reports `Licence: CC0 1.0` and `Animated` as applicable.
- All GLB files are valid glTF 2.0 binary containers; all textures are 1024×1024 JPEGs; the HDRI is
  a Radiance HDR image. See `scripts/verify-assets.mjs` for the repeatable checks.
