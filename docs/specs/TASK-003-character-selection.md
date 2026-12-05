# TASK-003 — Character Selection and Rigged Avatar Runtime

## 1. Title and task ID

- **Title:** TASK-003 — Character Selection and Rigged Avatar Runtime
- **Task ID:** TASK-003 (character-selection extension of the visual-fidelity upgrade)
- **Spec path:** `docs/specs/TASK-003-character-selection.md`
- **Status:** READY for implementation
- **Inspected state:** 2026-12-05. Branch `animations-characters`, commit `626df0c`. Inspected the live
  procedural avatar, appearance contract and validation, Avatar panel and preview, room client and
  `PlazaRoom`, Phase 3.1 loaders and manifest, asset verifier, notices, and Mixamo source inventory.
  Also inspected the Orchestrator's asset probe: `assimp export` conversion, `gltf-transform optimize`
  sizes, mesh/material segmentation, clip names, and root-motion behavior.
- **Dependencies:** `docs/specs/TASK-003-visual-upgrade.md` (READY; Phase 3.1 approved), user approval
  of Remy and Kate as selectable player avatars (2026-12-05),
  `docs/reviews/TASK-003/mixamo-assets-review.md`, and the Orchestrator recording the user approval in
  the Orchestrator-owned `docs/tasks/TASK-003.md` before the Implementer starts. The Implementer must
  not edit the task record.
- **Readiness:** No blocking decisions. The material mapping, idle source, retargeting method,
  animation thresholds, LOD thresholds, NPC presets, and persistence behavior are decided below.
  Assumptions and residual risks are recorded in §13.

## 2. Context

TASK-001 ships a playable isometric plaza whose characters are procedural. `AvatarModel` in
`apps/web/src/game/scene/Avatar.tsx` builds a humanoid from capsules, spheres, and rounded boxes and
animates it with a sine-wave idle and walk gait. `AvatarAppearance` has six integer indexes
(`skinTone`, `hairStyle`, `hairColor`, `topColor`, `bottomColor`, `shoeColor`) validated by Zod,
persisted in local storage, and broadcast on `join`/`profile`. The room protocol is v1.

TASK-003 Phase 3.1 added the CC0 asset pipeline: `assetManifest.ts`, `useAssetGLTF`,
`usePBRMaterial`, `GLTFModel`, `AssetBoundary`, public assets, `THIRD_PARTY_NOTICES.md`, and
`scripts/verify-assets.mjs`. The live plaza does not use those assets; only the dev-only
`?assetProbe=1` scene does.

The user has now approved Remy (male) and Kate (female) as selectable player avatars and instructed
TASK-003 to proceed on branch `animations-characters`. The Mixamo sources are present under
`assets-src/mixamo/` (72 FBX files, 124 MB): two character FBXs, gender-specific locomotion clips,
in-place locomotion, and 42 common gestures. They are reviewed but not integrated. Raw sources must
not ship.

The parent TASK-003 spec says "no new appearance fields" and "no protocol changes". **This extension
supersedes only that first constraint for the approved `characterModel` field.** It does not add a
message type, does not bump `PROTOCOL_VERSION`, and does not change server authority. All other parent
invariants remain.

### 2.1 Verified source-asset facts

| Fact             | Remy                                                      | Kate                                                                      |
| ---------------- | --------------------------------------------------------- | ------------------------------------------------------------------------- |
| Source           | `assets-src/mixamo/character/Remy.fbx`                    | `assets-src/mixamo/character/Kate.fbx`                                    |
| Meshes           | Shoes, Tops, Bottoms, Hair, Body, Eyelashes, Eyes         | Ch21_Pants, Ch21_Shirt, Ch21_Body, Ch21_Shoes, Ch21_Eyelasshes, Ch21_Hair |
| Faces / vertices | 35,196 / 23,770                                           | 59,192 / 36,856                                                           |
| Bones            | 111                                                       | 93                                                                        |
| Materials        | Shoesmat, Topmat, Bottommat, Hairmat, Bodymat, Eyelashmat | Ch21_body, Ch21_hair (shared by pants, shirt, body, shoes)                |
| Skeleton         | Mixamo `mixamorig:*`                                      | Mixamo `mixamorig:*`                                                      |

The Orchestrator asset probe established:

- `assimp export` converts both FBX files. Raw conversions are large (Remy ≈22 MB, Kate ≈45 MB).
- The Orchestrator's reference optimization command is:

  ```sh
  gltf-transform optimize input.glb output.glb \
    --compress quantize \
    --texture-compress webp \
    --texture-size 1024 \
    --join false \
    --join-named false \
    --simplify false \
    --palette false
  ```

  It reduces them to ≈1.8 MB (Remy) and ≈2.2 MB (Kate) while preserving separate named meshes and
  materials. The optimized files use `KHR_mesh_quantization` and `EXT_texture_webp`. Both are handled
  by Three.js `GLTFLoader` without an external decoder.

- The character GLBs embed one idle clip named `mixamo.com`. Gait clips also export as `mixamo.com`.
- Mixamo gait clips contain absolute Hips translation and hundreds of centimetres of root motion.
  Even files named "walk in place" retain root motion in the exported data.
- Kate's skeleton lacks some assimp helper nodes such as `Spine1_$AssimpFbx$_Rotation` and
  `Spine2_$AssimpFbx$_Rotation`.
- The safe no-Blender approach is rotation-only retargeting: drop position and scale tracks, keep
  quaternion tracks, remap missing helper-node names to the base bone, and ignore unresolved tracks.

### 2.2 The problem

The live character system has no way to select Remy or Kate and no GLB runtime. The user-approved
preset decision needs a validated, wire-compatible appearance field; a GLB character runtime with
animation, tinting, fallback, and NPC/remote integration; a correct repository/licensing story for
the user-provided Mixamo sources; and documentation that no longer says character integration is
unimplemented.

## 3. Goal

Deliver selectable Remy and Kate player avatars with a validated `characterModel` appearance field,
a rigged GLB runtime that plays idle/walk/run from the existing motion state, per-mesh palette
tinting, NPC and remote-avatar integration, a procedural fallback, and bounded LOD/count behavior.
Keep protocol v1, server authority, the existing store contract, the HUD shell, i18n, zero cost, and
the Phase 3.1 loader architecture. Ship only optimized GLBs with attribution; exclude raw FBX from
Git and the container build context.

This is not the scene rebuild, the graphics settings/post-processing phase, the performance phase, a
new gameplay/emote system, or a new protocol.

## 4. Functional requirements

### 4.1 Appearance contract and persistence

- **FR-01 — Add a required preset field.** `AvatarAppearance` in
  `packages/game-types/src/index.ts` gains `characterModel: CharacterModel`, where
  `CharacterModel = 'remy' | 'kate'`. The field is required in the TypeScript contract because every
  parsed client and server payload contains it after validation.
- **FR-02 — Default.** `DEFAULT_APPEARANCE` uses `characterModel: 'remy'`. A missing or invalid value
  normalizes to `'remy'`. Remy is the default because the current default look is the neutral
  short-hair preset; this is a product default, not a persisted server value.
- **FR-03 — Normalization.** `normalizeAppearance` in `packages/game-config/src/palette.ts` preserves
  `'remy'` and `'kate'` and falls back to `DEFAULT_APPEARANCE.characterModel` for `undefined`,
  non-strings, and unknown strings. All six existing index fields keep their current clamping.
- **FR-04 — Persistence.** The Zustand persist entry `the-simsis-preferences` keeps `version: 1`.
  Existing v1 preferences without `characterModel` load through the existing `merge` call to
  `normalizeAppearance`, which supplies `'remy'`; the next save writes the field. Existing index
  values are untouched. No new store field, action, or storage key is added.
- **FR-05 — Save semantics.** The Avatar panel keeps the current draft/save behavior: model and color
  changes update the panel preview immediately and commit to the scene and room profile only on Save.
- **FR-06 — Protocol.** `PROTOCOL_VERSION` stays `1`. No `ClientMessage` or `ServerMessage` variant is
  added. `characterModel` travels inside the existing `appearance` object on `join`, `profile`,
  `welcome`, `player-joined`, and `player-profile`.

### 4.2 Validation and server broadcast

- **FR-07 — Shared schema.** `avatarAppearanceSchema` in `packages/validation/src/index.ts` adds
  `characterModel: z.enum(CHARACTER_MODELS).default('remy')` and remains a strict object.
