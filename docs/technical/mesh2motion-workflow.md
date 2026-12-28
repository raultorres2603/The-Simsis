# Mesh2Motion Workflow

> **Status:** living
> **Owner:** engineering
> **Last reviewed:** 2026-12-28
> **Source of truth:** `scripts/prepare-mesh2motion-clips.mjs`, `apps/web/src/game/loaders/assetManifest.ts`
> **Related spec:** `docs/specs/TASK-055-needs-system.md`
> **Related code:** `scripts/prepare-mesh2motion-clips.mjs`, `scripts/test-prepare-mesh2motion-clips.mjs`, `scripts/verify-assets.mjs`, `apps/web/src/game/scene/characterAnimation.ts`, `packages/game-config/src/actions.ts`

> **Since TASK-062** the characters are MakeHuman bodies on the same two skeletons. "Remy" and "Kate"
> below name those skeletons (man and woman), and the converter reads the woman's from
> `apps/web/public/assets/makehuman/bodies/female.glb`.

## Purpose

Mesh2Motion (<https://app.mesh2motion.org/>) is a free, open-source web app that retargets a CC0
animation library onto an uploaded rig. It is a second source of shared action clips next to Mixamo,
used for motions Mixamo lacks (eating, then the idle, talking, greeting, and seated-chat variants). It is not generative AI. Mixamo stays supported; the
runtime only sees semantic clip roles (`Eat`, `Drink`, …) and never knows the provider. The game never
contacts Mesh2Motion at runtime: converted GLBs ship from `apps/web/public/assets/`.

## Rules

- Operate the public web UI only, by hand or with the OpenBot browser. No undocumented APIs, no
  scraping of internal endpoints, and no bypassing of sign-in, CAPTCHA, or rate limits.
- Export only the clips a task needs, not the whole library.
- Keep downloads unmodified in the git-ignored `assets-src/mesh2motion/original/`; only converted
  files ship. Never overwrite a shipped file silently (the converter refuses without `--force`).
- Keep the one skeleton standard below; do not add a second one.
- Use the library's own animation names for provenance; the clip role comes from the action catalog.

## Skeleton standard

Since TASK-089 both bodies stand on one canonical skeleton without helper nodes: Kate's, with every helper
folded into its bone. It is what Mesh2Motion needs, so a rotation it exports is already the one the game
plays. The converter still accepts a rig with helpers (`helperOffsets`), and then expresses each rotation
under them. See [the skeleton](character-animation.md#the-skeleton-task-089).

## Export steps

1. `node scripts/prepare-mesh2motion-clips.mjs --make-rig /tmp/kate-rig.glb` writes the collapsed
   Kate rig (meshes kept so the preview shows a body).
2. Open <https://app.mesh2motion.org/retarget/> ("Use Your Rigged Model") and upload that GLB.
3. Press **Auto-Map**. All Mixamo bones map except the eyes; check the mapping list.
4. Pick only the needed animations from the library (the pilot used "Consume").
5. Export with bone naming **Mixamo**, format **GLB**, contents **Skeleton + Animations** (no mesh).
6. Move the download to `assets-src/mesh2motion/original/` under a descriptive name, and record its
   SHA-256 and byte size.

Known issue: uploading Remy as FBX and pressing Auto-Map froze the tab. The GLB route above works.

## Conversion

Add an entry to `MESH2MOTION_CLIPS` in the script (`source`, exported `animation` such as
`Consume_Item_RT`, Mesh2Motion `library` name, output file, and the clip role), then run:

```sh
node scripts/prepare-mesh2motion-clips.mjs            # writes apps/web/public/assets/models/animations/
node --test scripts/test-prepare-mesh2motion-clips.mjs
node scripts/verify-assets.mjs
```

Entries marked `compact` (the TASK-057 variant clips) also drop finger and end bones, reduce keys
within 0.5°, and store rotations as normalized int16, about 15 KB a clip instead of 140 KB. The
runtime holds the missing bones in the character's idle pose (`completeWithPose`). One-shot entries
drop the closing key that repeats the first frame.

The converter fails on meshes or unknown bones, keeps only the chosen animation's rotation channels
(the Hips translation is dropped, so there is no root motion), restores `mixamorig:` names, applies
the helper conversion when the rig has helpers, prunes unused data, and renames the clip to its role. Reruns are byte for
byte identical. A new clip also needs its manifest entry, notices row, and role in the action catalog.

## Verification

The first pilot conversion (the `Consume` bite), measured with forward kinematics that mirror the
runtime track mapping. These figures were not measured again after `eat.glb` moved to
`Consume_Item`, which is covered by a test that a hand reaches the mouth on Kate:

These were measured on the two old skeletons, before TASK-089:

| Check                                                     | Result                    |
| --------------------------------------------------------- | ------------------------- |
| `eat.glb` on runtime Kate vs the export on collapsed Kate | 0.0° bone direction error |
| `eat.glb` on Remy vs Kate                                 | 10.2° max, 6.7° mean      |
| Baseline: Mixamo `drink.glb` on Remy vs Kate              | 13.5° max, 7.0° mean      |
| Baseline: Mixamo `wave.glb` on Remy vs Kate               | 12.2° max, 6.8° mean      |
| Loop seam (first vs last frame)                           | 1.9° max                  |

The variant clips have loop seams of 0.6° at most. The eight files totalled 115 KB; six of them ship today. The running-game
check of TASK-057 is recorded in [its task record](../tasks/TASK-057.md).

## Limitations

- Neither Mesh2Motion nor Mixamo has a seated eating clip; the client composes one from the legs of
  `Sitting` and the upper body of `Eat`.
- No walk or run start and stop clips were found here. They are generated since TASK-089
  ([motion pipeline](../../scripts/motion/README.md)).
- `Idle_FoldArms`, `Idle_Listening`, `Idle_Talking` and `Greeting` stand with the feet far apart, so only
  their upper body is used. `Idle_Subtle` and `Idle_ShakeOff` were retired for the same reason.
- The library has one sleeping pose and no relaxed or casual sitting poses; those variants are
  runtime bone offsets, not authored clips.
- "Consume" (the 1.3 s bite first shipped) sticks the arm out sideways on these rigs, so `eat.glb`
  now holds "Consume_Item" from the same export: a 4.1 s hand-to-mouth motion with a 1.1° loop seam.
- `assets-src/mesh2motion/original/remy-consume-pilot.glb` is a compatibility test export on a
  collapsed Remy rig. It is kept for reference and not shipped; Kate is the reference rig.

## Related sources

- [Assets and licensing](assets-licensing.md): inventory row, hashes, and the per-entry record.
- `THIRD_PARTY_NOTICES.md`: the Mesh2Motion attribution.
- Mesh2Motion repository and license: <https://github.com/Mesh2Motion/mesh2motion-app>
- CC0 1.0 deed: <https://creativecommons.org/publicdomain/zero/1.0/>
