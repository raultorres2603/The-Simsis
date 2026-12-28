# Third-Party Notices

This project uses the following third-party assets under their respective licenses. Every file
shipped under `apps/web/public/assets/` is listed here with its author, source, license, and
modifications. The canonical machine-readable inventory is
`apps/web/src/game/loaders/assetManifest.ts`; `scripts/verify-assets.mjs` checks that every manifest
file exists, has the expected signature, and is referenced in this document.

Last updated: 2026-12-18 for TASK-062.

## 3D Models

| Asset          | Author / copyright holder | Source                                                                         | License                                                        | Files          | Modifications                                                                                                                                                                                                                                                                                                               |
| -------------- | ------------------------- | ------------------------------------------------------------------------------ | -------------------------------------------------------------- | -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Animated Human | Quaternius                | <https://poly.pizza/m/c3Ibh9I3udk> (original author: <https://quaternius.com>) | CC0 1.0 — <https://creativecommons.org/publicdomain/zero/1.0/> | `humanoid.glb` | None by this project. The GLB is used as downloaded from Poly Pizza; Poly Pizza converted the original FBX to GLB. The file has no `extensionsUsed` or `extensionsRequired` entries. Embedded clips: ArmatureAction.002, Death, Idle, Jump, Punch, Run, Walk, Working (the source names carry a `Human Armature\|` prefix). |
| Bench          | Quaternius                | <https://poly.pizza/m/jLxjFxFRpw> (original author: <https://quaternius.com>)  | CC0 1.0 — <https://creativecommons.org/publicdomain/zero/1.0/> | `bench.glb`    | None by this project. The GLB is used as downloaded from Poly Pizza; Poly Pizza converted the original FBX to GLB. The file has no `extensionsUsed` or `extensionsRequired` entries.                                                                                                                                        |

### MakeHuman characters, garments and hair (TASK-062)

| Asset           | Author / copyright holder | Source                                                                                 | License                                                        | Files        | Modifications                                                                                                                                                 |
| --------------- | ------------------------- | -------------------------------------------------------------------------------------- | -------------------------------------------------------------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| MakeHuman man   | MakeHuman team            | <https://static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html> | CC0 1.0 — <https://creativecommons.org/publicdomain/zero/1.0/> | `male.glb`   | Built by `scripts/makehuman/`: MakeHuman base mesh and system assets, skinned to the bone hierarchy of the existing clips, simplified and meshopt compressed. |
| MakeHuman woman | MakeHuman team            | <https://static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html> | CC0 1.0 — <https://creativecommons.org/publicdomain/zero/1.0/> | `female.glb` | The same steps for the second body.                                                                                                                           |