- **FR-08 — Legacy payloads.** A `join` or `profile` payload whose appearance omits
  `characterModel` is accepted and normalized to `'remy'`; the server stores and broadcasts the
  normalized value. Unknown values and wrong types are rejected before any room state changes.
- **FR-09 — Server authority.** `apps/game-server/src/**` is not edited. `PlazaRoom` already stores
  `parsed.appearance` and broadcasts it on `player-joined` and `player-profile`; the shared schema
  therefore enforces the new field without a server code change. The server never uses a
  client-supplied string as a file path.
- **FR-10 — Broadcast payloads.** `welcome.players[]`, `player-joined.player`, and
  `player-profile.appearance` include `characterModel` for every player. `player-moved` is unchanged
  and carries no appearance.
- **FR-11 — Payload size.** The added field is at most a short static string (`"remy"` or `"kate"`),
  far below the 8 KiB wire cap. Movement cadence, chat cadence, rate limits, and room admission are
  unchanged.

### 4.3 Avatar panel and preview

- **FR-12 — Model selector.** `apps/web/src/ui/panels/AvatarPanel.tsx` adds a "Character" fieldset
  above the color controls with two `option-button` choices, Remy and Kate, using
  `aria-pressed={draft.characterModel === model}`. Selecting one updates only the draft.
- **FR-13 — Color controls preserved.** Skin tone, hair color, top, bottom, and shoe swatches keep
  their current palettes, labels, ordering, selection ring, and save behavior. No color palette
  value changes.
- **FR-14 — Hairstyle limitation.** `hairStyle` remains in the contract, validation, persistence, and
  broadcast because removing it would break persisted preferences and the strict schema. The GLB
  presets have one native hair mesh each, so the panel removes the five hairstyle buttons and shows
  the localized note `avatar.hair.note` in their place. The draft keeps its persisted `hairStyle`
  value; no geometry changes when it differs.
- **FR-15 — Preview.** `AvatarStage` reflects the selected preset in its silhouette (Remy short hair,
  Kate long hair) while continuing to reflect skin, hair, top, bottom, and shoe colors. The preview
  remains an inline SVG; no second WebGL canvas is added.
- **FR-16 — Accessibility.** The selector uses native buttons, a visible group label, `aria-pressed`,
  keyboard focus, and at least 44 × 44 CSS pixel targets. It uses existing `.option-group`,
  `.hair-options`, and `.option-button` classes; no new CSS is required. The hairstyle note uses the
  existing `.panel-notice` role-note style and the existing `.option-group--wide` grid span.
- **FR-17 — i18n.** New copy uses `MessageKey`-checked keys in `packages/game-config/src/i18n.ts`,
  complete in Spanish and English. No hardcoded user-facing prose is added to TSX.

### 4.4 Character runtime

- **FR-18 — Character component.** Add `apps/web/src/game/scene/CharacterModel.tsx` with:

  ```ts
  export type CharacterLod = 'full' | 'low' | 'hidden';

  export interface CharacterModelProps {
    appearance: AvatarAppearance;
    motion?: MutableRefObject<MotionState>;
    scale?: number;
    lod?: CharacterLod;
  }
  ```

  The component loads the character GLB and its walk/run animation GLBs, prepares clips, applies
  palette tinting, and drives one `AnimationMixer`. It keeps the existing `AvatarModel` as the
  Suspense/loading and error fallback so the scene never shows an empty character.

- **FR-19 — Exact ship paths.** Use only these static paths:

  | Character | Character GLB                        | Walk GLB                                  | Run GLB                                  |
  | --------- | ------------------------------------ | ----------------------------------------- | ---------------------------------------- |
  | Remy      | `/assets/models/characters/remy.glb` | `/assets/models/animations/remy-walk.glb` | `/assets/models/animations/remy-run.glb` |
  | Kate      | `/assets/models/characters/kate.glb` | `/assets/models/animations/kate-walk.glb` | `/assets/models/animations/kate-run.glb` |

  `CHARACTER_MODEL_ASSETS` in `assetManifest.ts` maps the `CharacterModel` union to these paths.
  Runtime code never interpolates `characterModel` into a URL.

- **FR-20 — Scale and grounding.** Fit every character to `1.75` world units with
  `computeModelFit` from `useAssetGLTF.ts`. Apply the existing NPC `scale` (Diego `0.82`) to an outer
  group so grounding is preserved. Enable cast/receive shadows on full LOD; skinned meshes set
  `frustumCulled = false`, and non-skinned geometry recomputes its bounding sphere, to avoid
  animation culling.

- **FR-21 — Clip loading and names.** The character GLB supplies the idle clip. The separate walk
  and run GLBs supply gait clips. The asset preparation step names the clips `Idle`, `Walk`, and
  `Run`; the loader also normalizes a sole `mixamo.com` clip to the manifest role so a missed rename
  cannot break playback. A loaded animation source with no usable clip degrades to the next available
  clip (Run → Walk → Idle); a file that fails to load uses the procedural fallback in FR-31. If the
  character GLB has no usable Idle clip, throw a load error so the procedural fallback renders instead
  of a static T-pose.

- **FR-22 — Rotation-only retargeting.** Add a pure/utility module (for example
  `apps/web/src/game/scene/characterAnimation.ts`) that builds per-model clips once and caches them:
  1. Keep only `.quaternion` tracks.
  2. Resolve the target bone by exact name; if absent, strip the `_$AssimpFbx$_Rotation` suffix and
     resolve the base bone.
  3. Drop unresolved tracks and duplicate targets deterministically (exact target wins over a
     helper-node remap).
  4. Rename the resulting clip to `Idle`, `Walk`, or `Run`.

  This keeps the character's rest bone positions, removes all root translation/scale, and works for
  Kate's missing helper nodes without Blender.

- **FR-23 — State machine.** The mixer selects clips from the existing `MotionState` only:

  | Condition                                                         | Clip |
  | ----------------------------------------------------------------- | ---- |
  | `moving === false`                                                | Idle |
  | `moving === true` and speed < `RUN_ANIMATION_SPEED`               | Walk |
  | speed ≥ `RUN_ANIMATION_SPEED` continuously for `RUN_HOLD_SECONDS` | Run  |

  `RUN_ANIMATION_SPEED = 4.2` world units/s and `RUN_HOLD_SECONDS = 0.25`. Current
  `PLAYER_SPEED` is `3.4`, so current local and remote movement plays Walk; Run is wired for a future
  sprint or faster movement without a protocol change. Crossfade with `crossFadeFrom` over `0.2`
  seconds. `MotionState` gains an optional `speed?: number`; local and remote code set it to
  `PLAYER_SPEED` while moving and `0` while idle.

- **FR-24 — No per-frame React state.** Clip choice, mixer updates, LOD visibility, and material
  tinting run through refs/`useFrame` or layout effects. The only new state is the throttled LOD
  level, updated at most every 0.25 s when a threshold is crossed.

- **FR-25 — Material tinting.** Add a deterministic per-mesh classifier and tint helper (for example
  `apps/web/src/game/scene/characterTint.ts`). Clone materials per mesh first so Kate's shared
  `Ch21_body` material can tint top, bottom, shoes, body, and pants independently. Mapping:

  | Normalized mesh name              | Part    | Action                                                   | Palette                      |
  | --------------------------------- | ------- | -------------------------------------------------------- | ---------------------------- |
  | `body`                            | Skin    | Clone; keep base-color map for face detail; set color    | `SKIN_TONES[skinTone]`       |
  | `hair`                            | Hair    | Clone; remove base-color map; keep normal map; set color | `HAIR_COLORS[hairColor]`     |
  | `tops`, `shirt`                   | Top     | Clone; remove base-color map; keep normal map; set color | `TOP_COLORS[topColor]`       |
  | `bottoms`, `pants`                | Bottom  | Clone; remove base-color map; keep normal map; set color | `BOTTOM_COLORS[bottomColor]` |
  | `shoes`                           | Shoes   | Clone; remove base-color map; keep normal map; set color | `SHOE_COLORS[shoeColor]`     |
  | `eyes`, `eyelashes`, `eyelasshes` | Eyes    | Preserve original material; no tint                      | None                         |
  | anything else                     | Unknown | Preserve original material; dev warning                  | None                         |

  Set `metalness = 0`; use approximately `0.75` roughness for skin, `0.65` for hair, and `0.85` for
  clothing/shoes. Set `needsUpdate = true` when a base-color map is removed. Do not dispose shared
  geometry or textures. Dispose only the material clones this component owns when the scene or
  appearance changes/unmounts. Eyes and eyelashes do not cast shadows; body, hair, and clothing do.

