# 03 — Characters

> **Status:** living
> **Owner:** game-design
> **Last reviewed:** 2026-12-05
> **Source of truth:** `packages/game-config/src/palette.ts`, `packages/game-config/src/characters.ts`, `packages/game-types/src/index.ts`
> **Related spec:** `docs/specs/TASK-001-completion.md`, `docs/specs/TASK-003-visual-upgrade.md`, `docs/specs/TASK-003-character-selection.md`, `docs/specs/TASK-004-documentation-system.md`
> **Related code:** `apps/web/src/game/scene/Characters.tsx`, `apps/web/src/game/scene/CharacterModel.tsx`, `apps/web/src/game/scene/characterAnimation.ts`, `apps/web/src/game/scene/characterTint.ts`, `apps/web/src/ui/panels/AvatarPanel.tsx`

> **Player question:** Who lives here, what can I customize, and what do the neighbors do?

> **In this build:** Your avatar is a rigged Remy or Kate GLB with seven appearance fields: the
> character preset plus six indexes. You can pick 33 options in the Avatar panel: two character
> presets and five color groups. The hairstyle index is retained in the saved look but has no
> selector. Five named neighbors use the same runtime, and other guests appear with the preset and
> colors they sent. TASK-003 Phases 3.2–3.5 are implemented and approved by independent review (2026-12-05).

## Your avatar

The live player avatar is a rigged GLB character: Remy (male) or Kate (female). The runtime fits each
preset to about `1.75` world units, plays an Idle/Walk/Run mixer, and tints the named meshes from the
shared palettes. `AvatarModel` still exists as the procedural fallback when an asset cannot load.

| Field                | Player-facing label | Options                    | Notes                                                                                       |
| -------------------- | ------------------- | -------------------------- | ------------------------------------------------------------------------------------------- |
| `characterModel`     | Character           | 2                          | Remy or Kate. The closed union maps to fixed ship paths; it is never used as a URL.         |
| `skinTone`           | Skin tone           | 6                          | Color swatches with a visible selection ring.                                               |
| `hairStyle`          | Hairstyle           | 5 retained, not selectable | Kept in the contract, validation, persistence, and broadcast for old saves and future hair. |
| `hairColor`          | Hair color          | 7                          | Color swatches.                                                                             |
| `topColor`           | Hoodie / top        | 7                          | The field is a color index; the GLB supplies the garment mesh.                              |
| `bottomColor`        | Pants               | 6                          | Color swatches.                                                                             |
| `shoeColor`          | Sneakers            | 5                          | Color swatches.                                                                             |
| **Selectable total** | —                   | **33**                     | `2 + 6 + 7 + 7 + 6 + 5`; the retained hairstyle options are excluded.                       |

The seven fields are stored as a preset string plus integer indexes, not color strings. That keeps
the room payload small and lets the server validate the preset enum and every index before accepting
it. The palette, defaults, and selectable count live in
[`palette.ts`](../../packages/game-config/src/palette.ts) and
[`characters.ts`](../../packages/game-config/src/characters.ts); the count and defaults are code, not
copy. The HUD dock count uses the same `SELECTABLE_AVATAR_OPTION_COUNT` value through
`UNLOCKED_STYLE_COUNT`.

### The hairstyle limitation

Each shipped preset has one native hair mesh. The Avatar panel therefore removes the five hairstyle
buttons and shows the localized note `avatar.hair.note` in their place. `hairStyle` remains in the
contract so persisted v1 preferences keep loading and the strict schema keeps working; changing it
does not change the GLB geometry. The hair color control still tints the native mesh.

### Preview and saving

The Avatar panel keeps a local draft. Selecting Remy or Kate updates the inline SVG silhouette
immediately (short hair for Remy, long hair for Kate), and the five color controls update its colors.
Nothing reaches the scene or the room until you choose Save. Saving also validates the display name,
writes the look to local storage, and sends the updated profile to the room.

## Animation and tinting

- **Sources:** each character loads a character GLB plus separate idle, walk, and run GLBs. The
  character GLB's embedded character clip (source name `mixamo.com`, renamed `Idle`) is a seated
  pose, so the runtime ignores it and plays `remy-idle.glb` or `kate-idle.glb` instead.
