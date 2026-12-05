# Third-Party Notices

This project uses the following third-party assets under their respective licenses. Every file
shipped under `apps/web/public/assets/` is listed here with its author, source, license, and
modifications. The canonical machine-readable inventory is
`apps/web/src/game/loaders/assetManifest.ts`; `scripts/verify-assets.mjs` checks that every manifest
file exists, has the expected signature, and is referenced in this document.

Last updated: 2026-12-05 for TASK-003 Phase 3.1.

## 3D Models

| Asset          | Author / copyright holder | Source                                                                         | License                                                        | Files          | Modifications                                                                                                                                                                                                                                                                                                               |
| -------------- | ------------------------- | ------------------------------------------------------------------------------ | -------------------------------------------------------------- | -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Animated Human | Quaternius                | <https://poly.pizza/m/c3Ibh9I3udk> (original author: <https://quaternius.com>) | CC0 1.0 — <https://creativecommons.org/publicdomain/zero/1.0/> | `humanoid.glb` | None by this project. The GLB is used as downloaded from Poly Pizza; Poly Pizza converted the original FBX to GLB. The file has no `extensionsUsed` or `extensionsRequired` entries. Embedded clips: ArmatureAction.002, Death, Idle, Jump, Punch, Run, Walk, Working (the source names carry a `Human Armature\|` prefix). |
| Bench          | Quaternius                | <https://poly.pizza/m/jLxjFxFRpw> (original author: <https://quaternius.com>)  | CC0 1.0 — <https://creativecommons.org/publicdomain/zero/1.0/> | `bench.glb`    | None by this project. The GLB is used as downloaded from Poly Pizza; Poly Pizza converted the original FBX to GLB. The file has no `extensionsUsed` or `extensionsRequired` entries.                                                                                                                                        |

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

The character pipeline intentionally does **not** include Mixamo files in this phase. Mixamo
(<https://www.mixamo.com>) offers free animations, but downloading them requires an Adobe account
login that the automation environment does not have. No Mixamo rip is used.

The shipped character is the CC0 **Animated Human** by Quaternius. It includes Idle and Walk clips
(plus Run, Jump, Punch, Death, and Working), so the Phase 3.1 probe can validate both animation
playback and cloth/skinning without any account or payment card.

**Later Mixamo swap path:** a maintainer with an Adobe account can export the Mixamo "X Bot" or
"Y Bot" character with Idle, Walk, Run, Sit, and Wave clips to GLB, replace
`apps/web/public/assets/models/characters/humanoid.glb`, and update `assetManifest.ts` plus this
document. If the exported skeleton differs from the Quaternius skeleton, retarget once in Blender and
bake the clips before export. The runtime loader only depends on clip names (`Idle`, `Walk`, ...)
and a standard skeleton; no server or protocol change is involved.

## Verification

- The 1K Grass Ground and Kiara 7 files were downloaded from Poly Haven's official file host and
  their MD5 hashes match the Poly Haven API metadata.
- `humanoid.glb` and `bench.glb` were downloaded from Poly Pizza's static GLB host after checking
  each model page reports `Licence: CC0 1.0` and `Animated` as applicable.
- All GLB files are valid glTF 2.0 binary containers; all textures are 1024×1024 JPEGs; the HDRI is
  a Radiance HDR image. See `scripts/verify-assets.mjs` for the repeatable checks.