- **FR-26 — Live appearance updates.** A saved appearance change re-tints the existing GLB scene
  without reloading the model. Changing `characterModel` loads the other preset, with the procedural
  avatar shown while the new GLB resolves.

- **FR-27 — NPCs.** `Characters.tsx` replaces `AvatarModel` for the five NPCs with `CharacterModel`
  and adds a fixed `characterModel`: Laura `kate`, Carlos `remy`, Marta `kate`, Sofía `kate`, Diego
  `remy`. NPCs have no motion, so they stay on Idle. Their positions, rotations, bubbles, and Diego's
  `0.82` scale remain unchanged. Every other `AvatarAppearance` literal, including `FRIEND_FIXTURES`
  in `apps/web/src/ui/data.ts`, receives the matching `characterModel` (same name-based mapping as the
  NPCs); the required field makes a missing literal a compile error.

- **FR-28 — Remote avatars.** `RemoteAvatar` uses `player.appearance.characterModel`, including
  profile updates that change the preset. It keeps the existing interpolation and `moving` flag.
  Speed is `PLAYER_SPEED` while moving and `0` otherwise; no velocity field is added to the protocol.

- **FR-29 — LOD.** Apply distance LOD to NPCs and remote avatars only; the local player is always
  full. Distances are horizontal from the local player:

  | LOD    | Distance | Render                                                                    | Animation / shadow                    |
  | ------ | -------- | ------------------------------------------------------------------------- | ------------------------------------- |
  | Full   | ≤ 18     | Full GLB                                                                  | Mixer updates; casts shadow           |
  | Low    | 18–30    | Palette-colored capsule silhouette (~1.75 units, a few hundred triangles) | No mixer update; simple shadow        |
  | Hidden | > 30     | Nothing                                                                   | No update; name tag and bubble hidden |

  Use a 2-unit hysteresis (full → low above 18, low → full at ≤ 16, low → hidden above 30, hidden →
  low at ≤ 28) and check no more than every 0.25 s. The full GLB stays mounted but invisible at low
  and hidden so returning does not reload. The low silhouette uses the existing palette colors and
  no new asset.

- **FR-30 — Count cap.** The room admits at most 10 players and the scene has 5 NPCs, so the hard
  character bound is 15 (local player + up to 9 remote + 5 NPCs). `RemoteAvatars` renders at most
  `ROOM_LIMITS.maxPlayers - 1` remote players in roster order; no additional character root is
  created beyond that bound. Phase 3.5 owns any future graphics-tier cap.

- **FR-31 — Fallback.** Each character subtree uses `AssetBoundary` with
  `loadingFallback` and `errorFallback` set to the existing procedural `AvatarModel` for the same
  appearance, motion, and scale. A blocked/missing character GLB, walk GLB, or run GLB yields the
  procedural avatar, not a blank spot or an uncaught error. The boundary `resetKey` includes the
  three paths so changing preset or restoring an asset clears a previous failure. The fallback is
  wrapped so a hidden LOD stays hidden.

### 4.5 Asset preparation, manifest, and repository hygiene

- **FR-32 — One-time preparation.** Character and animation GLBs are prepared outside the app build
  and committed. The runtime/build must not depend on assimp or glTF Transform. Record the exact
  commands, tool versions, source FBX names, download date, and output SHA-256 hashes in
  `docs/technical/assets-licensing.md` and the task evidence. Reference conversion:

  ```sh
  assimp export assets-src/mixamo/character/Remy.fbx build/remy.gltf -fgltf2
  assimp export assets-src/mixamo/animations/male-locomotion/walking.fbx build/remy-walk.gltf -fgltf2
  assimp export assets-src/mixamo/animations/male-locomotion/running.fbx build/remy-run.gltf -fgltf2
  # Repeat for Kate with character/Kate.fbx and female-locomotion/{walking,running}.fbx.
  ```

  Then optimize the character GLBs with:

  ```sh
  gltf-transform optimize <input> <output.glb> \
    --compress quantize \
    --texture-compress webp \
    --texture-size 1024 \
    --join false \
    --join-named false \
    --simplify false \
    --palette false
  ```

  The output must be glTF 2.0. If the local assimp build emits a glTF 1.0 container from its default
  GLB export, use its glTF 2.0 export plus a glTF Transform `copy`/`optimize` step; do not commit a
  glTF 1.0 file. For animation-only GLBs, disable geometry compression and texture compression (for
  example `gltf-transform copy`, or `optimize --compress false --texture-compress false`) to preserve
  keyframe precision; the character GLBs keep the quantization/WebP recipe above. Rename the one
  character animation to `Idle` and the gait animations to `Walk`/`Run` with a one-off glTF JSON or
  Document-API edit; this is preparation tooling, not a runtime dependency.

- **FR-33 — Source mapping.** Use the gender-specific locomotion sources: Remy walk
  `assets-src/mixamo/animations/male-locomotion/walking.fbx`, Remy run
  `.../male-locomotion/running.fbx`, Kate walk `.../female-locomotion/walking.fbx`, Kate run
  `.../female-locomotion/running.fbx`. The idle clip comes from each character GLB, not from a
  separate idle GLB. Do not use the "in place" clips as a root-motion guarantee; the preparation
  step removes position/scale tracks regardless.

- **FR-34 — Clip names and role.** The preparation step names the sole character clip `Idle` and the
  gait clips `Walk` and `Run`; if the source name remains `mixamo.com`, the loader normalizes by
  manifest role. `ModelAsset` gains an optional `clipRole?: 'Idle' | 'Walk' | 'Run'` and the
  manifest entries populate it.

- **FR-35 — Manifest entries.** Add `remy`, `kate`, `remyWalk`, `remyRun`, `kateWalk`, and
  `kateRun` to `ASSET_ENTRIES`/`ALL_ASSET_ENTRIES`; add `ASSET_MANIFEST.characters.remy`,
  `ASSET_MANIFEST.characters.kate`, and `ASSET_MANIFEST.animations`; add convenience paths to
  `ASSET_PATHS`. Keep the Quaternius humanoid as the Phase 3.1 probe asset. Character entries use
  `requiredClips: ['Idle']`; walk/run entries use `['Walk']`/`['Run']`. Expected character sizes are
  ≈1.8 MB and ≈2.2 MB; gait clips are animation-only and should be smaller. Record the actual sizes;
  the existing 5 MiB per-file and 15 MiB total verifier budgets are authoritative.

- **FR-36 — Extension allowlist.** Update `scripts/verify-assets.mjs` so `extensionsRequired` may
  contain only `KHR_mesh_quantization` and `EXT_texture_webp`; any other required extension fails.
  This preserves the no-external-decoder rule (no Draco or Meshopt). The verifier keeps its signature,
  clip, notice, size, and public-asset-ignore checks.

- **FR-37 — Raw source exclusion.** Add `assets-src` to `.gitignore` and `.containerignore`. Remove
  the 72 tracked FBX files from the Git index with `git rm -r --cached assets-src` while keeping the
  working tree. Only optimized GLBs under `apps/web/public/assets/` may ship. Update
  `scripts/verify-assets.mjs` to fail when either `.gitignore` or `.containerignore` lacks an
  `assets-src` entry, and record `git ls-files assets-src` (must be empty) plus
  `git check-ignore -v assets-src/mixamo/character/Remy.fbx` in the evidence. Do not add the raw
  sources to the container build context or to `apps/web/public/`.

- **FR-38 — Attribution.** Update `THIRD_PARTY_NOTICES.md` with Remy, Kate, Remy Walk, Remy Run,
  Kate Walk, and Kate Run rows: source `https://www.mixamo.com/`, Mixamo license, author
  `Mixamo (Adobe)`, exact filenames, and modifications (FBX→glTF conversion, quantization, WebP 1024,
  preserved named meshes/materials, rotation-only clip preparation, root translation/scale removed).
  The existing Quaternius and Poly Haven notices remain.

## 5. Non-functional requirements

- **Zero cost and no new dependencies.** No paid asset, service, trial, CDN, or payment card.
  `package.json` and `pnpm-lock.yaml` are unchanged. Assimp and glTF Transform are one-time offline
  preparation tools, not runtime or build dependencies. No Draco/Meshopt decoder is fetched.
