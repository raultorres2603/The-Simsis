# TASK-003 — Character Selection Evidence

Date: 2026-12-05
Scope: required `characterModel` appearance field, legacy default, persistence, Avatar panel,
Remy/Kate GLB runtime, idle correction, rotation-only retargeting, tinting, NPC/remote/local
integration, fallback, LOD/count, and eight character/animation GLBs.
Status: implemented; approved by independent review (2026-12-05).

## Appearance contract and validation

- `CharacterModel = 'remy' | 'kate'`; `AvatarAppearance` has seven required fields: `characterModel`
  plus `skinTone`, `hairStyle`, `hairColor`, `topColor`, `bottomColor`, and `shoeColor`.
- `DEFAULT_APPEARANCE.characterModel` is `'remy'`. `normalizeAppearance` preserves `'remy'`/`'kate'`
  and falls back to Remy for missing, non-string, or unknown values; the six index fields keep their
  existing clamping.
- `avatarAppearanceSchema` adds `characterModel: z.enum(CHARACTER_MODELS).default('remy')` and stays a
  strict object. Missing legacy values parse as `'remy'`; `'other'`, `null`, `0`, and objects are
  rejected; unknown keys remain rejected.
- `PROTOCOL_VERSION` remains `1`. No `ClientMessage` or `ServerMessage` variant was added.
  `characterModel` travels inside the existing appearance object on `join`, `profile`, `welcome`,
  `player-joined`, and `player-profile`; `player-moved` is unchanged.
- The Zustand persist entry stays at `version: 1`. Existing v1 preferences without the field load
  through `normalizeAppearance` and gain `'remy'`; the next save writes it. No new store field or
  action was added for appearance.
- `apps/game-server/src/**` has no diff. `PlazaRoom` stores and broadcasts the parsed appearance.

## Avatar panel and preview

- A "Character" fieldset above the color controls has Remy and Kate `option-button` choices with
  `aria-pressed`, keyboard focus, and existing 44 px targets.
- The five hairstyle buttons were removed; the localized `avatar.hair.note` replaces them. The draft
  keeps its persisted `hairStyle`, but the GLB has one native hair mesh per preset and does not change
  geometry.
- Skin tone, hair color, top, bottom, and shoe swatches keep their palettes, labels, selection check,
  ordering, and save behavior.
- `AvatarStage` branches its SVG silhouette on the preset (Remy short hair, Kate long hair) and keeps
  the color preview. No second WebGL canvas was added.
- Save commits the draft to the scene, local storage, and the room profile; Reset restores the default
  Remy draft. The panel uses `avatar.character`, `avatar.character.remy`, `avatar.character.kate`, and
  `avatar.hair.note` in both `es` and `en`.
- `SELECTABLE_AVATAR_OPTION_COUNT` is `33` = 2 presets + 6 skin + 7 hair color + 7 top + 6 bottom +
  5 shoes. The retained hairstyle options are excluded.

## Runtime

- `CharacterModel` loads a character GLB plus separate idle, walk, and run GLBs from
  `CHARACTER_MODEL_ASSETS`. The character GLB's embedded character clip (source name `mixamo.com`,
  renamed `Idle`) is a seated pose and is not used; idle comes from `remy-idle.glb` /
  `kate-idle.glb`. A missing idle source throws, so the procedural fallback renders instead of a
  T-pose.
- Every preset is fitted to `1.75` world units with `computeModelFit`; Diego's `0.82` scale is applied
  outside the fit group. Full-LOD meshes cast/receive shadows; eyes/eyelashes do not cast. Skinned
  meshes set `frustumCulled = false`; non-skinned geometry recomputes its bounding sphere.
- `characterAnimation.ts` keeps only quaternion tracks, drops root translation/scale, remaps
  `_$AssimpFbx$_Rotation` helper targets to the base bone, ignores unresolved targets, keeps the exact
  target over a helper remap, and renames the clip to `Idle`/`Walk`/`Run`. Prepared clips are cached by
  the preset path key.
