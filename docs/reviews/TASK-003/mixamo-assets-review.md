# TASK-003 — Mixamo asset review

Date: 2026-12-05
Source: `assets-src/mixamo/` (user-provided, local source only)
Total: 43 FBX files, 99 MB.

## Characters

|                   | Remy (male)                                          | Kate (female)                                 |
| ----------------- | ---------------------------------------------------- | --------------------------------------------- |
| File              | `character/Remy.fbx`                                 | `character/Kate.fbx`                          |
| Size              | 28.8 MB                                              | 53.9 MB                                       |
| Meshes            | 7: Shoes, Tops, Bottoms, Hair, Body, Eyelashes, Eyes | 6: Pants, Shirt, Body, Shoes, Eyelashes, Hair |
| Faces             | 35,196                                               | 59,192                                        |
| Vertices          | 23,770                                               | 36,856                                        |
| Bones             | 111                                                  | 93                                            |
| Materials         | 6                                                    | 2                                             |
| Embedded textures | 22                                                   | 6                                             |
| Skeleton          | Mixamo (`mixamorig:*`)                               | Mixamo (`mixamorig:*`)                        |

Both are realistic, clothed, segmented characters with embedded textures. The separate mesh groups make
the existing palette customization feasible: body/skin, hair, top, bottom, shoes can be tinted
independently. Kate is high-poly and needs LOD/decimation and texture compression before production.

## Animations

- 41 FBX motion-only files (no mesh, Mixamo skeleton, 52 animated channels each):
  - `male-locomotion/`: idle, walking, running, jump, left/right strafe, left/right strafe walking,
    left/right turn, sitting idle, plus duplicate turn variants.
  - `female-locomotion/`: idle, walking, running, jump, left/right strafe, left/right strafe walk,
    left/right turn, sitting, plus duplicate turn variants.
  - `common-gestures/`: acknowledging, angry, annoyed head shake, being cocky, dismissing, happy hand
    gesture, head nod variants, look away, relieved sigh, sarcastic nod, shaking head no, thoughtful
    head shake, weight shift.
- Clips are unique by content hash; same-size files can differ in skeleton metadata.
- All animation files use the Mixamo skeleton and can be retargeted to Remy/Kate by bone name. Use the
  male set for Remy and the female set for Kate where they differ; common gestures can be shared.
- Need to validate in-place behaviour and strip root motion where necessary. Strafes/turns may not be
  needed because the current movement model rotates the body to face the movement direction.

## Missing clips recommended before Phase 3.3

Essential for the stated feature set:

- **Sitting Down** and **Standing Up** transitions. The current `sitting`/`sitting idle` clips only
  hold a pose; without transitions, sitting will snap.
- **Waving** (or "Waving Gesture") for a social greeting. The current "happy hand gesture" is not a
  clear wave.

Useful, optional:

- Talking / Talking On Phone / Listening for NPC ambience.
- Dancing, Clapping, Laughing, Pointing, Thumbs Up for social missions and emotes.
- Jump Start / Jump Landing if the current jump clip does not already contain both.
- Breathing Idle / Look Around variants for NPCs.

Not needed now:

- Swimming. The current design has no swimmable water or water interaction; add only when that
  feature is planned.

## Transition quality plan

Realistic transitions need more than clips:

1. Convert character and motion FBX to GLB, retarget to the character skeletons, and normalize clip
   names/durations. Bake or strip root motion; keep locomotion in place.
2. Build a client-side animation state machine: idle, walk, run, jump, sit-down, sitting,
   stand-up, wave. 0.18–0.25 s crossfades; phase-synchronized walk↔run blending; playback-rate
   scaling by movement speed to reduce foot sliding.
3. Keep rotational turning body-driven; use strafe/turn clips only if the movement model changes.
4. Test transitions in-browser: idle→walk, walk→run, run→idle, idle→jump→idle, idle→sit-down→sitting,
   sitting→stand-up→idle, idle→wave→idle.
5. No protocol change; animation state is derived from existing `moving`/position delta. A wave/sit
   emote later needs a protocol decision.

## Character selection decision

Using both Remy and Kate as selectable player avatars requires a new appearance field such as
`characterModel: 'remy' | 'kate'` and:

- `@the-simsis/game-types` appearance contract
- `@the-simsis/validation` schema
- character rendering and avatar customization UI
- server-side validation and appearance broadcast

That is a compatible but real protocol/appearance extension and needs explicit approval/spec
amendment. The alternative is one player character (Remy) and Kate as an NPC, which avoids the
protocol change.

## License and repository handling

- Keep raw Mixamo FBX files in `assets-src/`, excluded from Git and container build context. Do not
  publish raw downloads as a standalone asset pack.
- Ship only optimized/converted GLBs embedded in the game with attribution in
  `THIRD_PARTY_NOTICES.md`.
- Record the Mixamo source, character names, download date, and license terms.
- Optimize textures and geometry before shipping; Remy is ~35k tris and Kate ~59k tris, so both need
  LODs and texture compression.