- **Performance.** Full GLB characters target 1.75 units and are distance-LODed at 18/30 units; full
  LOD casts shadows, low LOD does not animate. The hard character bound is 15. Do not add post
  processing, environment maps, or graphics tiers in this extension. Keep the existing 60 fps target
  and measure rather than claim a device-specific frame rate.
- **No per-frame React state.** Positions stay in `localPlayerRuntime`/`remoteRuntime`; animation
  phase, mixer, LOD visibility, and tinting stay in refs/`useFrame` or layout effects. The LOD level is
  the only new throttled state write, and only when a threshold is crossed.
- **Network.** No new message type, field outside `appearance`, or cadence change. Movement stays at
  about 10 Hz; chat sends on submit; the 8 KiB cap, 750 ms chat cooldown, and 25 move messages/s limit
  are unchanged.
- **Reliability.** A missing/corrupt GLB or animation GLB falls back to the procedural avatar. A
  missing clip falls back Run → Walk → Idle. No character gap and no uncaught render error.
- **Determinism.** Mesh classification is by normalized name; material clone order follows the GLB
  traversal; clip cache key is the preset path; LOD thresholds have hysteresis; NPC presets and
  manifest entries are fixed. No random model selection.
- **Cross-platform.** Paths are lowercase relative URLs under `/assets/`; no case-sensitive
  filesystem assumptions beyond the committed filenames. Line endings and spaces in the source paths
  are handled by the one-time preparation step; optimized filenames are kebab-case.
- **Accuracy.** Code, config, manifest, and validation are the source of truth. Docs state the current
  character runtime and keep Phase 3.2/3.4/3.5 distinctions.
- **Accessibility.** WCAG 2.2 AA for the selector: visible label, `aria-pressed`, keyboard focus,
  44 px targets, no color-only state, and no motion requirement in the HUD. The 3D canvas remains
  presentational.
- **i18n.** English artifacts; Spanish default. New copy uses `MessageKey` keys in both `es` and
  `en`. Proper nouns `Remy` and `Kate` are allowed names, stored under keys.
- **Security.** All appearance input is validated server-side; `characterModel` is a closed enum and
  never used to construct a file path or URL. Assets are same-origin static files. No secrets,
  user uploads, arbitrary URLs, or new database access.
- **Maintainability.** Contracts stay in `game-types`; validation in `validation`; palettes/models in
  `game-config`; runtime in `apps/web/src/game`; assets in the existing manifest. No duplicate
  protocol or dictionary.
- **Reviewability.** A reviewer can verify the contract diff, validation tests, manifest/notice
  entries, asset hashes, verifier output, browser checks at both locales, fallback by blocking a
  file, and the unchanged server diff.

## 6. Out of scope

- Phase 3.2 scene rebuild (PBR ground/buildings/props, HDRI, flower beds).
- Phase 3.4 graphics settings/post-processing and the Settings panel graphics block.
- Phase 3.5 performance profiling, decimation, graphics-tier LOD tuning, and FPS counter.
- New gameplay: sprint input, jump, sit/wave/emote triggers, interactions, pathfinding, NPC schedules.
- New hair styles, outfits, faces, body types, accessories, or additional character presets beyond
  Remy and Kate.
- New WebSocket message types or a protocol version bump.
- Persisting appearance in Supabase, accounts, server-owned characters, or RLS changes.
- Server code changes in `apps/game-server/src/**` or `apps/api/src/**`.
- Paid assets/services, asset marketplaces, CDNs, Git LFS, or new runtime dependencies.
- Shipping raw FBX, source textures, or `assets-src/**` in Git, the image, or the web bundle.
- Rewriting the canonical architecture handbook, art direction, reference image, or historical
  TASK-003 spec.
- Guaranteeing compatibility with an already-built old client bundle that uses a strict appearance
  schema; see §13.

## 7. Affected modules and files

### New files

| Path                                                     | Purpose                                                        |
| -------------------------------------------------------- | -------------------------------------------------------------- |
| `apps/web/src/game/scene/CharacterModel.tsx`             | GLB character, clip preparation, mixer, tinting, LOD, fallback |
| `apps/web/src/game/scene/characterAnimation.ts`          | Pure clip selection, rotation-only retarget/remap, clip cache  |
| `apps/web/src/game/scene/characterTint.ts`               | Deterministic mesh classifier and per-mesh material tinting    |
| `apps/web/src/game/scene/characterAnimation.test.ts`     | Idle/walk/run thresholds, hold, fallback, remap behavior       |
| `apps/web/src/game/scene/characterTint.test.ts`          | Remy/Kate mesh-name mapping and unknown-mesh treatment         |
| `packages/game-config/src/characters.ts`                 | `CHARACTER_MODELS`, default, labels, guard                     |
| `packages/game-config/src/characters.test.ts`            | Guard and label-key coverage                                   |
| `packages/game-config/src/palette.test.ts`               | Legacy/missing/invalid `characterModel` normalization          |
| `apps/web/public/assets/models/characters/remy.glb`      | Optimized Remy character + Idle clip                           |
| `apps/web/public/assets/models/characters/kate.glb`      | Optimized Kate character + Idle clip                           |
| `apps/web/public/assets/models/animations/remy-walk.glb` | Remy walk clip                                                 |
| `apps/web/public/assets/models/animations/remy-run.glb`  | Remy run clip                                                  |
| `apps/web/public/assets/models/animations/kate-walk.glb` | Kate walk clip                                                 |
| `apps/web/public/assets/models/animations/kate-run.glb`  | Kate run clip                                                  |
| `docs/specs/TASK-003-character-selection.md`             | This specification                                             |

### Modified files

| Path                                              | Change                                                                  |
| ------------------------------------------------- | ----------------------------------------------------------------------- |
| `packages/game-types/src/index.ts`                | Add `CharacterModel` and required `AvatarAppearance.characterModel`     |
| `packages/game-config/src/index.ts`               | Export `./characters`                                                   |
| `packages/game-config/src/palette.ts`             | Default, `normalizeAppearance`, selectable option count                 |
| `packages/game-config/src/i18n.ts`                | New `avatar.character.*` and `avatar.hair.note` keys                    |
| `packages/validation/src/index.ts`                | Enum + default for `characterModel`; strict schema preserved            |
| `packages/validation/src/index.test.ts`           | Legacy, valid, invalid, and server-message cases                        |
| `apps/web/src/ui/panels/AvatarPanel.tsx`          | Model selector, remove hairstyle buttons, note, preserve colors         |
| `apps/web/src/ui/illustrations/AvatarStage.tsx`   | Preset-specific silhouette; keep color preview                          |
| `apps/web/src/game/scene/Characters.tsx`          | `CharacterModel` for player/NPC/remote, NPC presets, LOD hook, cap      |
| `apps/web/src/game/scene/Avatar.tsx`              | Add optional `MotionState.speed`; keep procedural fallback              |
| `apps/web/src/game/loaders/assetManifest.ts`      | Character/animation entries, roles, model-path map, paths               |
| `apps/web/src/game/loaders/assetManifest.test.ts` | New entries, paths, roles, file count                                   |
| `apps/web/src/ui/data.ts`                         | Add `characterModel` to friend fixtures; use the selectable count (33)  |
| `apps/web/src/ui/data.test.ts`                    | Assert the selectable count and locale coverage                         |
| `scripts/verify-assets.mjs`                       | Allow safe required extensions; check raw-source ignore                 |
| `.gitignore`                                      | Ignore `assets-src/`                                                    |
| `.containerignore`                                | Exclude `assets-src` from the image build context                       |
| `THIRD_PARTY_NOTICES.md`                          | Mixamo characters/animations, files, license, modifications             |
| `docs/game/characters.md`                         | Current presets, fields, hair limitation, NPC/remote, pipeline          |
| `docs/game/systems.md`                            | Appearance validation, animation state machine, no protocol change      |
| `docs/game/hud.md`                                | Avatar panel selector and hair note                                     |
| `docs/game/art-bible.md`                          | Current character readability and TASK-003 phase status                 |
| `docs/game/controls.md`                           | Avatar option description                                               |
| `docs/game/README.md`                             | In-this-build avatar/visuals and phase status                           |
| `docs/game/roadmap.md`                            | Factual Phase 3.3/Mixamo status; 3.2/3.4/3.5 remain                     |
| `docs/technical/networking.md`                    | Appearance field and legacy-default behavior                            |
| `docs/technical/rendering-performance.md`         | GLB character runtime, tint, LOD/count, budgets                         |
| `docs/technical/assets-licensing.md`              | Mixamo intake, conversion/optimization, extensions, sizes, raw handling |
| `docs/technical/architecture.md`                  | Current visual-pipeline boundary; rigged characters live                |
| `docs/technical/testing.md`                       | New unit tests and manual character checks                              |

