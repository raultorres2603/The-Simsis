# 03 — Characters

> **Status:** living
> **Owner:** game-design
> **Last reviewed:** 2026-12-05
> **Source of truth:** `packages/game-config/src/palette.ts`
> **Related spec:** `docs/specs/TASK-001-completion.md`, `docs/specs/TASK-003-visual-upgrade.md`, `docs/specs/TASK-004-documentation-system.md`
> **Related code:** `apps/web/src/game/scene/Characters.tsx`, `apps/web/src/ui/data.ts`

> **Player question:** Who lives here, what can I customize, and what do the neighbors do?

> **In this build:** Your avatar is a procedural 3D character with six appearance fields and 36
> options, plus a display name. Five named neighbors stand around the plaza. Other guests who join the
> room appear with their own look and name. There are no rigged GLB characters in the live scene yet.

## Your avatar

The avatar is built from capsules, spheres, and rounded boxes in
[`Avatar.tsx`](../../apps/web/src/game/scene/Avatar.tsx). It has a simple breathing idle and a
walk cycle driven by the shared movement state. It is deliberately readable at the default
orthographic zoom rather than detailed at close range.

| Field         | Player-facing label | Options | Notes                                                                |
| ------------- | ------------------- | ------- | -------------------------------------------------------------------- |
| `skinTone`    | Skin tone           | 6       | Color swatches with a visible selection ring.                        |
| `hairStyle`   | Hairstyle           | 5       | Short, curly, ponytail, bun, and long.                               |
| `hairColor`   | Hair color          | 7       | Color swatches.                                                      |
| `topColor`    | Hoodie              | 7       | The current top is a hoodie-shaped mesh; the field is a color index. |
| `bottomColor` | Pants               | 6       | Color swatches.                                                      |
| `shoeColor`   | Sneakers            | 5       | Color swatches.                                                      |
| **Total**     | —                   | **36**  | The sum of the six option counts, used by the dock meta.             |

The six fields are stored as integer indexes, not color strings. That keeps the room payload small
and lets the server validate each index against the shared palette before accepting it. The palette,
defaults, and option counts live in [`palette.ts`](../../packages/game-config/src/palette.ts); the
option-count total and defaults are code, not copy.

### Name and persistence

- The display name is trimmed and limited to 2–20 characters. The client also strips unsupported
  characters and falls back to `DEFAULT_PLAYER_NAME` when the result is too short.
- The server validates the same name length and character set before accepting a join or profile
  update.
- The client keeps your name and appearance in local storage through the Zustand persist middleware,
  so they survive a page reload on the same browser.
- When you join or edit your profile, the name and appearance are sent to the room and broadcast to
  the other guests. They are not written to Supabase and do not survive as a server-side identity.
- Accounts, cross-device characters, and server-owned appearance are future work.

> **Prototype note:** Local storage is a convenience, not a character save. Clearing site data or
> opening another browser returns you to the default look and name. There is no login to recover it.

## The neighbors

Five named NPCs stand in fixed poses. They are scenery with name tags, not quest givers or simulated
residents. Three have emoji bubbles; none has dialogue, pathfinding, schedules, or needs.

| Neighbor | Where they stand               | Bubble | What they do today                                                            |
| -------- | ------------------------------ | ------ | ----------------------------------------------------------------------------- |
| Laura    | Southwest of the fountain      | 👋     | Stands with a fixed rotation and plays the idle animation.                    |
| Carlos   | Southeast of the fountain      | 😎     | Stands with a fixed rotation and plays the idle animation.                    |
| Marta    | East of the fountain           | —      | Stands with a fixed rotation and plays the idle animation.                    |
| Sofía    | West of the fountain           | ☕     | Stands with a fixed rotation and plays the idle animation.                    |
| Diego    | Southeast, near the playground | —      | Stands at a smaller scale with a fixed rotation and plays the idle animation. |

Their positions, rotations, appearances, bubbles, and Diego's `0.82` scale are defined in
[`Characters.tsx`](../../apps/web/src/game/scene/Characters.tsx). They are not colliders; you can
walk through them.

The Friends panel also lists five demo neighbors with the same names and appearances, plus any
connected guests. Those rows are fixtures except for the connected guests. An invite changes a local
button label and shows a toast; it sends nothing and persists nothing.

> **In this build:** Another guest appears in your room with the name and appearance they sent. If
> they change their look while connected, the room broadcasts the updated profile.

## Remote guests

When another player joins, the server sends a `player-joined` message with their name, appearance,
position, rotation, and moving flag. The client creates a procedural avatar for them and interpolates
their movement between network snapshots. Name tags are rendered in the 3D scene; the local player's
tag is marked as “you.”

Remote avatars are removed when the player leaves or the connection drops. There is no persistence,
so a returning guest starts a new session with the name and appearance their browser sends again.

## The character pipeline

TASK-003 is **paused after Phase 3.1 by user instruction**. Phase 3.1 is approved; it added the CC0 asset pipeline,
loaders, attribution, and a dev-only probe. The probe can render a Quaternius humanoid with Idle and
Walk clips and a PBR/HDRI test scene at `?assetProbe=1` in development. That mannequin is a pipeline
validation asset, not the final player avatar, and it is not shown in the normal plaza. Phases
3.2–3.5 are not implemented and must not start without explicit approval.

Remy (male) and Kate (female) Mixamo source characters and 70 animation clips are present under
`assets-src/mixamo/`. They have been reviewed, but they are not integrated: no Mixamo GLB is
converted, optimized, or shown in the live scene.

The approved direction is that both Remy and Kate will be selectable player presets. Detailed color
customization and a live 3D preview are planned. A validated appearance/protocol extension is
required before implementation; none of this direction is shipped. The Mixamo review records the
source inventory and selection considerations; the approved product direction is both presets, but
the protocol and integration do not exist yet.

> **Next season:** TASK-003 is paused after Phase 3.1 by user instruction. The live scene keeps the
> procedural avatar; the Mixamo sources are not integrated, and Phase 3.3 must not start without explicit approval. Do not
> describe the mannequin as the final look.

> **Future season:** Body types, faces, accessories, clothing items, homes, and NPC schedules are not
> approved for the current character scope.

## Related sources

- [`palette.ts`](../../packages/game-config/src/palette.ts) — appearance fields, palettes, and option
  counts. Code wins.
- [`Characters.tsx`](../../apps/web/src/game/scene/Characters.tsx) — NPC cast, positions, bubbles,
  avatars, and room players.
- [`Avatar.tsx`](../../apps/web/src/game/scene/Avatar.tsx) — procedural character model and name tag.
- [`data.ts`](../../apps/web/src/ui/data.ts) — friend fixtures and the unlocked-style count.
- [`i18n.ts`](../../packages/game-config/src/i18n.ts) — player-facing labels for every field.
- [TASK-003 visual upgrade spec](../specs/TASK-003-visual-upgrade.md) and
  [Phase 3.1 review](../reviews/TASK-003/phase-3.1-review.md) — pipeline status and paused phase boundary.
- [TASK-003 task record](../tasks/TASK-003.md) — the paused task status and Mixamo blockers.
- [Mixamo asset review](../reviews/TASK-003/mixamo-assets-review.md) — reviewed character sources,
  animation inventory, and conversion recommendations.