The movements of the face are the CC0 [ARKit face units](https://static.makehumancommunity.org/assets/assetpacks/faceunits01.html)
of Mika Suominen, applied to both bodies by `scripts/makehuman/build_face.py` (TASK-089); the teeth and
the tongue are MakeHuman system assets.

The garments, shoes, accessories, hair, facial hair, skins and eyes come from the MakeHuman system
assets and the MakeHuman community repository. Every file, with its author, licence (CC0 or CC BY)
and source page, is listed in
[`apps/web/public/assets/makehuman/ATTRIBUTION.md`](apps/web/public/assets/makehuman/ATTRIBUTION.md),
which also ships with the game and is linked from its settings.

Some community files still carry the old default header of the MakeClothes exporter
(`license AGPL3 (see external_tools_license)`), which describes the tool. The licence the author chose
on the item's page is the one recorded and followed.

### Mixamo animations

| Asset                                                             | Author / copyright holder | Source                    | License                                                                       | Files                 | Modifications                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ----------------------------------------------------------------- | ------------------------- | ------------------------- | ----------------------------------------------------------------------------- | --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Remy Idle                                                         | Mixamo (Adobe)            | <https://www.mixamo.com/> | Mixamo License — <https://helpx.adobe.com/creative-cloud/faq/mixamo-faq.html> | `remy-idle.glb`       | User-provided `idle.fbx` (male locomotion) converted to glTF 2.0 with assimp and recompressed with glTF Transform v4.5.1 without geometry or texture compression to preserve keyframes. The clip was renamed `Idle`. At runtime only quaternion tracks play; root translation and scale are removed and assimp helper-node rotations are remapped to their base bones.                                                                                                                                                                                                                                                                                                       |
| Kate Idle                                                         | Mixamo (Adobe)            | <https://www.mixamo.com/> | Mixamo License — <https://helpx.adobe.com/creative-cloud/faq/mixamo-faq.html> | `kate-idle.glb`       | User-provided `idle.fbx` (female locomotion) converted to glTF 2.0 with assimp and recompressed with glTF Transform v4.5.1 without geometry or texture compression to preserve keyframes. The clip was renamed `Idle`. At runtime only quaternion tracks play; root translation and scale are removed and assimp helper-node rotations are remapped to their base bones.                                                                                                                                                                                                                                                                                                     |
| Weight Shift, Looking, Relieved Sigh                              | Mixamo (Adobe)            | <https://www.mixamo.com/> | Mixamo License — <https://helpx.adobe.com/creative-cloud/faq/mixamo-faq.html> | `idle-motions.glb`    | User-provided `weight shift.fbx`, `looking.fbx` and `relieved sigh.fbx` (common gestures), retargeted in Blender onto the canonical skeleton by `scripts/motion/retarget.py` (without fingers, with the sway of the hips), packed by `scripts/motion/pack-locomotion.mjs` and renamed `IdleShift`, `IdleLook` and `IdleSigh`. Animation-only.                                                                                                                                                                                                                                                                                                                                |
| Happy Hand Gesture, Shrugging, Laughing, Talking 2, Acknowledging | Mixamo (Adobe)            | <https://www.mixamo.com/> | Mixamo License — <https://helpx.adobe.com/creative-cloud/faq/mixamo-faq.html> | `talk-motions.glb`    | User-provided `happy hand gesture.fbx`, `shrugging.fbx`, `laughing.fbx`, `talking-2.fbx` and `acknowledging.fbx` (common gestures), made in the same way and renamed `TalkHappy`, `TalkShrug`, `TalkLaugh`, `TalkExplain` and `Acknowledge`. Animation-only.                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Wave                                                              | Mixamo (Adobe)            | <https://www.mixamo.com/> | Mixamo License — <https://helpx.adobe.com/creative-cloud/faq/mixamo-faq.html> | `wave.glb`            | User-provided `waving.fbx` (common gesture) converted to glTF 2.0 with assimp, recompressed with glTF Transform v4.5.1 without geometry or texture compression to preserve keyframes. The clip was renamed `Wave`. Animation-only: no meshes, skins, textures, or cameras. At runtime only quaternion tracks play; root translation and scale are removed and assimp helper-node rotations are remapped to their base bones. Shared by both Remy and Kate presets.                                                                                                                                                                                                           |
| Sit Down                                                          | Mixamo (Adobe)            | <https://www.mixamo.com/> | Mixamo License — <https://helpx.adobe.com/creative-cloud/faq/mixamo-faq.html> | `sit-down.glb`        | User-provided `sitting.fbx` (common gesture) converted to glTF 2.0 with assimp, recompressed with glTF Transform v4.5.1 without geometry or texture compression to preserve keyframes. The clip was renamed `SitDown`. Animation-only: no meshes, skins, textures, or cameras. At runtime only quaternion tracks play; root translation and scale are removed and assimp helper-node rotations are remapped to their base bones. Shared by both Remy and Kate presets.                                                                                                                                                                                                       |
| Sitting                                                           | Mixamo (Adobe)            | <https://www.mixamo.com/> | Mixamo License — <https://helpx.adobe.com/creative-cloud/faq/mixamo-faq.html> | `sitting.glb`         | User-provided `sitting idle.fbx` (male locomotion) converted to glTF 2.0 with assimp, recompressed with glTF Transform v4.5.1 without geometry or texture compression to preserve keyframes. The clip was renamed `Sitting`. Animation-only: no meshes, skins, textures, or cameras. At runtime only quaternion tracks play; root translation and scale are removed and assimp helper-node rotations are remapped to their base bones. Shared by both Remy and Kate presets.                                                                                                                                                                                                 |
| Stand Up                                                          | Mixamo (Adobe)            | <https://www.mixamo.com/> | Mixamo License — <https://helpx.adobe.com/creative-cloud/faq/mixamo-faq.html> | `stand-up.glb`        | User-provided `stand up.fbx` (common gesture) converted to glTF 2.0 with assimp, recompressed with glTF Transform v4.5.1 without geometry or texture compression to preserve keyframes. The clip was renamed `StandUp`. Animation-only: no meshes, skins, textures, or cameras. At runtime only quaternion tracks play; root translation and scale are removed and assimp helper-node rotations are remapped to their base bones. Shared by both Remy and Kate presets.                                                                                                                                                                                                      |
| Talking                                                           | Mixamo (Adobe)            | <https://www.mixamo.com/> | Mixamo License — <https://helpx.adobe.com/creative-cloud/faq/mixamo-faq.html> | `talking.glb`         | User-provided `talking-1.fbx` (common gesture) converted to glTF 2.0 with assimp, recompressed with glTF Transform v4.5.1 without geometry or texture compression to preserve keyframes. The clip was renamed `Talking`. Animation-only: no meshes, skins, textures, or cameras. At runtime only quaternion tracks play; root translation and scale are removed and assimp helper-node rotations are remapped to their base bones. Shared by both Remy and Kate presets.                                                                                                                                                                                                     |
| Sitting Talking                                                   | Mixamo (Adobe)            | <https://www.mixamo.com/> | Mixamo License — <https://helpx.adobe.com/creative-cloud/faq/mixamo-faq.html> | `sitting-talking.glb` | User-provided `sitting talking.fbx` (common gesture) converted to glTF 2.0 with assimp, recompressed with glTF Transform v4.5.1 without geometry or texture compression to preserve keyframes. The clip was renamed `SittingTalking`. Animation-only: no meshes, skins, textures, or cameras. At runtime only quaternion tracks play; root translation and scale are removed and assimp helper-node rotations are remapped to their base bones. Shared by both Remy and Kate presets.                                                                                                                                                                                        |
| Drinking                                                          | Mixamo (Adobe)            | <https://www.mixamo.com/> | Mixamo License — <https://helpx.adobe.com/creative-cloud/faq/mixamo-faq.html> | `drink.glb`           | `drinking.fbx` downloaded from Mixamo on 2026-12-16 (FBX Binary, Without Skin, 30 fps, no keyframe reduction) and converted by `scripts/prepare-needs-clips.mjs`: assimp export, glTF Transform v4.5.1 optimize without geometry, texture, or keyframe compression, then only rotation channels are kept, trimmed to the 1.6–6.1 s sip and mirrored left to right so the right hand drinks. The clip was renamed `Drink`. Animation-only: no meshes, skins, textures, or cameras. At runtime only quaternion tracks play; root translation and scale are removed and assimp helper-node rotations are remapped to their base bones. Shared by both Remy and Kate presets.    |
| Sitting Drinking                                                  | Mixamo (Adobe)            | <https://www.mixamo.com/> | Mixamo License — <https://helpx.adobe.com/creative-cloud/faq/mixamo-faq.html> | `sitting-drink.glb`   | `sitting drinking.fbx` downloaded from Mixamo on 2026-12-16 (FBX Binary, Without Skin, 30 fps, no keyframe reduction) and converted by `scripts/prepare-needs-clips.mjs`: assimp export, glTF Transform v4.5.1 optimize without geometry, texture, or keyframe compression, then only rotation channels are kept, trimmed to the seated 7.2–11.7 s sip. The clip was renamed `SittingDrink`. Animation-only: no meshes, skins, textures, or cameras. At runtime only quaternion tracks play; root translation and scale are removed and assimp helper-node rotations are remapped to their base bones. Shared by both Remy and Kate presets.                                 |
| Laying Sleeping                                                   | Mixamo (Adobe)            | <https://www.mixamo.com/> | Mixamo License — <https://helpx.adobe.com/creative-cloud/faq/mixamo-faq.html> | `sleeping.glb`        | `laying sleeping.fbx` downloaded from Mixamo on 2026-12-16 (FBX Binary, Without Skin, 30 fps, no keyframe reduction) and converted by `scripts/prepare-needs-clips.mjs`: assimp export, glTF Transform v4.5.1 optimize without geometry, texture, or keyframe compression, then only rotation channels are kept. The clip was renamed `Sleeping`. Animation-only: no meshes, skins, textures, or cameras. At runtime only quaternion tracks play; root translation and scale are removed and assimp helper-node rotations are remapped to their base bones. Shared by both Remy and Kate presets.                                                                            |
| Laying Down On An Exam Table/Bed                                  | Mixamo (Adobe)            | <https://www.mixamo.com/> | Mixamo License — <https://helpx.adobe.com/creative-cloud/faq/mixamo-faq.html> | `lie-down.glb`        | `lying down.fbx` downloaded from Mixamo on 2026-12-16 (FBX Binary, Without Skin, 30 fps, no keyframe reduction) and converted by `scripts/prepare-needs-clips.mjs`: assimp export, glTF Transform v4.5.1 optimize without geometry, texture, or keyframe compression, then only rotation channels are kept. The clip was renamed `LieDown`. Animation-only: no meshes, skins, textures, or cameras. At runtime only quaternion tracks play; root translation and scale are removed and assimp helper-node rotations are remapped to their base bones. Shared by both Remy and Kate presets.                                                                                  |
| Laying Down On An Exam Table/Bed (reversed)                       | Mixamo (Adobe)            | <https://www.mixamo.com/> | Mixamo License — <https://helpx.adobe.com/creative-cloud/faq/mixamo-faq.html> | `wake-up.glb`         | `lying down.fbx` downloaded from Mixamo on 2026-12-16 (FBX Binary, Without Skin, 30 fps, no keyframe reduction) and converted by `scripts/prepare-needs-clips.mjs`: assimp export, glTF Transform v4.5.1 optimize without geometry, texture, or keyframe compression, then only rotation channels are kept, and every channel is played backwards so the body sits up and slides off the bed. The clip was renamed `WakeUp`. Animation-only: no meshes, skins, textures, or cameras. At runtime only quaternion tracks play; root translation and scale are removed and assimp helper-node rotations are remapped to their base bones. Shared by both Remy and Kate presets. |

The character GLBs use `EXT_texture_webp` as a required extension and also list
`KHR_materials_specular`/`KHR_materials_volume` as used extensions; `KHR_mesh_quantization` is allowed
by the verifier when a future asset needs it. No Draco or Meshopt compression is used, so the runtime
never downloads a third-party decoder. Raw Mixamo FBX files stay in the git-ignored, container-ignored
`assets-src/` tree and are not shipped.

Since TASK-089 every clip of this table and the next one is stored on the canonical skeleton:
`scripts/motion/canonical-clips.mjs` turned the rotations of the assimp helper nodes into rotations of
the bones themselves, dropped unused joints and reduced the keys (0.25° tolerance).

### Generated locomotion (TASK-089)

| Asset                                                                                 | Made with                                                                              | Source                                                                                    | License                                                                                                                                                                                                                                                | Files            | Modifications                                                                                                                                                                                                                                                                                                                            |
| ------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Locomotion set: 19 clips of walking, jogging, running, starting, stopping and turning | NVIDIA Kimodo-SOMA-RP-v1.2 (revision `0e3c8902`), code `nv-tlabs/kimodo` at `e1c219c9` | <https://huggingface.co/nvidia/Kimodo-SOMA-RP-v1.2>, <https://github.com/nv-tlabs/kimodo> | The model is under the [NVIDIA Open Model License](https://www.nvidia.com/en-us/agreements/enterprise-software/nvidia-open-model-license/) (checked 2026-12-28: commercial use allowed, NVIDIA claims no ownership of outputs); its code is Apache-2.0 | `locomotion.glb` | Generated offline on a local GPU with empty prompts, root paths and fixed seeds (`scripts/motion/generate.py`), chosen by eye, retargeted and cut in Blender (`scripts/motion/retarget.py`) and packed (`scripts/motion/pack-locomotion.mjs`). Neither the model, its weights nor its BVH files are shipped, and the game never runs it. |

### Mesh2Motion animations

| Asset                                                                            | Author / copyright holder                                  | Source                                                                                      | License                                                        | Files                                                                                                                             | Modifications                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| -------------------------------------------------------------------------------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------------- | -------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Consume_Item                                                                     | Mesh2Motion project (animation set credited to Quaternius) | <https://app.mesh2motion.org/>, repository <https://github.com/Mesh2Motion/mesh2motion-app> | CC0 1.0 — <https://creativecommons.org/publicdomain/zero/1.0/> | `eat.glb`                                                                                                                         | The "Consume_Item" human animation was retargeted in the Mesh2Motion web app on 2026-12-16 onto Kate's skeleton (helper nodes collapsed by `scripts/prepare-mesh2motion-clips.mjs --make-rig`) and exported as "Skeleton + Animations" GLB with Mixamo bone names. `scripts/prepare-mesh2motion-clips.mjs` keeps only the `Consume_Item_RT` rotation channels, restores `mixamorig:` bone names, re-expresses each rotation in the runtime rig's Assimp helper convention, and renames the clip `Eat`. Animation-only: no meshes, skins, textures, or cameras. Shared by both Remy and Kate presets. |
| Idle_FoldArms, Idle_Listening, Idle_Talking, Head_Nod, Greeting, Sitting_Talking | Mesh2Motion project (animation set credited to Quaternius) | <https://app.mesh2motion.org/>, repository <https://github.com/Mesh2Motion/mesh2motion-app> | CC0 1.0 — <https://creativecommons.org/publicdomain/zero/1.0/> | `idle-arms-folded.glb`, `idle-hand-on-hip.glb`, `talking-gesture.glb`, `talking-nod.glb`, `wave-greeting.glb`, `sitting-chat.glb` | Retargeted in the Mesh2Motion web app on 2026-12-16 onto Kate's skeleton and exported as one "Skeleton + Animations" GLB with Mixamo bone names. `scripts/prepare-mesh2motion-clips.mjs` splits it per clip, keeps rotation channels of the body bones (no fingers or end bones), restores `mixamorig:` names, converts to the runtime helper convention, reduces keys (0.5° tolerance), stores them as normalized int16, and renames each clip to its role; one-shots lose the closing key that repeats the first frame. Animation-only. Shared by both Remy and Kate presets.                      |

The repository's `LICENSE-CC0.MD` (checked at commit `342da14`) dedicates all its 3D models, rigs,
and animations to the public domain under CC0 1.0; the app code is MIT and is not shipped. Attribution
is not required and is recorded for provenance. The game loads these files from its own host and never
contacts Mesh2Motion at runtime.

### TASK-019 GLB foliage and park props

All TASK-019 models were obtained from 3DAssets.dev through the approved `agent-api` route on
2026-12-09, and the two TASK-024 trunk models on 2026-12-10: a credential-free read of the exact asset record, then one HTTPS download of the immutable
`cdn.3dassets.dev` URL into an external cache, structural validation, and a byte-identical same-origin
derivative. The contributor is **3D Assets** (`3dassets`). The returned license is
**CC0 1.0 Universal** — <https://creativecommons.org/publicdomain/zero/1.0/>; `attributionText` is
absent, so none is invented. All records are `published` and `aiGenerated: true`. Runtime and
builds never contact 3DAssets.dev.

**TASK-024 retirement.** The paddock model (slug `racecourse-and-parade-ring-paddock-tree-91f358c4`,
asset id `38655`) was retired by TASK-024 on 2026-12-10 and is superseded in every near broadleaf
placement by the olive and fig trunk models plus the procedural leaf-card composite canopy. It is no
longer shipped; the historical TASK-019 record keeps it as an accepted TASK-019 asset.

| Asset                                                    | Slug / canonical page                                                                                                                                       | Approved CDN URL                                     | AI model         | File / bytes / SHA-256                                                                                     | Extensions / stats / bounds                                                                                                                       |
| -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- | ---------------- | ---------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cherry Tree in Blossom (Japanese School and City Street) | `japanese-school-and-city-street-cherry-tree-blossom-618a9f6d` — <https://3dassets.dev/assets/japanese-school-and-city-street-cherry-tree-blossom-618a9f6d> | <https://cdn.3dassets.dev/assets/30082/v1/model.glb> | Claude Fable 5.1 | `cherry-tree-blossom.glb` / 152,156 B / `6849354119783e02cee85b585efe9fdf0ceca6c6791a502896f20f595de7aa0f` | `KHR_mesh_quantization`, `EXT_texture_webp`; 2,294 tri; 3 meshes/materials; 2×512² WebP; 4.091×4.560×4.088 m                                      |
| Olive Tree (Greek Island Village and Harbour)            | `greek-island-village-and-harbour-olive-tree-b7baf3c7` — <https://3dassets.dev/assets/greek-island-village-and-harbour-olive-tree-b7baf3c7>                 | <https://cdn.3dassets.dev/assets/37095/v1/model.glb> | Claude Opus 5    | `olive-tree.glb` / 166,084 B / `98e313be40c11e2b419845cd4a1ddd2b6708fae2ab8108c17a3b049d03111d76`          | `KHR_mesh_quantization`, `EXT_texture_webp`; 1,982 tri; 3 meshes/materials; 2×512² WebP; 3.454×3.600×3.886 m; `leaf` canopy mesh hidden at render |
| Fig Tree (Greek Island Village and Harbour)              | `greek-island-village-and-harbour-fig-tree-15e48fe1` — <https://3dassets.dev/assets/greek-island-village-and-harbour-fig-tree-15e48fe1>                     | <https://cdn.3dassets.dev/assets/37096/v1/model.glb> | Claude Opus 5    | `fig-tree.glb` / 79,580 B / `054c6922106287be47ee8ec653704c2895b6a81c4b5eff0d384c049e70fc575d`             | `KHR_mesh_quantization`, `EXT_texture_webp`; 1,264 tri; 2 meshes/materials; 1×512² WebP; 3.030×2.904×3.331 m; `leaf` canopy mesh hidden at render |
| Shrub Clump (City Park and Playground)                   | `city-park-and-playground-shrub-clump-6f521139` — <https://3dassets.dev/assets/city-park-and-playground-shrub-clump-6f521139>                               | <https://cdn.3dassets.dev/assets/33685/v1/model.glb> | Claude Opus 5    | `shrub-clump.glb` / 11,480 B / `aa1eb6f4ff778e9efa3be775de45e7f34cda131aa602dc756d25cb62944df006`          | `KHR_mesh_quantization`; 202 tri; 2 meshes/materials; no textures; 1.643×0.973×1.331 m                                                            |
| Two Bay Swing Set (City Park and Playground)             | `city-park-and-playground-swing-set-7056310c` — <https://3dassets.dev/assets/city-park-and-playground-swing-set-7056310c>                                   | <https://cdn.3dassets.dev/assets/33652/v1/model.glb> | Claude Opus 5    | `park-swing-set.glb` / 17,760 B / `ec479d400a8c5f7387fc5766ede3a3093f839956ce9f1f7a67f25783d08fb230`       | `KHR_mesh_quantization`; 356 tri; 6 meshes/4 materials; no textures; `swing` clip ignored; `seat-left`/`seat-right` pivots                        |
| Two Seat Seesaw (City Park and Playground)               | `city-park-and-playground-seesaw-4c3cc471` — <https://3dassets.dev/assets/city-park-and-playground-seesaw-4c3cc471>                                         | <https://cdn.3dassets.dev/assets/33655/v1/model.glb> | Claude Opus 5    | `park-seesaw.glb` / 17,184 B / `50fd11b3bbfc7d364a00175ce6ec286138357fd1b89fdf5d1b170baaa3e7bd62`          | `KHR_mesh_quantization`; 272 tri; 6 meshes/4 materials; no textures; `tilt` clip ignored; `beam` pivot                                            |
| Park Lamp Post (City Park and Playground)                | `city-park-and-playground-park-lamp-post-6771a338` — <https://3dassets.dev/assets/city-park-and-playground-park-lamp-post-6771a338>                         | <https://cdn.3dassets.dev/assets/33677/v1/model.glb> | Claude Opus 5    | `park-lamp-post.glb` / 10,816 B / `7bf3904e5ce27e2c50a23fc310da197ed8cac994b9f8c6287ddef47eeb43e962`       | `KHR_mesh_quantization`; 188 tri; 2 meshes/materials; no textures; 0.480×4.970×0.440 m                                                            |
| Circular Flower Bed (City Park and Playground)           | `city-park-and-playground-flower-bed-70ea69ff` — <https://3dassets.dev/assets/city-park-and-playground-flower-bed-70ea69ff>                                 | <https://cdn.3dassets.dev/assets/33682/v1/model.glb> | Claude Opus 5    | `circular-flower-bed.glb` / 42,060 B / `14992f02e4dbf72564be07a753bdbb87c6978232dc261df56c42d7efd9ba6304`  | `KHR_mesh_quantization`, `EXT_texture_webp`; 560 tri; 6 meshes/materials; 1×256² WebP; 3.000×0.736×3.000 m                                        |

Modifications for every row: **none**. The validated received bytes are shipped byte-identical under
`apps/web/public/assets/models/`; palette tints, emissive lens values, uniform fits, source-node
pivots, and instancing are runtime scene settings, not edits to the GLB. The swing `seat-left` and
`seat-right` nodes preserve the existing sine motion by direct rotation; no TASK-019
`AnimationMixer` is created, and the `swing`/`tilt` clips are not played. TASK-019 ships 5 files / 251,456 bytes after the retirement; the two TASK-024 trunks add
245,664 B, so the foliage group totals **409,300 B** and props 87,820 B. The full tree is
**84 files / 17,350,378 bytes**, under the effective **20,719,182-byte** ceiling and the
24,718,396-byte absolute cap. The machine-readable records are
[`docs/reviews/TASK-019/asset-provenance.json`](docs/reviews/TASK-019/asset-provenance.json),
[`docs/reviews/TASK-019/source-selection.json`](docs/reviews/TASK-019/source-selection.json),
[`docs/reviews/TASK-024/asset-provenance.json`](docs/reviews/TASK-024/asset-provenance.json), and
[`docs/reviews/TASK-024/source-selection.json`](docs/reviews/TASK-024/source-selection.json).

### TASK-040 accessory GLBs (shopping center slice 40E)

Four accessory meshes were obtained from 3DAssets.dev through the same approved `agent-api` route on
2026-12-14: a credential-free read of each asset record, then one HTTPS download of the immutable
`cdn.3dassets.dev` URL into an external directory outside the repository. The contributor is
**3D Assets** (`3dassets`). Every record is `published`, `aiGenerated: true`, and carries the license
**CC0 1.0 Universal** — <https://creativecommons.org/publicdomain/zero/1.0/>; `attributionText` is
absent, so none is invented. Runtime and builds never contact 3DAssets.dev.

Unlike the TASK-019 files, these are **converted, not byte-identical**: `scripts/prepare-accessory-glbs.mjs`
bakes the node transforms into the vertices, expands the `KHR_mesh_quantization` integers to float32,
and merges every primitive into one primitive with one vertex-colour material (the source base colours
become `COLOR_0`; the metalness of the sunglasses hinges is dropped). Geometry is otherwise unchanged, except that the
fishing hat drops its loose `rubber` ring node, which sticks out in front of the brim.
No texture, animation, Draco, Meshopt, or KTX2 is involved. The script refuses a source whose SHA-256
differs from the pinned value below.

| Asset                                               | Slug / canonical page                                                                                                                       | Approved CDN URL                                     | AI model         | Received bytes / SHA-256                                                      | Shipped file / bytes / SHA-256                                                                                    |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- | ---------------- | ----------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Ribbed Beanie (Snowboard Gear and Freestyle Riders) | `snowboard-gear-and-freestyle-riders-beanie-39bf44ab` — <https://3dassets.dev/assets/snowboard-gear-and-freestyle-riders-beanie-39bf44ab>   | <https://cdn.3dassets.dev/assets/27164/v1/model.glb> | Claude Fable 5.1 | 23,232 B / `36bf2785c0f793b2c54da0047db204da3aa8208fa3d68eda3ff090e6fc3a17fc` | `knit-beanie.glb` / 49,436 B / `c59b53b7966967e3340355c0a4771cfc94b3f65ae88dd7a3ddcc60454a135466`; 448 tri        |
| Waxed Fishing Hat (Fishing Harbour and Boats)       | `harbor-and-tackle-fishing-hat-05d4dad9` — <https://3dassets.dev/assets/harbor-and-tackle-fishing-hat-05d4dad9>                             | <https://cdn.3dassets.dev/assets/19577/v1/model.glb> | Claude Fable 5.1 | 23,748 B / `76896529a924bd8ac432f9fbd1698f30bd4d79c7c4b293f84877f2c35776f435` | `bucket-hat.glb` / 31,720 B / `bd46ee565dac97093c4f9b3dc6f6422491139f207aab56b7e7d718ce0c6b3eda`; 284 tri         |
| Sport Sunglasses (Beach Surf and Paddle Kit)        | `beach-surf-and-paddle-kit-sport-sunglasses-b28a0db7` — <https://3dassets.dev/assets/beach-surf-and-paddle-kit-sport-sunglasses-b28a0db7>   | <https://cdn.3dassets.dev/assets/39447/v1/model.glb> | Claude Opus 5.5  | 24,056 B / `b1ad95b5864a76d0895f64ab33dbfd0fb87c4e978f54e531cd1f58bbdec6164d` | `sport-sunglasses.glb` / 39,372 B / `d0b835da45afdcb7a01078c55e2710af64f445e851c7a360a09789e3d9bb53a0`; 1,002 tri |
| Skate Backpack (Skate Park and Street Sports)       | `skate-park-and-street-sports-skate-backpack-81ef550e` — <https://3dassets.dev/assets/skate-park-and-street-sports-skate-backpack-81ef550e> | <https://cdn.3dassets.dev/assets/33538/v1/model.glb> | Claude Opus 5    | 9,620 B / `ca71a4472c91896a176c59d27ef754a120af0629fd467ff6cd008423fcbaea75`  | `skate-backpack.glb` / 15,288 B / `958a482578a837ab93acd7b7291d8551d3fc50a75f2eba02e54f0e79157f6485`; 132 tri     |

The four shipped files total **135,816 B** (cap 6 MB for all TASK-040 new payload). They back the
shop items `head.stridelab.knit-beanie`, `head.olastreet.bucket-hat`, `face.olastreet.mirror-shades`
and `bag.olastreet.mini-backpack`; the other cosmetics stay procedural. No CC0 rigid hair mesh passed
intake, so the barber hairstyles remain procedural. Evidence:
[`docs/reviews/TASK-040/40E.md`](docs/reviews/TASK-040/40E.md).

## Textures

All photographic textures below were prepared offline from the exact CC0 sources named in
[`docs/specs/TASK-016-visual-fidelity.md`](docs/specs/TASK-016-visual-fidelity.md) §4.3 and
[`docs/specs/TASK-017-prop-fidelity.md`](docs/specs/TASK-017-prop-fidelity.md) §§4.3–4.6. The
provider licence pages were rechecked on the applicable download dates. Poly Haven and ambientCG
files were fetched only from the listed download URLs; raw JPG/ZIP sources stayed in a temporary
cache outside the repository and are not shipped. Every shipped file is a same-origin WebP
derivative with EXIF, ICC, and text metadata stripped. Per-file dimensions, byte sizes, and SHA-256
values are in the derived inventory below; the machine-readable reports are
[`docs/reviews/TASK-016/asset-provenance.json`](docs/reviews/TASK-016/asset-provenance.json) and
[`docs/reviews/TASK-017/asset-provenance.json`](docs/reviews/TASK-017/asset-provenance.json).

### ShareTextures manual intake policy

ShareTextures assets are dedicated under **CC0 1.0** by the site terms (§1), which permits
modification and distribution. The same terms prohibit automated or bulk downloading, API use,
hotlinking, direct-download redistribution, and embedded download flows. This project therefore
obtained the six TASK-017 ShareTextures groups only through the operator's ordinary interactive
browser download from the named asset pages, on 2026-12-08, with no login, Patreon, Google Drive,
cloud mirror, API, script, or direct-file URL. Only transformed WebP derivatives ship; the raw
archives remain outside Git and the container context. **This inventory never lists a direct
ShareTextures asset-file URL, and the verifier rejects one in the manifest, notices, or provenance.**
See [ADR-0005](docs/adr/ADR-0005-sharetextures-manual-intake.md).

| Asset             | Author / copyright holder                                       | Source page                                                 | License                                                        | Files                                                                                                                                      | Retrieved (UTC) | Modifications                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| ----------------- | --------------------------------------------------------------- | ----------------------------------------------------------- | -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Grass Ground      | Charlotte Baglioni                                              | <https://polyhaven.com/a/grass_ground>                      | CC0 1.0 — <https://creativecommons.org/publicdomain/zero/1.0/> | `grass_ground_albedo_512.webp`, `grass_ground_normal_512.webp`, `grass_ground_roughness_512.webp`                                          | 2026-12-06      | Derived Low-tier variant: the already shipped 1K JPG maps were downsampled with Lanczos filtering to 512 WebP (albedo quality 88, normal quality 95, roughness quality 90) without re-downloading or changing the High/Medium grass source. Metadata stripped.                                                                                                                                                                                                                                                      |
| Asphalt Floor     | eye-candy.xyz                                                   | <https://polyhaven.com/a/asphalt_floor>                     | CC0 1.0 — <https://creativecommons.org/publicdomain/zero/1.0/> | `asphalt_floor_albedo_1024.webp`, `asphalt_floor_albedo_512.webp`, `asphalt_floor_normal_512.webp`, `asphalt_floor_roughness_512.webp`     | 2026-12-08      | Resized the 1K Poly Haven JPG maps with Lanczos filtering to WebP: 1024 albedo (quality 88), 512 OpenGL +Y normal (quality 95), and 512 roughness (quality 90), method 6. No color grading, crop, or content edit; metadata stripped.                                                                                                                                                                                                                                                                               |
| Pavement 01       | Rob Tuytel                                                      | <https://polyhaven.com/a/pavement_01>                       | CC0 1.0 — <https://creativecommons.org/publicdomain/zero/1.0/> | `pavement_01_albedo_1024.webp`, `pavement_01_albedo_512.webp`, `pavement_01_normal_512.webp`, `pavement_01_roughness_512.webp`             | 2026-12-08      | Resized with Lanczos filtering to WebP (1024 albedo, 512 OpenGL +Y normal, 512 roughness). Albedo converted to Rec.709 luma, normalized from the 5th-95th percentile interval to the 0.65-1.0 range, clamped, and written with equal R/G/B so the runtime tint controls the palette. Normal and roughness stay linear; metadata stripped.                                                                                                                                                                           |
| Beige Wall 001    | Dimitrios Savva (photography) and Rico Cilliers (processing)    | <https://polyhaven.com/a/beige_wall_001>                    | CC0 1.0 — <https://creativecommons.org/publicdomain/zero/1.0/> | `beige_wall_001_albedo_1024.webp`, `beige_wall_001_albedo_512.webp`, `beige_wall_001_normal_512.webp`, `beige_wall_001_roughness_512.webp` | 2026-12-08      | Resized with Lanczos filtering to WebP (1024 albedo, 512 OpenGL +Y normal, 512 roughness). Albedo converted to Rec.709 luma, normalized from the 5th-95th percentile interval to the 0.78-1.0 range, clamped, and written with equal R/G/B so each building keeps its runtime tint. Normal and roughness stay linear; metadata stripped.                                                                                                                                                                            |
| White Stucco 02   | Dimitrios Savva                                                 | <https://polyhaven.com/a/white_stucco_02>                   | CC0 1.0 — <https://creativecommons.org/publicdomain/zero/1.0/> | `stucco_albedo_1024.webp`, `stucco_albedo_512.webp`, `stucco_normal_512.webp`, `stucco_roughness_512.webp`                                 | 2026-12-13      | Resized with Lanczos filtering to WebP (1024 albedo quality 88, 512 OpenGL +Y normal quality 95, 512 roughness quality 90, method 6). Albedo converted to Rec.709 luma and mean-shifted to 0.86 with 1.3x contrast around the mean so the shader tint multiplies a neutral light base; no crop or content edit; metadata stripped. Script `scripts/prepare-building-textures.py`, record `docs/reviews/TASK-038/asset-provenance.json`.                                                                             |
| Plastered Wall 02 | Charlotte Baglioni                                              | <https://polyhaven.com/a/plastered_wall_02>                 | CC0 1.0 — <https://creativecommons.org/publicdomain/zero/1.0/> | `render_albedo_1024.webp`, `render_albedo_512.webp`, `render_normal_512.webp`, `render_roughness_512.webp`                                 | 2026-12-13      | Resized with Lanczos filtering to WebP (1024 albedo quality 88, 512 OpenGL +Y normal quality 95, 512 roughness quality 90, method 6). Albedo converted to Rec.709 luma and mean-shifted to 0.88 at unchanged contrast; no crop or content edit; metadata stripped. Script `scripts/prepare-building-textures.py`, record `docs/reviews/TASK-038/asset-provenance.json`.                                                                                                                                             |
| Bark Brown 02     | Rob Tuytel                                                      | <https://polyhaven.com/a/bark_brown_02>                     | CC0 1.0 — <https://creativecommons.org/publicdomain/zero/1.0/> | `bark_brown_02_albedo_512.webp`, `bark_brown_02_normal_512.webp`, `bark_brown_02_roughness_512.webp`                                       | 2026-12-08      | Resized with Lanczos filtering to 512 WebP: albedo quality 88, OpenGL +Y normal quality 95, roughness quality 90. Albedo converted to Rec.709 luma, normalized from the 5th-95th percentile interval to the 0.45-0.85 range, clamped, equal R/G/B. Data maps stay linear; metadata stripped.                                                                                                                                                                                                                        |
| Blue Metal Plate  | Rob Tuytel                                                      | <https://polyhaven.com/a/blue_metal_plate>                  | CC0 1.0 — <https://creativecommons.org/publicdomain/zero/1.0/> | `car_paint_albedo_512.webp`, `car_paint_normal_512.webp`, `car_paint_roughness_512.webp`                                                   | 2026-12-08      | All three maps cropped to the inspected region (left=320, top=256, right=704, bottom=640), then resized to 512 WebP: albedo quality 88, OpenGL +Y normal quality 95, roughness quality 90. The crop excludes vertical panel seams. Albedo converted to Rec.709 luma, normalized to 0.75-1.0, equal R/G/B. Roughness remapped per channel to 0.24 + 0.16 x source. Clamped UVs and per-instance paint tint are runtime material settings; metadata stripped.                                                         |
| Leaf Set 001      | ambientCG                                                       | <https://ambientcg.com/a/LeafSet001>                        | CC0 1.0 — <https://creativecommons.org/publicdomain/zero/1.0/> | `leaf_cluster_albedo_alpha_512.webp`, `leaf_cluster_normal_512.webp`, `leaf_cluster_roughness_512.webp`                                    | 2026-12-08      | Decoded the four named 1K JPG maps from the ambientCG ZIP and resized them with Lanczos filtering to 512 WebP: albedo quality 88, OpenGL +Y normal quality 95, roughness quality 90. Albedo converted to Rec.709 luma using only opacity>128 pixels for the 5th-95th percentile, normalized to 0.55-1.0, equal R/G/B; the source opacity became the WebP alpha channel and the nearest opaque RGB was dilated four pixels into transparent regions to suppress mip halos. Data maps stay linear; metadata stripped. |
| Roof 10           | M.Tolga Arslan (processing), Ozgen Karagol Arslan (photography) | <https://www.sharetextures.com/textures/roof/roof-10>       | CC0 1.0 — <https://creativecommons.org/publicdomain/zero/1.0/> | `clay_roof_albedo_1024.webp`, `clay_roof_albedo_512.webp`, `clay_roof_normal_512.webp`, `clay_roof_roughness_512.webp`                     | 2026-12-08      | Manual interactive browser download from the asset page (`roof_10-uNh-1K.zip`, SHA-256 `434ba2ac1030ffc549afedab05785274cbe1a864eb8a2f1dbc3812034d9e39a3`); no login, Patreon, API, or direct-link redistribution. Lanczos resize to WebP 1024/512 albedo (88), 512 OpenGL +Y normal (95), 512 roughness (90), method 6. Albedo normalized to 0.55–0.95 Rec.709 luma. The received DirectX −Y normal had its green channel inverted once; metadata stripped.                                                        |
| Anigre 1          | M.Tolga Arslan (processing), Ozgen Karagol Arslan (photography) | <https://www.sharetextures.com/textures/wood/anigre-1>      | CC0 1.0 — <https://creativecommons.org/publicdomain/zero/1.0/> | `fine_wood_albedo_1024.webp`, `fine_wood_albedo_512.webp`, `fine_wood_normal_512.webp`, `fine_wood_roughness_512.webp`                     | 2026-12-08      | Manual interactive browser download from the asset page (`anigre_1-1K.zip`, SHA-256 `ac6023fc6267ca15c24088d8e0f797752e47bfe51600164b8bced9c0f6638e85`); no login, Patreon, API, or direct-link redistribution. Lanczos resize to WebP 1024/512 albedo (88), 512 OpenGL +Y normal (95), 512 roughness (90), method 6. Albedo normalized to 0.45–0.90 Rec.709 luma. The received DirectX −Y normal had its green channel inverted once; metadata stripped.                                                           |
| Plaster 51        | M.Tolga Arslan (processing)                                     | <https://www.sharetextures.com/textures/plaster/plaster-51> | CC0 1.0 — <https://creativecommons.org/publicdomain/zero/1.0/> | `mineral_plaster_albedo_512.webp`, `mineral_plaster_normal_512.webp`, `mineral_plaster_roughness_512.webp`                                 | 2026-12-08      | Manual interactive browser download from the asset page (`plaster_51-1K.zip`, SHA-256 `a2092d0e9b95bb3b502804e8e27f5231da89f4a50e1fe72937e9f1b431cb49be`); no login, Patreon, API, or direct-link redistribution. Lanczos resize to 512 WebP (88/95/90); albedo normalized to 0.65–1.0 Rec.709 luma with the flat source mapped to the range midpoint. The received DirectX −Y normal had its green channel inverted once; metadata stripped.                                                                       |
| Iron 1            | M.Tolga Arslan (processing)                                     | <https://www.sharetextures.com/textures/metal/iron-1>       | CC0 1.0 — <https://creativecommons.org/publicdomain/zero/1.0/> | `brushed_metal_albedo_512.webp`, `brushed_metal_normal_512.webp`, `brushed_metal_roughness_512.webp`                                       | 2026-12-08      | Manual interactive browser download from the asset page (`iron_1-1K.zip`, SHA-256 `fbbf77d44a388109ec56a59a282935b405fe12ed791ee9dd1d1f641e255a8925`); no login, Patreon, API, or direct-link redistribution. Lanczos resize to 512 WebP (88/95/90); albedo normalized to 0.55–0.95 Rec.709 luma. The received DirectX −Y normal had its green channel inverted once; metadata stripped.                                                                                                                            |
| Fabric 175        | M.Tolga Arslan (processing), Ozgen Karagol Arslan (photography) | <https://www.sharetextures.com/textures/fabric/fabric-175>  | CC0 1.0 — <https://creativecommons.org/publicdomain/zero/1.0/> | `linen_albedo_512.webp`, `linen_normal_512.webp`, `linen_roughness_512.webp`                                                               | 2026-12-08      | Manual interactive browser download from the asset page (`fabric_175-fdT-1K.zip`, SHA-256 `9f1f3993e3a65ba9efe2c82c7c117481b4948f2dc3a6c8199fe3dbfe495dcd6f`); no login, Patreon, API, or direct-link redistribution. Lanczos resize to 512 WebP (88/95/90); albedo normalized to 0.60–1.0 Rec.709 luma. The received DirectX −Y normal had its green channel inverted once; metadata stripped.                                                                                                                     |
| Ground 18         | M.Tolga Arslan (processing)                                     | <https://www.sharetextures.com/textures/ground/ground-18>   | CC0 1.0 — <https://creativecommons.org/publicdomain/zero/1.0/> | `brown_soil_albedo_512.webp`, `brown_soil_normal_512.webp`, `brown_soil_roughness_512.webp`                                                | 2026-12-08      | Manual interactive browser download from the asset page (`ground_18-1K.zip`, SHA-256 `316c0d5a2723a4a499c66b8944eaf4eb5b324a91de9cffae4e8f41519d76bac5`); no login, Patreon, API, or direct-link redistribution. Lanczos resize to 512 WebP (88/95/90); albedo normalized to 0.35–0.80 Rec.709 luma. The received DirectX −Y normal had its green channel inverted once; metadata stripped.                                                                                                                         |
| Playground Sand   | eye-candy.xyz                                                   | <https://polyhaven.com/a/playground_sand>                   | CC0 1.0 — <https://creativecommons.org/publicdomain/zero/1.0/> | `playground_sand_albedo_512.webp`, `playground_sand_normal_512.webp`, `playground_sand_roughness_512.webp`                                 | 2026-12-08      | Scripted download of the exact §4.4 Poly Haven URLs; no ShareTextures contact. Lanczos resize to 512 WebP (88/95/90); albedo normalized to 0.65–1.0 Rec.709 luma; the source normal is already OpenGL +Y; data maps stay linear; metadata stripped.                                                                                                                                                                                                                                                                 |
| Leaf Surface 512  | ambientCG                                                       | <https://ambientcg.com/a/LeafSet001>                        | CC0 1.0 — <https://creativecommons.org/publicdomain/zero/1.0/> | `leaf_surface_albedo_512.webp`                                                                                                             | 2026-12-08      | Repository-derived opaque garden albedo: every transparent/semitransparent pixel filled from the nearest originally opaque RGB with an exact Euclidean distance transform, alpha removed, existing normalized luma preserved; WebP quality 88 method 6; metadata stripped. The normal and roughness URLs reuse the unchanged foliage files.                                                                                                                                                                         |

### Exact download URLs

- **Asphalt Floor** — <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/asphalt_floor/asphalt_floor_diff_1k.jpg>, <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/asphalt_floor/asphalt_floor_nor_gl_1k.jpg>, <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/asphalt_floor/asphalt_floor_rough_1k.jpg>
- **Pavement 01** — <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/pavement_01/pavement_01_diff_1k.jpg>, <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/pavement_01/pavement_01_nor_gl_1k.jpg>, <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/pavement_01/pavement_01_rough_1k.jpg>
- **Beige Wall 001** — <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/beige_wall_001/beige_wall_001_diff_1k.jpg>, <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/beige_wall_001/beige_wall_001_nor_gl_1k.jpg>, <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/beige_wall_001/beige_wall_001_rough_1k.jpg>
- **White Stucco 02** — <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/white_stucco_02/white_stucco_02_diff_1k.jpg>, <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/white_stucco_02/white_stucco_02_nor_gl_1k.jpg>, <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/white_stucco_02/white_stucco_02_rough_1k.jpg>
- **Plastered Wall 02** — <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/plastered_wall_02/plastered_wall_02_diff_1k.jpg>, <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/plastered_wall_02/plastered_wall_02_nor_gl_1k.jpg>, <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/plastered_wall_02/plastered_wall_02_rough_1k.jpg>
- **Bark Brown 02** — <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/bark_brown_02/bark_brown_02_diff_1k.jpg>, <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/bark_brown_02/bark_brown_02_nor_gl_1k.jpg>, <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/bark_brown_02/bark_brown_02_rough_1k.jpg>
- **Blue Metal Plate** — <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/blue_metal_plate/blue_metal_plate_diff_1k.jpg>, <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/blue_metal_plate/blue_metal_plate_nor_gl_1k.jpg>, <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/blue_metal_plate/blue_metal_plate_rough_1k.jpg>
- **Leaf Set 001** — <https://ambientcg.com/get?file=LeafSet001_1K-JPG.zip>
- **Grass Ground** — <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/grass_ground/grass_ground_diff_1k.jpg>, <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/grass_ground/grass_ground_nor_gl_1k.jpg>, <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/grass_ground/grass_ground_rough_1k.jpg>
- **Playground Sand** — <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/playground_sand/playground_sand_diff_1k.jpg>, <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/playground_sand/playground_sand_nor_gl_1k.jpg>, <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/playground_sand/playground_sand_rough_1k.jpg>

### ShareTextures asset pages (manual intake, no direct file links)

These are the only ShareTextures URLs this repository records. They are ordinary asset pages, not
download files:

- **Roof 10** — <https://www.sharetextures.com/textures/roof/roof-10>
- **Anigre 1** — <https://www.sharetextures.com/textures/wood/anigre-1>
- **Plaster 51** — <https://www.sharetextures.com/textures/plaster/plaster-51>
- **Iron 1** — <https://www.sharetextures.com/textures/metal/iron-1>
- **Fabric 175** — <https://www.sharetextures.com/textures/fabric/fabric-175>
- **Ground 18** — <https://www.sharetextures.com/textures/ground/ground-18>
- Terms — <https://www.sharetextures.com/p/terms>; License — <https://www.sharetextures.com/p/license>

### Derived texture inventory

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
| `/assets/textures/building/stucco_albedo_1024.webp`           | 1024×1024  | 234530 | `a8d2b141075ad1fff56c74058309545b1124285bdc7a5a953a68d9e6563dc83f` |
| `/assets/textures/building/stucco_albedo_512.webp`            | 512×512    |  52138 | `9e8a36e69ff25a0ab25ee0ad217e4e172e2be595c356532c664a430e86af57c4` |
| `/assets/textures/building/stucco_normal_512.webp`            | 512×512    | 152510 | `8aec0b10849dc9ac4acdbfea0457b5b969ff3403a8b9e950e4838df6f0531d55` |
| `/assets/textures/building/stucco_roughness_512.webp`         | 512×512    |  15608 | `36e7341a792297eeb585a3d37a892bc1b8fd4903f2bcb8ce9ccfc7d982de8aeb` |
| `/assets/textures/building/render_albedo_1024.webp`           | 1024×1024  |  28632 | `f84efbba4d986e8bc3ab933f88783189c100e241c39ae1d1d0660453d34d64ea` |
| `/assets/textures/building/render_albedo_512.webp`            | 512×512    |   1854 | `c666dddaed8fb437a1a29efcd505bc76e55883dd1b0fcfddd41af0b655f035b9` |
| `/assets/textures/building/render_normal_512.webp`            | 512×512    | 113608 | `eac9c3dd67c4b3206d18bb7fa0ab6bc0f3060b21b16d734270086f6f58d50d50` |
| `/assets/textures/building/render_roughness_512.webp`         | 512×512    |    528 | `346c8578f69927021442701e87638621c3fee9dd4a161aa3999a12358e71921b` |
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

Total new committed texture payload: **2125734 bytes** (24 files, TASK-016) plus
**1992632 bytes** (24 files, TASK-017). TASK-024 adds 2 GLB files and **245664 bytes** and retires one. The full
shipped tree is **84 files and 17350378 bytes**. The effective ceiling is the verified 16,524,878-byte
baseline plus 4,194,304 bytes = **20,719,182 bytes**; the absolute cap is **24,718,396 bytes**. The
TASK-024 foliage group is 409,300 B (cap 409,300 B) and the props group is 87,820 B (cap 87,820 B).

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

### TASK-043 High and Ultra 2K texture variants

The six Poly Haven materials below also ship a 2K set for the High and Ultra quality tiers (2048×2048 albedo, 1024×1024 OpenGL +Y normal and roughness). The work is the same as the 1K and 512 sets above: same title, author, source page and license (CC0 1.0, <https://creativecommons.org/publicdomain/zero/1.0/>), downloaded on 2026-12-14 after a license recheck on the Poly Haven license page. Each 2K albedo uses the same tone recipe as the matching shipped set (percentile or mean/contrast luma normalization, or no color grading for Asphalt Floor and Grass Ground); Lanczos resize to WebP (albedo quality 85, normal quality 92, roughness quality 88, method 6); metadata stripped. Raw JPGs stay outside the repository. Recipe: `scripts/prepare-photoreal-2k-assets.py`; machine-readable record: `docs/reviews/TASK-043/asset-provenance.json`.

| Title           | Author                                                       | Source                                    | Files                                                                                                      |
| --------------- | ------------------------------------------------------------ | ----------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Asphalt Floor   | eye-candy.xyz                                                | <https://polyhaven.com/a/asphalt_floor>   | `asphalt_floor_albedo_2048.webp`, `asphalt_floor_normal_1024.webp`, `asphalt_floor_roughness_1024.webp`    |
| Pavement 01     | Rob Tuytel                                                   | <https://polyhaven.com/a/pavement_01>     | `pavement_01_albedo_2048.webp`, `pavement_01_normal_1024.webp`, `pavement_01_roughness_1024.webp`          |
| Beige Wall 001  | Dimitrios Savva (photography) and Rico Cilliers (processing) | <https://polyhaven.com/a/beige_wall_001>  | `beige_wall_001_albedo_2048.webp`, `beige_wall_001_normal_1024.webp`, `beige_wall_001_roughness_1024.webp` |
| White Stucco 02 | Dimitrios Savva                                              | <https://polyhaven.com/a/white_stucco_02> | `stucco_albedo_2048.webp`, `stucco_normal_1024.webp`, `stucco_roughness_1024.webp`                         |
| Bark Brown 02   | Rob Tuytel                                                   | <https://polyhaven.com/a/bark_brown_02>   | `bark_brown_02_albedo_2048.webp`, `bark_brown_02_normal_1024.webp`, `bark_brown_02_roughness_1024.webp`    |
| Grass Ground    | Charlotte Baglioni                                           | <https://polyhaven.com/a/grass_ground>    | `grass_ground_albedo_2048.webp`, `grass_ground_normal_1024.webp`, `grass_ground_roughness_1024.webp`       |

#### Exact 2K download URLs

- **Asphalt Floor** — <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/asphalt_floor/asphalt_floor_diff_2k.jpg>, <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/asphalt_floor/asphalt_floor_nor_gl_2k.jpg>, <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/asphalt_floor/asphalt_floor_rough_2k.jpg>
- **Pavement 01** — <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/pavement_01/pavement_01_diff_2k.jpg>, <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/pavement_01/pavement_01_nor_gl_2k.jpg>, <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/pavement_01/pavement_01_rough_2k.jpg>
- **Beige Wall 001** — <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/beige_wall_001/beige_wall_001_diff_2k.jpg>, <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/beige_wall_001/beige_wall_001_nor_gl_2k.jpg>, <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/beige_wall_001/beige_wall_001_rough_2k.jpg>
- **White Stucco 02** — <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/white_stucco_02/white_stucco_02_diff_2k.jpg>, <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/white_stucco_02/white_stucco_02_nor_gl_2k.jpg>, <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/white_stucco_02/white_stucco_02_rough_2k.jpg>
- **Bark Brown 02** — <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/bark_brown_02/bark_brown_02_diff_2k.jpg>, <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/bark_brown_02/bark_brown_02_nor_gl_2k.jpg>, <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/bark_brown_02/bark_brown_02_rough_2k.jpg>
- **Grass Ground** — <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/grass_ground/grass_ground_diff_2k.jpg>, <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/grass_ground/grass_ground_nor_gl_2k.jpg>, <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/grass_ground/grass_ground_rough_2k.jpg>

#### 2K derived texture inventory

| File                                                         | Dimensions |   Bytes | SHA-256                                                            |
| ------------------------------------------------------------ | ---------- | ------: | ------------------------------------------------------------------ |
| `/assets/textures/road/asphalt_floor_albedo_2048.webp`       | 2048×2048  | 1753774 | `3c422b15c5772af1f36883c8a98733320c45ba5e60d85947944bcf0be0cb6f0b` |
| `/assets/textures/road/asphalt_floor_normal_1024.webp`       | 1024×1024  |  624978 | `36a97dca7b0dd7019100e3ed615837e75cef3e71694d97e893adfe0b37acf246` |
| `/assets/textures/road/asphalt_floor_roughness_1024.webp`    | 1024×1024  |  104666 | `7f737fdd188d8ef59aa14c83cb9f58cac998944eaa3e42020d8517d1f42be69a` |
| `/assets/textures/pavement/pavement_01_albedo_2048.webp`     | 2048×2048  | 1057662 | `f87f8f588728244d7c286997e562aca7b11601aabdf0e3a9098de7be945d1cfd` |
| `/assets/textures/pavement/pavement_01_normal_1024.webp`     | 1024×1024  |  228922 | `f6ecac2968ea572fa7d9cf16b3f795ff53c5b73049e4ccf1f40a0a7aca1ad85f` |
| `/assets/textures/pavement/pavement_01_roughness_1024.webp`  | 1024×1024  |  243024 | `ee1ff4cf1ae441ab237dfdde87c78f62fa4cbc51e1277f64b6d0457658cc35dc` |
| `/assets/textures/facade/beige_wall_001_albedo_2048.webp`    | 2048×2048  |  869594 | `50f9f14118a8f7c45e3594ff39bca46391bd125dbbdac0d8e3668ad1e00f128f` |
| `/assets/textures/facade/beige_wall_001_normal_1024.webp`    | 1024×1024  |  252806 | `136d9704798400679c6bbdd450e9c98ef1dfa9a76557e7d8ce30a0a3a3355e7e` |
| `/assets/textures/facade/beige_wall_001_roughness_1024.webp` | 1024×1024  |  142186 | `e5186b4b5578e2e28c7b82eddf5016f59fd101b9c6a87ca6525422701a2dbc9f` |
| `/assets/textures/building/stucco_albedo_2048.webp`          | 2048×2048  |  818068 | `1e146eb54f4fc99e890cd8c37958b85a5ee1679b16d727c9028822061a70d0e5` |
| `/assets/textures/building/stucco_normal_1024.webp`          | 1024×1024  |  545000 | `75bd3a6643c3da92807f19c51b0209f656b13af9f50238178b9cf771eea0959a` |
| `/assets/textures/building/stucco_roughness_1024.webp`       | 1024×1024  |   60546 | `b7c8ce1d9865f29b38fe0731a2fbcf8e10234288d6d7159c8da0f1634291dd5c` |
| `/assets/textures/bark/bark_brown_02_albedo_2048.webp`       | 2048×2048  |  923152 | `0b58f9f94728ff58ffc50122352eaa3314baf45c5dbfae4595ca50175e5bf1d7` |
| `/assets/textures/bark/bark_brown_02_normal_1024.webp`       | 1024×1024  |  511290 | `cfc65f67a833f8992f450875edb0519359c3216dba81d1ae1b94c857a96b12b3` |
| `/assets/textures/bark/bark_brown_02_roughness_1024.webp`    | 1024×1024  |  192976 | `789e574017e299c2cee0dbba3384276b4c6d0df936a4e794f82adadcaee5d81d` |
| `/assets/textures/grass/grass_ground_albedo_2048.webp`       | 2048×2048  | 1086446 | `e06edf0e9bb063489bb778ea91d9a50a2290dfcaea5c2dec18ea55de10821fad` |
| `/assets/textures/grass/grass_ground_normal_1024.webp`       | 1024×1024  |  594202 | `9873e7c0608f0c68a34fa44186e22ee1ac9f4937744400a71b57f435403f4e60` |
| `/assets/textures/grass/grass_ground_roughness_1024.webp`    | 1024×1024  |    6728 | `857e9058ad1d402935728795945bba2532918b17e8dcb5a871f8e8875e437b26` |

### TASK-044 shopping-center floor textures

Two Poly Haven materials give the shopping-center floors their photographic surface, shipped as the full 512, 1K and 2K ladder (albedo 2048, 1024, 512; OpenGL +Y normal 1024, 512; roughness 1024, 512; the Medium and Low tiers share the 512 data maps). Work done by this project: Lanczos resize to WebP (method 6; albedo quality 85, normal 92, roughness 88), albedo keeps the photographed colour (no tone remap), data maps stay linear, metadata stripped. Both are CC0 1.0 (<https://creativecommons.org/publicdomain/zero/1.0/>); the license was rechecked on 2026-12-14. The reproducible utility is `scripts/prepare-mall-photoreal-assets.py`; provenance is `docs/reviews/TASK-044/asset-provenance.json`.

| Title           | Author          | Source                                    | Files                                                                                                                                                                                                                                                         |
| --------------- | --------------- | ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Marble 01       | Rob Tuytel      | <https://polyhaven.com/a/marble_01>       | `marble_01_albedo_2048.webp`, `marble_01_albedo_1024.webp`, `marble_01_albedo_512.webp`, `marble_01_normal_1024.webp`, `marble_01_normal_512.webp`, `marble_01_roughness_1024.webp`, `marble_01_roughness_512.webp`                                           |
| Oak Wood Planks | Dimitrios Savva | <https://polyhaven.com/a/oak_wood_planks> | `oak_wood_planks_albedo_2048.webp`, `oak_wood_planks_albedo_1024.webp`, `oak_wood_planks_albedo_512.webp`, `oak_wood_planks_normal_1024.webp`, `oak_wood_planks_normal_512.webp`, `oak_wood_planks_roughness_1024.webp`, `oak_wood_planks_roughness_512.webp` |

#### Exact TASK-044 download URLs

- **Marble 01** — <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/marble_01/marble_01_diff_2k.jpg>, <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/marble_01/marble_01_nor_gl_2k.jpg>, <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/marble_01/marble_01_rough_2k.jpg>
- **Oak Wood Planks** — <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/oak_wood_planks/oak_wood_planks_diff_2k.jpg>, <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/oak_wood_planks/oak_wood_planks_nor_gl_2k.jpg>, <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/oak_wood_planks/oak_wood_planks_rough_2k.jpg>

#### TASK-044 derived texture inventory

| File                                                        | Dimensions |  Bytes | SHA-256                                                            |
| ----------------------------------------------------------- | ---------- | -----: | ------------------------------------------------------------------ |
| `/assets/textures/mall/marble_01_albedo_2048.webp`          | 2048×2048  | 299856 | `386e9bc3c55cd72c0eda9b396856637a90932c8fb94b4b8100e18abb6d48ba69` |
| `/assets/textures/mall/marble_01_albedo_1024.webp`          | 1024×1024  |  65934 | `215e12e6e381283d5fa66c1c9a5eef8e1894dcd2dd600ae1d61942224f662a75` |
| `/assets/textures/mall/marble_01_albedo_512.webp`           | 512×512    |  14688 | `71465a781a52c4b79ea64fdd9d2851133c2730520ba15cfd836580fd35d04bff` |
| `/assets/textures/mall/marble_01_normal_1024.webp`          | 1024×1024  |  13264 | `69e62c3c538208c52963a2be243dba648985a0c56b8d4309088fdf3ec41a0a7a` |
| `/assets/textures/mall/marble_01_normal_512.webp`           | 512×512    |   3322 | `86f6d1ca2ca795525ed5d01753d0aeba31c06e350cfbde13136e41a171e949d2` |
| `/assets/textures/mall/marble_01_roughness_1024.webp`       | 1024×1024  |  21964 | `16fb55fbb23fd5b40dead39db9b9ed831051e1fdbb7df11cddd22e1cf998adc8` |
| `/assets/textures/mall/marble_01_roughness_512.webp`        | 512×512    |   8310 | `f87a849497f4df82373f7926023c9a6fda7bacf692baaa1198f3e32d495588d4` |
| `/assets/textures/mall/oak_wood_planks_albedo_2048.webp`    | 2048×2048  | 526978 | `07d93b0bbb0c0b24b8ff315cc257e496f8f3ae659db16531bef75c7d232258f9` |
| `/assets/textures/mall/oak_wood_planks_albedo_1024.webp`    | 1024×1024  | 136132 | `cc22bd72e4908c884bfeeb4c4713608c5814a213f6dd17bef255453b5733a153` |
| `/assets/textures/mall/oak_wood_planks_albedo_512.webp`     | 512×512    |  31854 | `2a121d9875a263f90bba595788a54f8ed63503afa4ce51b1dd7a649d4febc9bb` |
| `/assets/textures/mall/oak_wood_planks_normal_1024.webp`    | 1024×1024  |  12674 | `bfee436d2951bcad2c9f21bb76131be46608d520672f835ff85bf7df74bb32cc` |
| `/assets/textures/mall/oak_wood_planks_normal_512.webp`     | 512×512    |   1248 | `e65e952921f7acaad827d271cb35e949be0076692c4229e6b2c4429355f49652` |
| `/assets/textures/mall/oak_wood_planks_roughness_1024.webp` | 1024×1024  | 359132 | `62a50b52f35607f76d73feece9e3ff454686d5cc37dd1a371af4f6a2e8334b9b` |
| `/assets/textures/mall/oak_wood_planks_roughness_512.webp`  | 512×512    |  76900 | `0dba2448572648b5e2d08fdf54d8f5b20fb94c04f9812edab4035474998af8ea` |

### TASK-077 home finish textures

Three Poly Haven materials give the exposed brick, the walnut and the herringbone parquet of the home editor their photographic surface, shipped as the full 512, 1K and 2K ladder (albedo 2048, 1024, 512; OpenGL +Y normal 1024, 512; roughness 1024, 512; WebP, metadata stripped). The painted and grey bricks and the wood-clad walls are recoloured from them in the browser. Licence: CC0 1.0 (<https://creativecommons.org/publicdomain/zero/1.0/>), reviewed 2026-12-24. The other finishes are drawn by the game itself.

| Title               | Author          | Source                                        | Files                                                                                                                                                                                                                                                                                     |
| ------------------- | --------------- | --------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Red Brick           | Rob Tuytel      | <https://polyhaven.com/a/red_brick>           | `red_brick_albedo_2048.webp`, `red_brick_albedo_1024.webp`, `red_brick_albedo_512.webp`, `red_brick_normal_1024.webp`, `red_brick_normal_512.webp`, `red_brick_roughness_1024.webp`, `red_brick_roughness_512.webp`                                                                       |
| Wood Floor          | Dimitrios Savva | <https://polyhaven.com/a/wood_floor>          | `wood_floor_albedo_2048.webp`, `wood_floor_albedo_1024.webp`, `wood_floor_albedo_512.webp`, `wood_floor_normal_1024.webp`, `wood_floor_normal_512.webp`, `wood_floor_roughness_1024.webp`, `wood_floor_roughness_512.webp`                                                                |
| Herringbone Parquet | Dimitrios Savva | <https://polyhaven.com/a/herringbone_parquet> | `herringbone_parquet_albedo_2048.webp`, `herringbone_parquet_albedo_1024.webp`, `herringbone_parquet_albedo_512.webp`, `herringbone_parquet_normal_1024.webp`, `herringbone_parquet_normal_512.webp`, `herringbone_parquet_roughness_1024.webp`, `herringbone_parquet_roughness_512.webp` |

#### Exact TASK-077 download URLs

- **Red Brick** — <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/red_brick/red_brick_diff_2k.jpg>, <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/red_brick/red_brick_nor_gl_2k.jpg>, <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/red_brick/red_brick_rough_2k.jpg>
- **Wood Floor** — <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/wood_floor/wood_floor_diff_2k.jpg>, <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/wood_floor/wood_floor_nor_gl_2k.jpg>, <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/wood_floor/wood_floor_rough_2k.jpg>
- **Herringbone Parquet** — <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/herringbone_parquet/herringbone_parquet_diff_2k.jpg>, <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/herringbone_parquet/herringbone_parquet_nor_gl_2k.jpg>, <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/2k/herringbone_parquet/herringbone_parquet_rough_2k.jpg>

#### TASK-077 derived texture inventory

| File                                                            | Dimensions |  Bytes | SHA-256                                                            |
| --------------------------------------------------------------- | ---------- | -----: | ------------------------------------------------------------------ |
| `/assets/textures/home/red_brick_albedo_2048.webp`              | 2048×2048  | 638898 | `8b35076f313bccfb4ea9ebba30a1b73bbfc59758b32bf6a46ebce2bf3c47e6d4` |
| `/assets/textures/home/red_brick_albedo_1024.webp`              | 1024×1024  | 136114 | `5513b637d6711c8259fa1dd5112da9618797dc024517b5c10f8055a3d535b463` |
| `/assets/textures/home/red_brick_albedo_512.webp`               | 512×512    |  37030 | `115c9266a624560b7a060e34f40a4c9c09d3913a20ef59f4e87eba32abed2f51` |
| `/assets/textures/home/red_brick_normal_1024.webp`              | 1024×1024  | 465466 | `dc21660db0baa26078cf2257c2e9e69601ced364609241c5297b1a98c77c7620` |
| `/assets/textures/home/red_brick_normal_512.webp`               | 512×512    | 106994 | `90d24306037b61643426d45924e8e14a419aa0ce31bd84d98cf109491762e93d` |
| `/assets/textures/home/red_brick_roughness_1024.webp`           | 1024×1024  |  13252 | `b15364b8b32f533c540116c4657ababcf227a921dbf73409c3331c590db8a00b` |
| `/assets/textures/home/red_brick_roughness_512.webp`            | 512×512    |   5584 | `a78ab658fe090b93ac29a130ed402c1c728be0b6b8a5a2daec4ad754d66e7891` |
| `/assets/textures/home/wood_floor_albedo_2048.webp`             | 2048×2048  | 628406 | `59531a63b81096ded3e2b0c518c9084e9b1db580dbe92710c82308740aac79dd` |
| `/assets/textures/home/wood_floor_albedo_1024.webp`             | 1024×1024  | 144922 | `887fb5dcb2766d290015475aa95090b10884f1e78df9aa93b634d5d0c77b2389` |
| `/assets/textures/home/wood_floor_albedo_512.webp`              | 512×512    |  27292 | `9d5bef25a0e9617f72bb772860758b683b44299e34bec9aa4b2a62cf45b562bd` |
| `/assets/textures/home/wood_floor_normal_1024.webp`             | 1024×1024  |  38402 | `9d3961edda163e3ac80a372fa04085877b2e7c4e1693192ed350b7eaa9904217` |
| `/assets/textures/home/wood_floor_normal_512.webp`              | 512×512    |   3404 | `4a236af599f53b867d3fe14259f198cbb72ef0e1d8a850a31d494cf1d34bb4aa` |
| `/assets/textures/home/wood_floor_roughness_1024.webp`          | 1024×1024  | 109482 | `1605d3ac357d61392455a6921237908a99d123c5faa9f5dc61ae23296f3e6127` |
| `/assets/textures/home/wood_floor_roughness_512.webp`           | 512×512    |  16868 | `bcc610f118eb842eb157e10a0cfd85ba0ea34ef2080c1de0b5492b00ca4f2a7a` |
| `/assets/textures/home/herringbone_parquet_albedo_2048.webp`    | 2048×2048  | 852608 | `dfb6451eee77759032d834026277a3ca5ee6033b99a7662ade11951500a6675d` |
| `/assets/textures/home/herringbone_parquet_albedo_1024.webp`    | 1024×1024  | 184084 | `857e5650fe6f899bee8eeebbb3905d75334f5da69c3f75cf6b7076e43e96700a` |
| `/assets/textures/home/herringbone_parquet_albedo_512.webp`     | 512×512    |  43342 | `4d6c4116101855eed09cc31b2195bab48382638372a273316e60ff08ca25daa1` |
| `/assets/textures/home/herringbone_parquet_normal_1024.webp`    | 1024×1024  |  30356 | `1075c55d246490bb911d1f76e5b255b225b517d240964854e81f375fbbe1c830` |
| `/assets/textures/home/herringbone_parquet_normal_512.webp`     | 512×512    |   6394 | `bb36864dcae7e54c9c5d8becc5828976bae6a0b2a2b4f0a5209af8a184ff9dbc` |
| `/assets/textures/home/herringbone_parquet_roughness_1024.webp` | 1024×1024  |  93426 | `f573a0a73796479a31656b034411b18826500da7ebdd973c7ae842010cd303c6` |
| `/assets/textures/home/herringbone_parquet_roughness_512.webp`  | 512×512    |  16208 | `65a7b71dd4be11ec46bdfca4a3800239ec32716f6dab4bca5bcfe6df9f4746fe` |

### TASK-059 character garment fabrics

Seven Poly Haven materials give the generated character garments their woven, knitted and leather surfaces (cotton jersey tees, fleece hoodies, wool knit, denim, wool suiting, leather and a synthetic stretch weave), shipped as 512 WebP albedo, OpenGL +Y normal and roughness maps. Work done by this project: Lanczos resize to 512 WebP (method 6; albedo quality 86, normal 92, roughness 88); albedo converted to Rec.709 luma and normalized to the 0.62–1.0 range with equal R/G/B so the runtime tints each garment with its catalog colour; data maps stay linear; metadata stripped. All are CC0 1.0 (<https://creativecommons.org/publicdomain/zero/1.0/>); the license was rechecked on 2026-12-17. The reproducible utility is `scripts/prepare-character-fabrics.py`; provenance is `docs/reviews/TASK-059/fabric-provenance.json`.

| Title                 | Author                                              | Source                                          | Files                                                                                                |
| --------------------- | --------------------------------------------------- | ----------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Cotton Jersey         | colormass (photography), Rico Cilliers (processing) | <https://polyhaven.com/a/cotton_jersey>         | `cotton_jersey_albedo_512.webp`, `cotton_jersey_normal_512.webp`, `cotton_jersey_roughness_512.webp` |
| Jogging Melange       | colormass (photography), Rico Cilliers (processing) | <https://polyhaven.com/a/jogging_melange>       | `fleece_albedo_512.webp`, `fleece_normal_512.webp`, `fleece_roughness_512.webp`                      |
| Wool Boucle           | colormass (photography), Rico Cilliers (processing) | <https://polyhaven.com/a/wool_boucle>           | `wool_knit_albedo_512.webp`, `wool_knit_normal_512.webp`, `wool_knit_roughness_512.webp`             |
| Denim Fabric 03       | colormass (photography), Rico Cilliers (processing) | <https://polyhaven.com/a/denim_fabric_03>       | `denim_albedo_512.webp`, `denim_normal_512.webp`, `denim_roughness_512.webp`                         |
| Poly Wool Herringbone | colormass (photography), Rico Cilliers (processing) | <https://polyhaven.com/a/poly_wool_herringbone> | `wool_suiting_albedo_512.webp`, `wool_suiting_normal_512.webp`, `wool_suiting_roughness_512.webp`    |
| Brown Leather         | Rob Tuytel                                          | <https://polyhaven.com/a/brown_leather>         | `leather_albedo_512.webp`, `leather_normal_512.webp`, `leather_roughness_512.webp`                   |
| Bi Stretch            | colormass (photography), Rico Cilliers (processing) | <https://polyhaven.com/a/bi_stretch>            | `synthetic_albedo_512.webp`, `synthetic_normal_512.webp`, `synthetic_roughness_512.webp`             |

#### Exact TASK-059 download URLs

- **Cotton Jersey** — <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/cotton_jersey/cotton_jersey_diff_1k.jpg>, <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/cotton_jersey/cotton_jersey_nor_gl_1k.jpg>, <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/cotton_jersey/cotton_jersey_rough_1k.jpg>
- **Jogging Melange** — <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/jogging_melange/jogging_melange_diff_1k.jpg>, <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/jogging_melange/jogging_melange_nor_gl_1k.jpg>, <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/jogging_melange/jogging_melange_rough_1k.jpg>
- **Wool Boucle** — <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/wool_boucle/wool_boucle_diff_1k.jpg>, <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/wool_boucle/wool_boucle_nor_gl_1k.jpg>, <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/wool_boucle/wool_boucle_rough_1k.jpg>
- **Denim Fabric 03** — <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/denim_fabric_03/denim_fabric_03_diff_1k.jpg>, <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/denim_fabric_03/denim_fabric_03_nor_gl_1k.jpg>, <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/denim_fabric_03/denim_fabric_03_rough_1k.jpg>
- **Poly Wool Herringbone** — <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/poly_wool_herringbone/poly_wool_herringbone_diff_1k.jpg>, <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/poly_wool_herringbone/poly_wool_herringbone_nor_gl_1k.jpg>, <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/poly_wool_herringbone/poly_wool_herringbone_rough_1k.jpg>
- **Brown Leather** — <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/brown_leather/brown_leather_albedo_1k.jpg>, <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/brown_leather/brown_leather_nor_gl_1k.jpg>, <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/brown_leather/brown_leather_rough_1k.jpg>
- **Bi Stretch** — <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/bi_stretch/bi_stretch_diff_1k.jpg>, <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/bi_stretch/bi_stretch_nor_gl_1k.jpg>, <https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/bi_stretch/bi_stretch_rough_1k.jpg>

#### TASK-059 derived texture inventory

| File                                                        | Dimensions |  Bytes | SHA-256                                                            |
| ----------------------------------------------------------- | ---------- | -----: | ------------------------------------------------------------------ |
| `/assets/textures/garment/cotton_jersey_albedo_512.webp`    | 512×512    |  84426 | `258859c24edf4ae59e30ac08eb91adef0bf043c22251c664b8f7d0911b309b20` |
| `/assets/textures/garment/cotton_jersey_normal_512.webp`    | 512×512    |   9464 | `280569b9df488c573206777c66f0f6b2b9216eb0de5bfa0f2f7d35d1b3e1f9e6` |
| `/assets/textures/garment/cotton_jersey_roughness_512.webp` | 512×512    |  59164 | `3a027bf8ed2df4dfc6bfc9fbccf1e399f14f878d5fb196a6868585dbc277bedd` |
| `/assets/textures/garment/fleece_albedo_512.webp`           | 512×512    |  82376 | `550d9b0869cebdde740663a9879b39e49db5c5c1fcb3ae8e0a14f8d1a9295a8a` |
| `/assets/textures/garment/fleece_normal_512.webp`           | 512×512    |  58374 | `139e49f002c4c03541c6e0df87c430572dfe98328ccc64df84e3054eb10692bb` |
| `/assets/textures/garment/fleece_roughness_512.webp`        | 512×512    |  76012 | `7b6c1a318a5b5b70ecf3638dfbc3d260d74c617dc5ad8d39c031ac304db6db84` |
| `/assets/textures/garment/wool_knit_albedo_512.webp`        | 512×512    |  71420 | `3a7244ed1be93f3d22ccd7b44a931e2dd8acd61a4a9d049056f800ee63869f6c` |
| `/assets/textures/garment/wool_knit_normal_512.webp`        | 512×512    | 117790 | `929da1c1ce5799b113f5e5706b921e46453267e683f0df71366f6189f49a393b` |
| `/assets/textures/garment/wool_knit_roughness_512.webp`     | 512×512    | 110960 | `980d45a44ba9dfbcc0353619060b620efbd3542b82780bc7311132d2f532686a` |
| `/assets/textures/garment/denim_albedo_512.webp`            | 512×512    |  96156 | `ad55fa54a1061af53469a18c3dae2b1ad7c52dcacc0bcb91ae6eabe649232e4f` |
| `/assets/textures/garment/denim_normal_512.webp`            | 512×512    |  64232 | `f6f890c035a842d814859d1fe9bc1421862a886baca172416ff5b5e995e9f267` |
| `/assets/textures/garment/denim_roughness_512.webp`         | 512×512    |  57172 | `f85e60df9363da5d97fd923a8cefbc399b7548f6105b66c47f1a7d550efb6736` |
| `/assets/textures/garment/wool_suiting_albedo_512.webp`     | 512×512    | 100008 | `1eaf5b66b2d368dbbc7b8aff9e47276fc0ffc7f51e0143dcf50c63277ac0fca7` |
| `/assets/textures/garment/wool_suiting_normal_512.webp`     | 512×512    |  88992 | `e0aa0cc160e61e824e994b3e3c29b2be9074bc301658b73fbe4651a3c13c4d2d` |
| `/assets/textures/garment/wool_suiting_roughness_512.webp`  | 512×512    |  67892 | `0c2cc23e3b3059a9f08b4cda1cc62db0bd64098231333911040d485f0b377d36` |
| `/assets/textures/garment/leather_albedo_512.webp`          | 512×512    | 102088 | `e31d2dc31dda7d6a608aefd715b301a10ae6b0f985f3c05fd3add531560885eb` |
| `/assets/textures/garment/leather_normal_512.webp`          | 512×512    |  85304 | `be9dcc5969845618a575681e7bf6870ebd56fa38becb7e062d70545fb6c2b880` |
| `/assets/textures/garment/leather_roughness_512.webp`       | 512×512    | 126702 | `feb7221808419002d305f797c28c3cdeb444b80d4d11aeecd50385ebf45f39f2` |
| `/assets/textures/garment/synthetic_albedo_512.webp`        | 512×512    |  32502 | `4a1204dd7f55aa01f43eb8119dea8c09109300831a062aea63143a7e16e7f8f7` |
| `/assets/textures/garment/synthetic_normal_512.webp`        | 512×512    |   2246 | `fd44054f350920939504cb6c42c0cab53260864c6e9e1e3eb436d4a84fa97ad7` |
| `/assets/textures/garment/synthetic_roughness_512.webp`     | 512×512    |   6828 | `ba43cd46ec67744ce2a2dd20d5042f35cdfe912a195bd48e16495b09fc587c44` |

### TASK-047 pipeline outputs (derived, not new sources)

Produced by `scripts/optimize-assets.mjs` (`pnpm assets:optimize`) from the grass-ground and mall
floor textures (TASK-016/017/044 entries) and the five TASK-019 prop GLBs. Each output keeps its
source's licence (CC0 1.0 for these sources) and is a re-encoding only: KTX2 (Basis Universal ETC1S for
colour and roughness, UASTC for normal maps, mipmaps generated) or GLB with meshopt compression.
Source WebP and JPEG files are unchanged; the outputs are a separate tree that is not yet wired into
the loaders.

Derived files (the verifier checks each path and its KTX2 or GLB signature):

- `assets/optimized/models/props/bench.glb`
- `assets/optimized/models/props/circular-flower-bed.glb`
- `assets/optimized/models/props/park-lamp-post.glb`
- `assets/optimized/models/props/park-seesaw.glb`
- `assets/optimized/models/props/park-swing-set.glb`
- `assets/optimized/textures/grass/grass_ground_albedo_2048.ktx2`
- `assets/optimized/textures/grass/grass_ground_albedo_512.ktx2`
- `assets/optimized/textures/grass/grass_ground_diff_1k.ktx2`
- `assets/optimized/textures/grass/grass_ground_nor_gl_1k.ktx2`
- `assets/optimized/textures/grass/grass_ground_normal_1024.ktx2`
- `assets/optimized/textures/grass/grass_ground_normal_512.ktx2`
- `assets/optimized/textures/grass/grass_ground_rough_1k.ktx2`
- `assets/optimized/textures/grass/grass_ground_roughness_1024.ktx2`
- `assets/optimized/textures/grass/grass_ground_roughness_512.ktx2`
- `assets/optimized/textures/mall/marble_01_albedo_1024.ktx2`
- `assets/optimized/textures/mall/marble_01_albedo_2048.ktx2`
- `assets/optimized/textures/mall/marble_01_albedo_512.ktx2`
- `assets/optimized/textures/mall/marble_01_normal_1024.ktx2`
- `assets/optimized/textures/mall/marble_01_normal_512.ktx2`
- `assets/optimized/textures/mall/marble_01_roughness_1024.ktx2`
- `assets/optimized/textures/mall/marble_01_roughness_512.ktx2`
- `assets/optimized/textures/mall/oak_wood_planks_albedo_1024.ktx2`
- `assets/optimized/textures/mall/oak_wood_planks_albedo_2048.ktx2`
- `assets/optimized/textures/mall/oak_wood_planks_albedo_512.ktx2`
- `assets/optimized/textures/mall/oak_wood_planks_normal_1024.ktx2`
- `assets/optimized/textures/mall/oak_wood_planks_normal_512.ktx2`
- `assets/optimized/textures/mall/oak_wood_planks_roughness_1024.ktx2`
- `assets/optimized/textures/mall/oak_wood_planks_roughness_512.ktx2`

Runtime decoders self-hosted from three.js (MIT, `three` package `examples/jsm/libs`), copied by the
same script: `apps/web/public/libs/basis/basis_transcoder.js`,
`apps/web/public/libs/basis/basis_transcoder.wasm`, and
`apps/web/public/libs/meshopt/meshopt_decoder.module.js`.

## Environment Maps

| Asset                  | Author / copyright holder | Source                                           | License                                                    | Files                           | Modifications                                   |
| ---------------------- | ------------------------- | ------------------------------------------------ | ---------------------------------------------------------- | ------------------------------- | ----------------------------------------------- |
| Kiara 7 Late-Afternoon | Greg Zaal                 | <https://polyhaven.com/a/kiara_7_late-afternoon> | CC0 — <https://creativecommons.org/publicdomain/zero/1.0/> | `kiara_7_late-afternoon_1k.hdr` | None. The 1K HDR variant is used as downloaded. |

## Fonts

Fredoka and Nunito are bundled from `@fontsource-variable` (SIL Open Font License 1.1). No font
files were added by TASK-003 Phase 3.1.

## Mixamo and character licensing

The characters are MakeHuman bodies under CC0 (TASK-062). They replaced the Mixamo characters Remy and
Kate, which no longer ship; `remy` and `kate` survive only as internal ids and in the names of the
animation files. The locomotion and action clips still come from Mixamo's free animation library.
Mixamo (<https://www.mixamo.com>) content is used under the
[Mixamo License](https://helpx.adobe.com/creative-cloud/faq/mixamo-faq.html) with no payment card.
The shipped derivative animation GLBs are listed above with their source filenames and modifications.

The CC0 **Animated Human** by Quaternius remains shipped as the `?assetProbe=1` validation asset. It
includes Idle and Walk clips (plus Run, Jump, Punch, Death, and Working). It is not the player
character.

Raw Mixamo downloads remain in `assets-src/`, which is excluded from Git and the container build
context. Only the optimized files under `apps/web/public/assets/` ship. The asset verifier allows
only `KHR_mesh_quantization` and `EXT_texture_webp` as required extensions, plus
`EXT_meshopt_compression` in the MakeHuman pack, whose decoder the game hosts itself, so no external
decoder is downloaded.

## Verification

- The 1K Grass Ground and Kiara 7 files were downloaded from Poly Haven's official file host and
  their MD5 hashes match the Poly Haven API metadata.
- `humanoid.glb` and `bench.glb` were downloaded from Poly Pizza's static GLB host after checking
  each model page reports `Licence: CC0 1.0` and `Animated` as applicable.
- The six TASK-017 ShareTextures archives were obtained by manual interactive browser download on
  2026-12-08; their received-file SHA-256 values are recorded in the manifest, the sanitized
  source-selection record, and the TASK-017 provenance report. Their normal maps were measured as
  DirectX −Y and inverted once so every shipped normal is OpenGL +Y.
- The seven TASK-019 GLBs were downloaded once each from the exact immutable
  `https://cdn.3dassets.dev/assets/<id>/v1/model.glb` URL on 2026-12-09 after a read-only
  `get_asset` recheck recorded `status: published` and `license.slug: cc0-1.0`; raw sources stayed in
  an external cache. The verifier reads the full accepted selection, matches the exact 70–75-file
  count and hashes, and applies strict used-extension, external-URI, embedded-image (≤1024²), and
  OPAQUE/MASK validation to TASK-019 entries without retro-rejecting the legacy character extensions.
- The verifier checks the exact 24,718,396-byte absolute cap, the 20,448,154-byte effective
  baseline+4 MiB ceiling, the 4 MiB net increase, the 68+N file count, every TASK-016/TASK-017/
  TASK-019 group cap, filesystem/manifest coverage, per-provider provenance, and every notice row. It
  also rejects any direct ShareTextures asset-file URL in the manifest, notices, or TASK-017
  provenance records. The 2026-12-09 TASK-019 run reports **75 files and 16,524,878 bytes** with
  `All checks passed.` See `scripts/verify-assets.mjs` and
  [`docs/reviews/TASK-019/evidence.md`](docs/reviews/TASK-019/evidence.md).