### Explicitly untouched

| Path / area                                     | Reason                                                           |
| ----------------------------------------------- | ---------------------------------------------------------------- |
| `apps/game-server/src/**`                       | Shared validation/types change behavior; no server source change |
| `apps/api/src/**`                               | No HTTP API change                                               |
| `apps/web/src/net/**`                           | Protocol and client message flow unchanged                       |
| `apps/web/src/state/useGameStore.ts`            | Existing persist/merge/normalize path handles the field          |
| `apps/web/src/state/useRoomStore.ts`            | Roster shape already carries `appearance`                        |
| `apps/web/src/game/scene/PlazaScene.tsx`        | Characters are already mounted                                   |
| `apps/web/src/game/GameCanvas.tsx`              | No renderer/camera change                                        |
| `apps/web/src/game/loaders/useAssetGLTF.ts`     | Existing clone/fit/disposal helpers are reused                   |
| `apps/web/src/game/loaders/usePBRMaterial.ts`   | No PBR material change                                           |
| `apps/web/src/game/dev/AssetProbe.tsx`          | Phase 3.1 probe remains as-is                                    |
| `apps/web/src/ui/components/AvatarPortrait.tsx` | HUD portrait is illustrative; no requirement change              |
| `packages/game-config/src/world.ts`             | Bounds/colliders unchanged                                       |
| `packages/game-config/src/gameplay.ts`          | Speed/limits unchanged                                           |
| `packages/game-config/src/gameplay.test.ts`     | No gameplay change                                               |
| `supabase/**`                                   | No database/RLS change                                           |
| `package.json`, `pnpm-lock.yaml`                | No new dependency                                                |
| `compose.yaml`, `Containerfile`                 | Only `.containerignore` changes                                  |
| `docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md`        | Canonical; no rewrite                                            |
| `docs/art-direction.md`, `docs/reference/**`    | Canonical; no rewrite                                            |
| `docs/specs/TASK-003-visual-upgrade.md`         | Historical parent spec; do not rewrite                           |
| `docs/tasks/TASK-003.md`                        | Orchestrator-owned; Implementer must not edit                    |

## 8. Data and API contracts

### 8.1 `AvatarAppearance`

```ts
export type CharacterModel = 'remy' | 'kate';

export interface AvatarAppearance {
  characterModel: CharacterModel;
  skinTone: number;
  hairStyle: number;
  hairColor: number;
  topColor: number;
  bottomColor: number;
  shoeColor: number;
}
```

The six existing fields and their semantics are unchanged. `hairStyle` remains a 0–4 index and is
still validated even though the current presets have one native hair mesh. Code in
`packages/game-types/src/index.ts` wins over this block.

### 8.2 Validation behavior

```ts
export const characterModelSchema = z.enum(CHARACTER_MODELS);

export const avatarAppearanceSchema = z.strictObject({
  characterModel: characterModelSchema.default('remy'),
  skinTone: optionIndex(AVATAR_OPTION_COUNTS.skinTone),
  hairStyle: optionIndex(AVATAR_OPTION_COUNTS.hairStyle),
  hairColor: optionIndex(AVATAR_OPTION_COUNTS.hairColor),
  topColor: optionIndex(AVATAR_OPTION_COUNTS.topColor),
  bottomColor: optionIndex(AVATAR_OPTION_COUNTS.bottomColor),
  shoeColor: optionIndex(AVATAR_OPTION_COUNTS.shoeColor),
});
```

- Input with no `characterModel`: accepted, output `'remy'`.
- Input `'remy'`/`'kate'`: accepted unchanged.
- Input any other string, number, null, or object: rejected.
- Unknown appearance keys remain rejected by `strictObject`.
- Server output is parsed by the same schema; the field is always present after parsing.

### 8.3 Protocol

| Item               | Contract                                                                                                                                |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------- |
| `PROTOCOL_VERSION` | `1` — unchanged                                                                                                                         |
| Message variants   | Unchanged; no `characterModel` message                                                                                                  |
| Carriers           | `join.appearance`, `profile.appearance`, `welcome.players[].appearance`, `player-joined.player.appearance`, `player-profile.appearance` |
| `player-moved`     | Unchanged; no appearance                                                                                                                |
| Validation         | Shared `avatarAppearanceSchema` on client and server                                                                                    |
| Server storage     | Existing socket attachment `player` object; no new storage                                                                              |
| Wire size          | A short static string; the appearance payload remains far below the 8 KiB cap                                                           |
| Cadence            | Movement ≈10 Hz, chat on submit; unchanged                                                                                              |

### 8.4 Asset manifest

`apps/web/src/game/loaders/assetManifest.ts` adds:

| Entry      | Path                                      | `clipRole` | `requiredClips` |
| ---------- | ----------------------------------------- | ---------- | --------------- |
| `remy`     | `/assets/models/characters/remy.glb`      | `Idle`     | `['Idle']`      |
| `kate`     | `/assets/models/characters/kate.glb`      | `Idle`     | `['Idle']`      |
| `remyWalk` | `/assets/models/animations/remy-walk.glb` | `Walk`     | `['Walk']`      |
| `remyRun`  | `/assets/models/animations/remy-run.glb`  | `Run`      | `['Run']`       |
| `kateWalk` | `/assets/models/animations/kate-walk.glb` | `Walk`     | `['Walk']`      |
| `kateRun`  | `/assets/models/animations/kate-run.glb`  | `Run`      | `['Run']`       |

`CHARACTER_MODEL_ASSETS` maps `remy` and `kate` to their character/walk/run paths. The Quaternius
`humanoid` entry remains for `?assetProbe=1`. `ASSET_MANIFEST.characters` gains `remy` and `kate`;
`ASSET_MANIFEST.animations` contains the four gait entries.

### 8.5 Character component and motion

```ts
export type CharacterLod = 'full' | 'low' | 'hidden';

export interface MotionState {
  moving: boolean;
  speed?: number;
}

export interface CharacterModelProps {
  appearance: AvatarAppearance;
  motion?: MutableRefObject<MotionState>;
  scale?: number;
  lod?: CharacterLod;
}
```

`motion` absent means idle (NPCs). `lod` defaults to `full` (local player). The component renders
`Idle`/`Walk`/`Run` only; sit/wave clips are not loaded or triggered in this extension.

### 8.6 Animation state machine

| Input                                         | Output            |
| --------------------------------------------- | ----------------- |
| `moving === false`                            | `Idle`            |
| `moving === true`, speed < 4.2                | `Walk`            |
| `moving === true`, speed ≥ 4.2, hold < 0.25 s | `Walk`            |
| `moving === true`, speed ≥ 4.2, hold ≥ 0.25 s | `Run`             |
| Requested clip unavailable                    | Run → Walk → Idle |

`PLAYER_SPEED` is 3.4, so normal local/remote movement plays Walk. Run is a wired future state; no
sprint input is added. Crossfade duration is 0.2 s. The mixer is updated with the clamped frame
delta at full LOD and is not updated at low/hidden LOD.

### 8.7 Material mapping

| Character | Mesh                | Part   | Base map | Color                        |
| --------- | ------------------- | ------ | -------- | ---------------------------- |
| Remy      | `Body`              | Skin   | Keep     | `SKIN_TONES[skinTone]`       |
| Remy      | `Hair`              | Hair   | Remove   | `HAIR_COLORS[hairColor]`     |
| Remy      | `Tops`              | Top    | Remove   | `TOP_COLORS[topColor]`       |
| Remy      | `Bottoms`           | Bottom | Remove   | `BOTTOM_COLORS[bottomColor]` |
| Remy      | `Shoes`             | Shoes  | Remove   | `SHOE_COLORS[shoeColor]`     |
| Remy      | `Eyelashes`, `Eyes` | Eyes   | Preserve | None                         |
| Kate      | `Ch21_Body`         | Skin   | Keep     | `SKIN_TONES[skinTone]`       |
| Kate      | `Ch21_Hair`         | Hair   | Remove   | `HAIR_COLORS[hairColor]`     |
| Kate      | `Ch21_Shirt`        | Top    | Remove   | `TOP_COLORS[topColor]`       |
| Kate      | `Ch21_Pants`        | Bottom | Remove   | `BOTTOM_COLORS[bottomColor]` |
| Kate      | `Ch21_Shoes`        | Shoes  | Remove   | `SHOE_COLORS[shoeColor]`     |
| Kate      | `Ch21_Eyelasshes`   | Eyes   | Preserve | None                         |