- `selectCharacterClip`: not moving → Idle; speed < `4.2` → Walk; speed ≥ `4.2` for `0.25` s → Run.
  Crossfade is `0.2` s. Current movement speed is `3.4`, so normal play uses Walk; Run is wired and
  unit-tested. Missing clips degrade Run → Walk → Idle.
- `characterTint.ts` classifies normalized mesh names and clones materials per mesh:
  body/`Ch21_Body` keeps the face map; hair, top, bottom, and shoes drop the albedo and use the
  palette color; eyes/eyelashes keep the original material; unknown meshes keep the original and log
  a dev warning. Skin roughness is `0.75`, hair `0.65`, clothing/shoes `0.85`; metalness is `0`.
  Owned clones are disposed on appearance change/unmount; shared originals and geometry are not
  disposed by an instance.
- NPC presets: Laura `kate`, Carlos `remy`, Marta `kate`, Sofía `kate`, Diego `remy`. Positions,
  rotations, bubbles, and Diego's scale are unchanged. Local and remote avatars use their
  `appearance.characterModel`; a profile update swaps the preset without a reconnect.
- The previous fixed full/low/hidden 18/30 LOD is superseded by the tier config: Low capsule-only,
  Medium/High `[20, 35]`, Ultra `[25, 45]`, with 2-unit hysteresis and a 0.25 s sample. The local
  player is always full. Non-local characters switch to a palette capsule at low detail and hide
  beyond the far distance; hidden characters do not render tags or bubbles.
- The tier cap is nearest-first: the local player occupies one slot, and only the nearest
  `cap - 1` NPC/remote candidates are drawn. Cap-excluded characters are not rendered, and their tags
  and bubbles are hidden. The scene independently renders at most nine remotes because the room
  admits ten players.
- Every character subtree uses `AssetBoundary` with the procedural `AvatarModel` as both the loading
  and error fallback; the reset key includes the character, idle, walk, and run paths.

## Shipped character assets

All paths are under `apps/web/public/assets/`. The 2026-12-05 verifier run produced these sizes and
hashes.

| File                              | Size        | SHA-256                                                            |
| --------------------------------- | ----------- | ------------------------------------------------------------------ |
| `models/characters/remy.glb`      | 2,442,948 B | `ff409c5b176337d1c642a72238daaeae9ca1402a48b4e7b8bbb558fd82738479` |
| `models/characters/kate.glb`      | 3,250,284 B | `58eb82a58aba1b550e9f1c49531512f31729a1f137c5efe232053d1be8959b60` |
| `models/animations/remy-idle.glb` | 70,000 B    | `9fd4ef15010a7a82426c95389764022d7edd0046f685060f857bff78e83ddf33` |
| `models/animations/kate-idle.glb` | 85,016 B    | `ddde807d0ebb2a3db7f6105ebee25507e4ee978d4718ea68af156621eef997e2` |
| `models/animations/remy-walk.glb` | 68,988 B    | `4a9311aeaf957431c28e0b3312340f6ab05a83afbcf3b8260d751dc4cd562ec0` |
| `models/animations/remy-run.glb`  | 61,748 B    | `e242a3618911298b4a8249e6158f7c4d4838da393c7f18e3674547a4ccec8fe3` |
| `models/animations/kate-walk.glb` | 69,608 B    | `ebd7e43554530733bd94d8779dee03781b499782a86b4b4ceee62fa4cc4b3616` |
| `models/animations/kate-run.glb`  | 61,680 B    | `26b58e772078811afa22ca3420a1d0deee1822dad31e009fc514afa0b66d7e01` |

The verifier reports 14 total files and 10.35 MiB, under the 5 MiB per-file and 15 MiB total
budgets. The eight character/animation GLBs require only `EXT_texture_webp` (and the character files use
`KHR_materials_specular`/`KHR_materials_volume`); no Draco or Meshopt is required. The char files keep
float positions instead of `KHR_mesh_quantization` because quantized positions broke bind-pose
fitting; this is the recorded asset-preparation deviation.

