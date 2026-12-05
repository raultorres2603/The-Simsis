# TASK-003 — Mixamo asset review

Date: 2026-12-05
Source: `assets-src/mixamo/` (user-provided, local source only)
Total: 72 FBX files (70 animation clips + 2 character FBXs), 124 MB.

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

- 70 FBX motion-only files (no mesh, Mixamo skeleton, 52 animated channels each):
  - `male-locomotion/`: idle, walking, running, jump, left/right strafe, left/right strafe walking,
    left/right turn, sitting idle, plus duplicate turn variants (13 files).
  - `female-locomotion/`: idle, walking, running, jump, left/right strafe, left/right strafe walk,
    left/right turn, sitting, plus duplicate turn variants (13 files).
  - `locomotion-in-place/`: walk in place, run in place (2 files; walk did not expose an in-place
    checkbox, so root motion still needs validation).
  - `common-gestures/`: 42 files, including acknowledging, angry, annoyed head shake, being cocky,
    dismissing, happy hand gesture, head nod variants, look away, relieved sigh, sarcastic nod,
    shaking head no, thoughtful head shake, weight shift, waving, sitting, stand up, talking, phone,
    laughing, dancing, swimming, pointing, standing clap, clapping, standing thumbs up, shrugging, quick
    informal bow, blow a kiss, salute, cheering, sitting talking, YMCA dance, and crouch idle.
- Clips are unique by content hash; same-size files can differ in skeleton metadata.
- All animation files use the Mixamo skeleton and can be retargeted to Remy/Kate by bone name. Use the
  male set for Remy and the female set for Kate where they differ; common gestures can be shared.
- Need to validate in-place behaviour and strip root motion where necessary. Strafes/turns may not be
  needed because the current movement model rotates the body to face the movement direction.

## New MCP-assisted additions (2026-12-05)

Added through the Mixamo MCP after the initial review:

- Social/gesture: pointing, standing clap, clapping, standing thumbs up, shrugging, quick informal bow,
  blow a kiss, salute, cheering, sitting talking, YMCA dance, crouch idle.
- Locomotion: walk in place and run in place.
- Existing essential set now includes waving, sitting, and stand up; verify the sit-down/stand-up
  transition clips during Phase 3.3.
- The MCP exposes animation search/select/download but not character browsing/download. Remy and Kate
  remain the two source characters.

## Missing clips recommended before Phase 3.3

The essential set is now present: waving, sitting, stand up, and in-place run. Verify during
Phase 3.3 that the sitting/stand-up pair are true transitions rather than static poses.

Useful, optional:

- Jump Start / Jump Landing if the current jump clip does not already contain both.
- Breathing Idle / Look Around variants for NPCs.
- Additional dance/social variants beyond the current set.

Not needed now:

- Swimming. The source clips exist, but the current design has no swimmable water or water
  interaction; add only when that feature is planned.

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

Both Remy and Kate are approved as selectable player avatars. This requires a new appearance field
such as `characterModel: 'remy' | 'kate'` and:

- `@the-simsis/game-types` appearance contract
- `@the-simsis/validation` schema
- character rendering and avatar customization UI
- server-side validation and appearance broadcast

That is a compatible but real protocol/appearance extension and needs explicit specification and
approval before Phase 3.3. No implementation has started.

## License and repository handling

- Keep raw Mixamo FBX files in `assets-src/`, excluded from Git and container build context. Do not
  publish raw downloads as a standalone asset pack.
- Ship only optimized/converted GLBs embedded in the game with attribution in
  `THIRD_PARTY_NOTICES.md`.
- Record the Mixamo source, character names, download date, and license terms.
- Optimize textures and geometry before shipping; Remy is ~35k tris and Kate ~59k tris, so both need
  LODs and texture compression.