Kate's shared `Ch21_body` material must be cloned per mesh before tinting; the same applies to any
future shared material. Preserved eye/eyelash materials stay shared with the cached source and are
never disposed by an instance.

### 8.8 i18n keys

| Key                     | Spanish                                       | English                                         |
| ----------------------- | --------------------------------------------- | ----------------------------------------------- |
| `avatar.character`      | `Personaje`                                   | `Character`                                     |
| `avatar.character.remy` | `Remy`                                        | `Remy`                                          |
| `avatar.character.kate` | `Kate`                                        | `Kate`                                          |
| `avatar.hair.note`      | `El peinado viene incluido con el personaje.` | `The hairstyle is included with the character.` |

Existing `avatar.hair` and `avatar.hairStyle.*` keys and `HAIR_STYLE_LABELS` remain in the dictionary
for the retained contract and future hair assets, but the panel no longer renders that selector.

### 8.9 Persistence and migration

| Stored state                                  | Result                                                     |
| --------------------------------------------- | ---------------------------------------------------------- |
| `{ skinTone, hairStyle, ... }` (v1, no model) | Loads; `normalizeAppearance` adds `characterModel: 'remy'` |
| `{ characterModel: 'kate', ... }`             | Loads unchanged                                            |
| `{ characterModel: 'unknown', ... }`          | Loads with `'remy'`; all other fields clamped as today     |
| `{ characterModel: 3, ... }`                  | Loads with `'remy'`                                        |
| Persist `version`                             | Stays `1`; no separate migrate function is required        |

The next persisted write always includes `characterModel`. Clearing site data returns to the default
look, as today.

## 9. Security considerations

- **Server authority and validation.** `characterModel` is untrusted browser input. The shared Zod
  enum is applied to `join` and `profile` before any room state changes. The Durable Object stores
  and broadcasts only the parsed value. No new server authority is granted to the browser.
- **No user-controlled asset path.** The renderer maps the closed union to fixed manifest constants.
  It must not build a URL by concatenation, `fetch(characterModel)`, or accept an asset URL in the
  appearance. This prevents path traversal, cross-origin fetch, and arbitrary GLB loading.
- **Asset trust.** Only optimized, reviewed GLBs from the user-provided Mixamo sources ship. The
  verifier allows only `KHR_mesh_quantization` and `EXT_texture_webp` as required extensions; Draco
  and Meshopt remain disabled so no third-party decoder is fetched. No embedded scripts, credentials,
  or user uploads.
- **Same origin.** Assets are served from `apps/web/public/assets/` by the Vite dev server or the
  built bundle. No external CDN or URL.
- **Protocol surface.** No new message type, no new field outside the validated appearance object,
  no trusted position/economy/inventory/ownership data. The 8 KiB cap, origin allowlist, admission
  limits, and rate limits remain.
- **Persistence/RLS.** Supabase schema, migrations, and RLS are untouched. Appearance remains local
  storage plus room state; there is no database write path.
- **Secrets and repository hygiene.** No `.env`, `.dev.vars`, service-role key, asset credential, or
  raw source is committed. `assets-src/**` is removed from Git and the container context.
- **License compliance.** Mixamo attribution and modification notes are part of the change; an
  unverified or unattributed asset blocks completion.
- **Old bundle caveat.** A previously built client with a strict appearance schema may reject new
  server payloads containing `characterModel`. The supported path is the persisted-preferences
  migration plus deploying the new client and server together; see §13.

## 10. Free-tier and deployment impact

| Area                    | Task use                                                               | Free-tier / deployment impact                                                                               | Guardrail                                                                     |
| ----------------------- | ---------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Static web assets       | Six new optimized GLBs (≈4–5 MB total)                                 | Small increase in the existing static asset footprint; Cloudflare Pages/Workers static serving is unchanged | Keep each file under 5 MiB and total under the verifier's 15 MiB phase budget |
| Cloudflare Workers      | No code change                                                         | None                                                                                                        | Shared validation only                                                        |
| Durable Objects         | No code change                                                         | None                                                                                                        | Existing socket attachment stores the parsed appearance                       |
| Supabase                | No change                                                              | None                                                                                                        | No migration, query, or RLS change                                            |
| GitHub repository       | Remove 124 MB of raw FBX from the index; add ≈4–5 MB of optimized GLBs | Repository size decreases; no Git LFS needed                                                                | `assets-src/` ignored; only optimized GLBs tracked                            |
| Container image         | Excludes `assets-src`; includes public GLBs                            | Smaller build context than shipping raw sources                                                             | `.containerignore` entry and build-context check                              |
| CDN / R2 / paid service | Not used                                                               | None                                                                                                        | No new provider, card, or trial                                               |
| Offline prep tools      | Assimp and `npx @gltf-transform/cli` run only during asset preparation | No runtime/build quota; MIT/free tooling                                                                    | Do not add to `package.json` or CI; commit outputs and hashes                 |

Zero-cost verification: no paid asset, service, dependency, or card is introduced. The new files are
static and same-origin, and the raw source removal reduces repository and image size.

## 11. Acceptance criteria (testable)

- [ ] **AC-01 — Contract.** `AvatarAppearance.characterModel` is a required `'remy' | 'kate'` union;
      `DEFAULT_APPEARANCE.characterModel` is `'remy'`; `PROTOCOL_VERSION` is still `1`; no new
      `ClientMessage`/`ServerMessage` variant exists.
- [ ] **AC-02 — Validation accepts valid values.** `parseClientMessage` accepts `join` and `profile`
      with `'remy'` and `'kate'`.
- [ ] **AC-03 — Validation defaults legacy input.** A `join`/`profile` appearance without
      `characterModel` parses successfully with `'remy'`; `parseServerMessage` also defaults a legacy
      server payload.
- [ ] **AC-04 — Validation rejects invalid values.** `'other'`, `null`, `0`, and an object as
      `characterModel` are rejected; unknown appearance keys remain rejected.
- [ ] **AC-05 — Persistence migration.** A persisted v1 appearance without the field loads as
      `'remy'`; a persisted `'kate'` stays `'kate'`; an invalid value falls back to `'remy'`; the next
      save writes the field.
- [ ] **AC-06 — Server broadcast.** Two clients in a room receive `welcome`, `player-joined`, and
      `player-profile` payloads containing the sender's `characterModel`; an invalid value is rejected
      before any roster change. `apps/game-server/src/**` has no diff.
- [ ] **AC-07 — Avatar panel.** The Avatar panel shows a Character selector with Remy and Kate,
      `aria-pressed`, visible focus, 44 px targets, and i18n labels; the hairstyle note replaces the five
      hairstyle buttons; the five color controls remain and save as before.
- [ ] **AC-08 — Preview.** Selecting Remy or Kate changes the SVG preview silhouette; changing any
      color control changes the corresponding preview color; both locales resolve all new keys.
- [ ] **AC-09 — Rigged render.** Remy and Kate render as GLB humanoids at approximately 1.75 units,
      with separate named meshes/materials preserved, shadows enabled at full LOD, and no missing-head or
      unskinned mesh artifacts.
- [ ] **AC-10 — Tinting.** Changing skin tone, hair color, top, bottom, or shoe color updates the
      corresponding mesh after Save; white/pale and dark palette values are visibly different; eyes and
      eyelashes are not tinted; Kate's top/bottom/shoes tint independently despite the shared source
      material.
- [ ] **AC-11 — Animation.** Standing still plays Idle; moving at 3.4 units/s plays Walk; the pure
      state-machine test returns Run after the 4.2 threshold and 0.25 s hold; crossfade is ~0.2 s; a
      missing clip degrades Run → Walk → Idle.
- [ ] **AC-12 — No protocol animation.** The mixer/clip choice is derived only from `MotionState` and
      speed; no animation/emote message is sent; movement stays near 10 Hz; no new store write occurs in
      `useFrame`.
- [ ] **AC-13 — Remote avatars.** A remote player's selected preset renders and animates
      idle/walk; a profile update changing the preset swaps the model; no new message is required.