## Commands and results

| Command                                                                                                                                                                     | Result                                                                        |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `node scripts/verify-assets.mjs`                                                                                                                                            | All checks passed: 14 files, 10.35 MiB (re-run 2026-12-05)                    |
| `npx pnpm --filter @the-simsis/game-config exec vitest run src/characters.test.ts src/palette.test.ts`                                                                      | 2 files, 10 tests passed (re-run 2026-12-05)                                  |
| `npx pnpm --filter @the-simsis/game-config exec vitest run src/world.test.ts`                                                                                               | 1 file, 3 tests passed (re-run 2026-12-05)                                    |
| `npx pnpm --filter @the-simsis/validation exec vitest run src/index.test.ts`                                                                                                | 1 file, 9 tests passed (re-run 2026-12-05)                                    |
| `npx pnpm --filter @the-simsis/web exec vitest run src/game/scene/characterAnimation.test.ts src/game/scene/characterTint.test.ts src/game/settings/GraphicsConfig.test.ts` | 3 files, 26 tests passed (re-run 2026-12-05)                                  |
| `npx pnpm test`                                                                                                                                                             | Web 42, game-config 17, validation 9; all passed (re-run 2026-12-05)          |
| `npx pnpm check`                                                                                                                                                            | Exit 0 (implementation run; re-run during documentation finalization: exit 0) |
| `podman compose --profile test run --rm smoke`                                                                                                                              | Passed: web, API, game-server, and room join (re-run 2026-12-05)              |
| `curl` on the eight character/animation GLBs and `bench.glb`                                                                                                                | All HTTP 200 (re-run 2026-12-05)                                              |
| `git ls-files assets-src`                                                                                                                                                   | Empty (re-run 2026-12-05)                                                     |
| `git check-ignore -v assets-src/mixamo/character/Remy.fbx`                                                                                                                  | Matched `.gitignore:8:assets-src/` (re-run 2026-12-05)                        |

`npx pnpm check` includes format, docs, lint, typecheck, tests, and build. The implementation run
recorded exit 0; the documentation finalization re-runs the same gate.

## Screenshots

- [phase-3.3-kate-1440.png](phase-3.3-kate-1440.png) — 1440 × 900 capture of Kate selected in the
  live scene.
- [phase-3.3-avatar-panel-1440.png](phase-3.3-avatar-panel-1440.png) — 1440 × 900 Avatar panel capture
  with the Remy/Kate selector, five color groups, hairstyle note, and preview.

The screenshots prove the visible selection and panel layout. They do not prove a frame rate.

## Manual checks recorded during implementation

- Standing still played Idle; walking played Walk; stopping returned to Idle.
- Saving Kate swapped the live preset; saving color changes re-tinted the corresponding meshes.
- The five NPCs used the configured presets and stayed idle; Diego remained visibly smaller.
- A profile change in a second tab swapped the remote preset without a reconnect and without a new
  message type.
- Blocking a character/walk/run GLB produced the procedural avatar; restoring it and reloading
  recovered the GLB.
- Both locales resolved the selector, note, and graphics labels.

These are manual observations, not automated browser assertions.

## Known limitations

- Run is not reachable at the current `3.4` movement speed; it is wired and unit-tested, not a live
  sprint feature.
- Each preset has one native hair mesh; the panel removes the five hairstyle buttons and keeps only
  the localized note. `hairStyle` remains in the contract for compatibility.
- The raw Mixamo tree is ignored and untracked, but about 124 MB remains in prior Git history. Removing
  it requires an unauthorized destructive rewrite.
- A previously built client with a strict appearance schema may reject payloads containing
  `characterModel`; client and server are intended to ship together, and protocol v1 is unchanged.
- The available captures use SwiftShader where no GPU path is available; they are not target-GPU
  performance evidence.
- Independent review approved this record on 2026-12-05.