- **Retargeting:** only quaternion tracks are kept. Root translation and scale are dropped, assimp
  helper-node rotations are remapped to the base bone, and unresolved tracks are ignored. This keeps
  the avatar in place and works around Kate's missing helper nodes without Blender.
- **State machine:** standing still plays Idle; moving below `4.2` units/s plays Walk; moving at or
  above `4.2` units/s for `0.25` seconds plays Run. Crossfades last `0.2` seconds. Current movement
  speed is `3.4`, so normal play uses Walk; Run is wired and unit-tested for a future sprint.
  A missing clip degrades Run → Walk → Idle.
- **Tinting:** body/skin keeps its face map; hair, top, bottom, and shoes clone their material,
  remove the baked albedo, and use the palette color. Eyes and eyelashes keep their original look.
  Skin uses `0.75` roughness, hair `0.65`, and clothing/shoes `0.85`.
- **Live updates:** saving a color change re-tints the mounted GLB without reloading it. Changing
  Remy to Kate loads the other preset and shows the procedural fallback while the new GLB resolves.

## The neighbors

Five named NPCs stand in fixed poses. They use the same rigged runtime as the player and stay on
Idle; they are scenery with emoji bubbles, not quest givers or simulated residents. Their names appear
in the Friends panel. Three have emoji bubbles; none has dialogue, pathfinding, schedules, or needs.

| Neighbor | Preset | Where they stand               | Bubble | What they do today                                                         |
| -------- | ------ | ------------------------------ | ------ | -------------------------------------------------------------------------- |
| Laura    | Kate   | Southwest of the fountain      | 👋     | Stands with a fixed rotation and plays the idle animation.                 |
| Carlos   | Remy   | Southeast of the fountain      | 😎     | Stands with a fixed rotation and plays the idle animation.                 |
| Marta    | Kate   | East of the fountain           | —      | Stands with a fixed rotation and plays the idle animation.                 |
| Sofía    | Kate   | West of the fountain           | ☕     | Stands with a fixed rotation and plays the idle animation.                 |
| Diego    | Remy   | Southeast, near the playground | —      | Stands at `0.82` scale with a fixed rotation and plays the idle animation. |

Their positions, rotations, appearance presets, bubbles, and Diego's scale are defined in
[`Characters.tsx`](../../apps/web/src/game/scene/Characters.tsx). They are not colliders; you can walk
through them.

The Friends panel lists the same five demo neighbors with matching presets, plus any connected
guests. Those rows are fixtures except for connected guests. An invite changes a local button label
and shows a toast; it sends nothing and persists nothing.

## Remote guests

When another player joins, the server sends a `player-joined` message with their name, appearance,
position, rotation, and moving flag. `characterModel` travels inside the existing appearance object;
there is no new message type and the protocol stays at version 1. The client renders the selected
preset, interpolates movement between network snapshots, and derives Idle/Walk from the moving flag.
A profile update that changes Remy to Kate swaps the model without a reconnect.

Remote avatars are removed when the player leaves or the connection drops. There is no persistence,
so a returning guest starts a new session with the name and appearance their browser sends again.

## Distance detail and the character cap

The local player always renders at full detail. Non-local characters use the graphics tier's distance
LOD and count cap:

| Tier   | Full detail up to | Low silhouette up to  | Cap (including local player) |
| ------ | ----------------- | --------------------- | ---------------------------- |
| Low    | Never             | Always (capsule only) | 5                            |
| Medium | 20 units          | 35 units              | 10                           |
| High   | 20 units          | 35 units              | 15                           |
| Ultra  | 25 units          | 45 units              | 20                           |

Distance changes use a 2-unit hysteresis and are sampled four times per second. Beyond the low
distance, the character is hidden. Hidden characters do not show their labels: guest name tags and
neighbor speech bubbles. The tier cap is applied nearest-first: the local player occupies one slot,
and only the nearest `cap - 1` NPC/remote candidates are drawn; cap-excluded characters are not
rendered and their labels are hidden. Independently of the tier, the scene never renders more than
nine remote guests because the room admits at most ten players.