- [ ] **AC-14 — NPCs.** Laura, Marta, and Sofía use Kate; Carlos and Diego use Remy; all five idle,
      keep their positions/rotations/bubbles, and Diego keeps `0.82` scale.
- [ ] **AC-15 — Fallback.** With a character, walk, or run GLB blocked/renamed, the procedural
      `AvatarModel` renders for that character, the scene has no missing-character gap, and restoring the
      file recovers after reload/reset.
- [ ] **AC-16 — LOD/count.** Full/near, low/medium, and hidden/far behavior matches §4.4 FR-29 with
      hysteresis; name tags/bubbles hide with hidden characters; at most 15 character roots exist
      (self + ≤9 remote + 5 NPCs).
- [ ] **AC-17 — Assets.** The six new GLBs exist at the exact paths; the verifier passes; required
      extensions are only `KHR_mesh_quantization` and `EXT_texture_webp`; no Draco/Meshopt requirement;
      each file is under 5 MiB and total assets under 15 MiB.
- [ ] **AC-18 — Raw sources.** `.gitignore` and `.containerignore` match `assets-src`;
      `git ls-files assets-src` is empty; the container build context contains no FBX; public assets do
      not contain `assets-src`.
- [ ] **AC-19 — Attribution.** `THIRD_PARTY_NOTICES.md` lists Remy, Kate, and the four gait files with
      source, Mixamo license, author, filenames, and modifications; verifier title/author/source/license/
      basename checks pass.
- [ ] **AC-20 — No new dependency/cost.** `package.json` and `pnpm-lock.yaml` are unchanged; no paid
      service, trial, card, CDN, Git LFS, Draco, or Meshopt is introduced.
- [ ] **AC-21 — i18n purity.** No hardcoded new user-facing prose in TSX; new keys exist in both `es`
      and `en`; switching locale updates the selector and note.
- [ ] **AC-22 — Docs.** Section 14 documents are updated with accurate current/prototype/future
      distinctions; `npx pnpm docs:check` passes; canonical handbook/art direction/reference are
      untouched; historical specs/reviews are not rewritten.
- [ ] **AC-23 — Quality gates.** `npx pnpm format:check`, `npx pnpm lint`, `npx pnpm typecheck`,
      `npx pnpm test`, and `npx pnpm build` pass, or the exact blocker is reported.
- [ ] **AC-24 — Container/room.** A cold `podman compose up --build -d` starts the stack; web root,
      API health, game-server health, room join, and GLB HTTP responses (200) work; no asset 404s.

## 12. Test scenarios

### TS-01 — Contract and validation unit tests

1. Run `npx pnpm --filter @the-simsis/validation exec vitest run src/index.test.ts`.
2. Expected: valid `'remy'`/`'kate'` joins/profiles parse; missing field parses as `'remy'`;
   `'other'`/`null`/`0`/object fail; strict unknown-key rejection remains; server `welcome` and
   `player-profile` with the field parse; invalid server payloads fail.

### TS-02 — Persisted v1 preference migration

1. In a browser, write a `the-simsis-preferences` value with `version: 1` and an appearance without
   `characterModel`.
2. Reload the app.
3. Expected: the Avatar panel shows a valid preset (Remy), no console/schema error, existing colors
   and name survive, and the next save writes `characterModel`.

### TS-03 — Avatar panel and preview

1. Open the Avatar panel at 1440 × 900 and 390 × 844.
2. Switch `ES`/`EN`; select Kate; cycle each color control; inspect focus rings.
3. Expected: labels and note are localized; `aria-pressed` follows the preset; the SVG preview changes
   silhouette and colors; all targets are at least 44 px; no horizontal overflow.

### TS-04 — Live character render and tint

1. Save Remy; walk around; open the panel and save Kate; change skin/hair/top/bottom/shoe colors.
2. Expected: the scene shows the selected GLB at ~1.75 units; colors update after Save; Kate's
   top/bottom/shoes change independently; eyes/eyelashes keep their original look; no missing meshes.

### TS-05 — Animation transitions

1. Stand still, then move with WASD/arrows, then stop.
2. Expected: Idle → Walk crossfade (~0.2 s) → Idle; no root sliding beyond the normal movement; NPCs
   idle; the pure state-machine test covers Run threshold/hold and missing-clip fallback.

### TS-06 — Remote avatar and profile update

1. Open two browser tabs/clients in `plaza:001` as Remy and Kate.
2. Walk one; change the other's preset and save.
3. Expected: each tab shows the other's selected model; movement plays Walk/Idle; the profile update
   swaps the model without reconnect; no new message type appears in the socket log.

### TS-07 — NPC presets

1. Visit the five fixed NPCs.
2. Expected: Laura/Marta/Sofía are Kate; Carlos/Diego are Remy; all idle; name tags/bubbles match the
   current positions; Diego is visibly smaller.

### TS-08 — Fallback

1. In dev, block or rename `remy.glb` (and separately `remy-walk.glb`).
2. Reload.
3. Expected: the procedural avatar renders in the affected slots with the same appearance; no blank
   character; no uncaught error; restoring the file and reloading restores the GLB.

### TS-09 — LOD and count

1. Move the local player near and away from NPCs/remotes (or temporarily set the thresholds in a dev
   build).
2. Expected: full → low above 18, low → full at ≤16, low → hidden above 30, hidden → low at ≤28; tags
   hide with hidden characters; the scene never exceeds 15 character roots.

### TS-10 — Asset verifier and extension allowlist

1. Run `node scripts/verify-assets.mjs`.
2. Expected: six new files found; signatures, clips, notices, sizes, and public-asset ignore pass;
   `KHR_mesh_quantization`/`EXT_texture_webp` accepted; any other required extension fails.

### TS-11 — Raw-source and container hygiene

1. Run `git check-ignore -v assets-src/mixamo/character/Remy.fbx` and `git ls-files assets-src`.
2. Inspect `.containerignore` and a built image/context.
3. Expected: the FBX resolves as ignored; `git ls-files` prints nothing; the image/context contains
   no `assets-src` and includes the six public GLBs.

### TS-12 — Documentation and quality gate

1. Run `npx pnpm docs:check`, `npx pnpm format:check`, `npx pnpm lint`, `npx pnpm typecheck`,
   `npx pnpm test`, and `npx pnpm build`.
2. Expected: all exit 0; section 14 files are current; no historical/canonical doc was rewritten.

### TS-13 — Container/room smoke

1. Run `podman compose up --build -d`; wait for healthy services.
2. Open `http://localhost:5173/`, join the room, and request each GLB path.
3. Expected: web root, health endpoints, room join, and GLB responses work; no 404; the container
   `check`/`smoke` profiles pass.

## 13. Open questions and assumptions

### Open questions

None blocking. The user approved both presets and asked TASK-003 to proceed; the decisions below are
made in this spec so the Implementer does not need a product or architecture choice.

### Assumptions

- **Mixamo license.** The user-provided Remy/Kate characters and animations may be used and modified
  under the Mixamo license, with no payment card. Attribution and modification notes are recorded.
- **Task record handoff.** The Orchestrator updates `docs/tasks/TASK-003.md` with the user approval
  and this spec before the Implementer starts; the Implementer does not edit that Orchestrator-owned
  file.
- **Asset preparation.** Assimp and glTF Transform can reproduce the Orchestrator's optimized output
  (≈1.8 MB / ≈2.2 MB) and preserve the named meshes/materials. If a tool version changes, the
  Implementer records the actual commands and hashes rather than claiming the probe numbers.
- **glTF 2 output.** The local assimp export path may emit a glTF 1.0 container; the preparation step
  must assert `asset.version === '2.0'` and use a glTF Transform `copy`/`optimize` step if needed.
- **Mesh names.** The optimized GLBs keep the mesh names listed in §2.1. If `gltf-transform` renames
  or merges them, the classifier is updated from the observed names and the tests are updated; the
  contract is still "map by normalized mesh name," not by material.
- **Idle clip.** Each character GLB contains a usable idle clip. If the embedded clip is unsuitable,
  the Implementer must stop and return to the Orchestrator rather than inventing a new animation.
- **Run reachability.** Current movement speed 3.4 never reaches the 4.2 Run threshold. Run is wired
  and tested at the pure-function level; adding sprint input is out of scope.
- **LOD thresholds.** 18/30 units with 2-unit hysteresis fit the 27×27 plaza and the orthographic
  follow camera. If visual playtesting shows characters disappearing too early, adjust the constants
  in one place and record the change; do not add graphics tiers.
- **NPC presets.** The name-based mapping (Laura/Marta/Sofía Kate; Carlos/Diego Remy) is the product
  choice for this extension. It is not persisted or user-editable.
- **Count cap.** Room max 10 + 5 NPCs = 15 is the hard bound; no additional cap is needed until the
  room or NPC count changes.
- **Local storage.** Existing v1 preferences are read through `normalizeAppearance`; no separate
  Zustand migration is needed. Clearing site data still resets the look.
- **Old client bundles.** A previously built client whose strict schema predates the field may reject
  new server messages. There is no deployed old client in this prototype; client and server ship
  together. Protocol v1 is kept because message types/semantics do not change.

### Risks and mitigations

| Risk                                                                            | Mitigation                                                                                                                                                    |
| ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tinted skin is too dark because the albedo map is multiplied by a palette color | Keep the body map for face detail; verify pale and dark tones; if unacceptable, switch skin to a flatter tint as a reviewed adjustment, not a contract change |
| Kate's 59k triangles strain integrated GPUs                                     | Low LOD at 18 units, hidden at 30, no low-LOD animation/shadow; measure in Phase 3.5                                                                          |
| Retargeted gait clips sink/slide or lose tracks                                 | Rotation-only tracks, root translation/scale removed, helper-name remap, unresolved tracks dropped; visual walk check                                         |
| Kate's missing helper nodes break a clip                                        | Remap `_$AssimpFbx$_Rotation` to the base bone and ignore unresolved targets; pure test coverage                                                              |
| Raw FBX accidentally ships                                                      | `.gitignore`/`.containerignore` entries, `git ls-files`/`git check-ignore` evidence, verifier notice/file checks                                              |
| Verifier rejects the safe extensions                                            | Explicit allowlist for `KHR_mesh_quantization` and `EXT_texture_webp`, with a test/command failure for any other required extension                           |
| Model selector does not match the scene preview                                 | SVG preview branches on `characterModel`; save applies to the scene; both locales checked                                                                     |
| Old client schema rejects the new field                                         | Deploy client and server together; document the limitation; keep protocol v1                                                                                  |
| Historical docs drift into "paused" claims                                      | Section 14 updates the current Game Codex/Engineering Manual files; do not rewrite historical specs/reviews                                                   |

## 14. Documentation impact

- **Documentation required:** yes
- **Reason:** This extension changes the player-facing appearance contract, the Avatar panel, the
  character renderer and animation behavior, the asset/licensing inventory, and the room payload
  documentation. Current docs still say the plaza uses a procedural avatar and that character
  integration is paused; those statements become false.
- **Game Codex:**
  - `docs/game/characters.md` — update the current avatar section to seven fields (character model +
    six indexes), Remy/Kate presets, 31 selectable color/hair options plus 2 presets (33 selectable
    options total), the retained but non-selectable `hairStyle`, live GLB idle/walk/run, NPC presets,
    remote avatars, fallback, and current/next-season language.
  - `docs/game/systems.md` — update the character animation roadmap, appearance validation/broadcast,
    no-protocol-change statement, and current LOD/count behavior.
  - `docs/game/hud.md` — update the Avatar panel row and panel details: Character selector, color
    controls, hairstyle note, saved-look behavior, and count.
  - `docs/game/art-bible.md` — update character readability and TASK-003 status: Phase 3.1 and this
    character-selection extension are live; Phase 3.2/3.4/3.5 remain unimplemented.
  - `docs/game/controls.md` — update the "choose an avatar option" row/table from hairstyle to
    character preset plus swatches.
  - `docs/game/README.md` — update "In this build" avatar/visuals rows, the glossary avatar entry,
    and the future-season paragraph; do not claim scene rebuild or graphics tiers.
  - `docs/game/roadmap.md` — update the factual Mixamo/Phase 3.3 status and leave Phases 3.2/3.4/3.5
    not implemented. This is a status update, not a new product commitment.
  - `docs/game/content-voice.md` — none; the voice/language policy is unchanged and the sample table
    is not a translation source.
- **Engineering Manual:**
  - `docs/technical/networking.md` — add `characterModel` to the appearance/validation notes, the
    optional-with-default legacy behavior, the unchanged v1/message table, and the old-bundle caveat.
  - `docs/technical/rendering-performance.md` — replace the procedural-character description with
    the GLB runtime, tint mapping, 1.75 target height, animation state machine, LOD thresholds, count
    bound, fallback, and character budgets; keep Phase 3.2/3.4/3.5 distinctions.
  - `docs/technical/assets-licensing.md` — add the Mixamo source inventory, exact preparation
    commands/versions/hashes, optimized filenames/sizes, safe extension allowlist, raw-source
    exclusion, and updated intake checklist; keep the Mixamo license note accurate.
  - `docs/technical/architecture.md` — update the current visual-pipeline/prototype-boundary statement
    so rigged character GLBs are current while the environment remains procedural.
  - `docs/technical/testing.md` — add the new unit suites and manual character/LOD/fallback/locale
    checks to the current suites and "what to add" tables.
  - `docs/technical/persistence.md` — none; no database/RLS/runtime query path changes.
  - `docs/technical/deployment.md` — none; no deployment, provider, or workflow change.
  - `docs/technical/development.md` — none; setup and container commands are unchanged. Asset
    preparation is documented in `assets-licensing.md`.
- **ADRs:** none — no stack, provider, cost, server-authority, persistence, or multiplayer-model
  change. The appearance addition is a compatible contract change specified here; protocol stays v1.
- **Templates/governance:** none — no template, ownership, docs-process, `AGENTS.md`, or agent-role
  change.
- **Root/project docs:**
  - `THIRD_PARTY_NOTICES.md` — required update: add Remy, Kate, Remy Walk, Remy Run, Kate Walk, Kate
    Run with author `Mixamo (Adobe)`, source `https://www.mixamo.com/`, Mixamo license, exact
    filenames, and conversion/optimization/modification notes; keep the existing Quaternius/Poly Haven
    notices.
  - `README.md` — none; the project description ("procedural plaza") remains true for the
    environment, and setup/quality commands are unchanged. No user-facing claim depends on the
    character model.
- **Historical records:**
  - `docs/tasks/TASK-003.md` — Orchestrator-owned. The Implementer must not edit it. The Orchestrator
    records the extension status, commands, evidence, and reviewer result after implementation.
  - `docs/specs/TASK-003-visual-upgrade.md` — historical parent spec; no edits. Its "no new appearance
    fields" rule is superseded only for `characterModel` by this spec.
  - `docs/specs/TASK-003-character-selection.md` — this spec; created for this change. Do not rewrite
    it after approval except for allowed status/typo corrections.
  - `docs/reviews/TASK-003/mixamo-assets-review.md` — historical review; no edits.
  - `docs/reviews/TASK-003/character-selection-evidence.md` — create with the Implementer's exact
    commands, asset hashes/sizes, browser checks, fallback/LOD/locale evidence, and known limitations.
    The Reviewer verifies it independently.
- **Validation:**
  - `npx pnpm docs:check`
  - `npx pnpm format:check`
  - `node scripts/verify-assets.mjs`
  - `npx pnpm --filter @the-simsis/game-config exec vitest run src/characters.test.ts src/palette.test.ts`
  - `npx pnpm --filter @the-simsis/validation exec vitest run src/index.test.ts`
  - `npx pnpm --filter @the-simsis/web exec vitest run src/game/loaders/assetManifest.test.ts src/game/scene/characterAnimation.test.ts src/game/scene/characterTint.test.ts src/ui/data.test.ts`
  - `npx pnpm typecheck`
  - `npx pnpm test`
  - `npx pnpm build`
  - `npx pnpm check`
  - `git check-ignore -v assets-src/mixamo/character/Remy.fbx`
  - `git ls-files assets-src` (must be empty)
  - Manual: both locales, Avatar panel selector/note/colors, scene tint, idle/walk/run transitions,
    NPC/remote presets, fallback by blocking each GLB, LOD thresholds/count, room join with two tabs,
    and no new socket message types.
  - Container: `podman compose up --build -d`; `podman compose --profile test run --rm check`;
    `podman compose --profile test run --rm smoke`; web root, health endpoints, room join, and GLB
    HTTP 200 checks.