A missing or corrupt character, idle, walk, or run GLB falls back to the procedural avatar for that
slot, so the scene never shows a gap. Restoring the file and reloading recovers the GLB.

## The character pipeline

TASK-003 Phase 3.1 is approved: it added the manifest, loaders, attribution, verifier, and dev-only
probe. The character-selection extension and Phases 3.2–3.5 are implemented on branch
`animations-characters` and approved by independent review on 2026-12-05.

The shipped character set is nine optimized GLBs: Remy and Kate plus separate idle, walk, and run
clips for each, plus the shared `wave.glb` animation. The raw Mixamo FBX sources remain in the
ignored `assets-src/` tree and are not tracked or shipped. The asset verifier reports 15 total files
and 10.46 MiB, within its 5 MiB per-file and 15 MiB budgets. Raw source history still contains
about 124 MB from earlier commits; removing it would require a destructive rewrite that is not
authorized.

### Wave animation

The local and remote avatars can play a one-shot Wave emote. The Wave clip is loaded from the
shared `/assets/models/animations/wave.glb` file (shared by Remy and Kate), played once with
`LoopOnce` and a 0.2 s crossfade, then returns to Idle/Walk/Run. Movement cancels the Wave
immediately and crossfades to the resolved locomotion clip. A new accepted wave restarts the clip.
Late joiners and reconnects do not replay a previous wave. The Wave asset loads inside a nested
error boundary; if `wave.glb` is missing or corrupt, the character still renders Idle/Walk/Run and
only the Wave action is disabled.

> **Prototype note:** Local storage is a convenience, not a character save. Clearing site data or
> opening another browser returns you to the default Remy look and name. There is no login to recover
> it.

> **Next season:** More hairstyles, outfits, faces, body types, accessories, more emotes, and NPC
> schedules are later work. The current build ships two presets, five color controls, and the Wave
> emote, not a full wardrobe or emote library.

> **Future season:** Accounts, cross-device characters, server-owned appearance, and RLS-backed
> character storage are not implemented. Do not describe the local draft as a saved online character.

## Related sources

- [`palette.ts`](../../packages/game-config/src/palette.ts) — appearance fields, palettes, defaults,
  and the selectable option count. Code wins.
- [`characters.ts`](../../packages/game-config/src/characters.ts) — the closed Remy/Kate union, label
  keys, default, and guard.
- [`game-types`](../../packages/game-types/src/index.ts) — the required `AvatarAppearance` contract.
- [`Characters.tsx`](../../apps/web/src/game/scene/Characters.tsx) — local, NPC, and remote character
  integration, LOD, and the nearest-first cap.
- [`CharacterModel.tsx`](../../apps/web/src/game/scene/CharacterModel.tsx) — GLB rendering, mixer,
  tinting, fallback, and the low-detail silhouette.
- [`characterAnimation.ts`](../../apps/web/src/game/scene/characterAnimation.ts) — clip selection and
  rotation-only retargeting.
- [`characterTint.ts`](../../apps/web/src/game/scene/characterTint.ts) — mesh classification and
  per-mesh tinting.
- [`Avatar.tsx`](../../apps/web/src/game/scene/Avatar.tsx) — procedural fallback, name tag, and
  speech bubble.
- [`AvatarPanel.tsx`](../../apps/web/src/ui/panels/AvatarPanel.tsx) — character selector, color
  controls, hairstyle note, preview, and save.
- [`i18n.ts`](../../packages/game-config/src/i18n.ts) — player-facing labels for every field.
- [TASK-003 character-selection spec](../specs/TASK-003-character-selection.md) — approved appearance
  contract and runtime.
- [TASK-003 visual upgrade spec](../specs/TASK-003-visual-upgrade.md) and
  [Phase 3.1 review](../reviews/TASK-003/phase-3.1-review.md) — phase boundary and pipeline approval.
- [TASK-003 task record](../tasks/TASK-003.md) — current implementation and review status.
- [Character-selection evidence](../reviews/TASK-003/character-selection-evidence.md) — commands,
  hashes, and screenshots.
