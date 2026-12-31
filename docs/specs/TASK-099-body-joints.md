# TASK-099 — Body proportions and joint motion

## 1. Problem

On 686aae2 the male shoulder is 6.8 cm below the start of the clavicle in the skin bind pose and 9.1 cm below it in the skeleton rest pose. These are different frames. The elevated hand pole points out and back; collar assistance depends on reach. House actions use procedural contacts, unlike gait.

## 2. Goal

Keep the two adult silhouettes and put the rotation centres inside their anatomical landmarks. Reach comfortably or stop short.

## 3. Exclusions

No new motion sources, action sequencing, gameplay, network or wardrobe IDs. Only the owner-approved male proportions adjustment and its derivatives may change mesh shape.

## 4. Measurement

Project the skin and inverse bind landmarks together from front, side and above. Inspect shoulder, elbow, wrist, knuckles, hip, knee, ankle, neck and head. Check lengths on each side, not just averages.

## 5. Acceptance scenarios

Given a bent arm raised to the hair, the shoulder rises and retracts slightly and the elbow leads. Given a low or crossed reach, the elbow hangs or crosses in front without switching sides. Given an impossible target, trunk or weight help precedes limited reach.

## 6. Asset design

Correct measured pivots before the canonical solve. Preserve joint order, mesh topology, face target names and garment indices. Inspect shoulder, armpit, elbow, hip and knee weights and regenerate affected derivatives together.

## 7. Runtime design

Use the existing arm, work and leg layers. Separate swing and axial rotation. After 30° of elevation allocate about one third of further elevation to the shoulder girdle, accounting for the single collar bone. Carry bend direction through singularities and reset on release.

## 8. Compatibility

No migration. Cancel, early completion and disconnect must restore the dressed pose. Test both bodies and all existing contacts.

## 9. Proportions

Use [de Leva (1996)](https://pubmed.ncbi.nlm.nih.gov/8872282/) reference values supplied by the owner (16.2% male, 15.9% female). Allow one percentage point of stature (1.6–1.7 cm for individual variation and landmark placement), but require the upper arm to exceed the forearm. Do not infer a shoulder width standard from this paper.

## 10. Verification

Run `node --test scripts/test-canonical-rig.mjs`, both-body all-action limit, bend continuity and hand intrusion tests, existing contacts, `npx pnpm docs:check`, `npx pnpm check` and committed `npx pnpm security:scan`. Inspect desktop and mobile before/after, dressed and TASK-094 covered, at rest, arms high, forward, crossed, on head, crouching and sitting. Check every garment at rest and overhead.

## 11. Performance

WebGL and WebGPU, Low through Ultra. Interleave three matched signed-in unblurred runs per tier at 1280×720 DPR 1 after 10 s warm-up. Require 30 fps target, at most 5% FPS loss and 1.5 ms added mean, p50 and p95 in every pair.

## 12. Rollout

Ship assets and solver together only after review. Revert together if contacts or wardrobe regress.

## 13. Owner confirmation

Proposed degrees: shoulder elevation 160, extension 50, external/internal twist 80/70; elbow 5–145; wrist flexion/extension 70 each, deviations 20/30; hip flexion/extension/abduction 115/20/40; knee 0–140; shared neck/head yaw ±70. Proposed extra CPU ≤0.1 ms per character; new action clips lazy and <3 MB total (none planned here).

Values chosen during the work, also to be confirmed:

| Value                                           | Chosen                                                                   | Why                                                                             |
| ----------------------------------------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------- |
| Most lift of the collarbone                     | 0.45 rad (26°)                                                           | 0.24 stopped short of the 1:2 rhythm at 98° of elevation and pinched the armpit |
| Skin that the upper arm may own                 | grows from 22 % of its length before the shoulder joint to 22 % after it | the arm tore necklines and collars when it rose; the collarbone takes the rest  |
| Step of an arm bone                             | 26° in a frame                                                           | a far posture is reached in a few frames and never in one                       |
| Turn of an elbow round its limb                 | 35° in a frame                                                           | no jump to the other side                                                       |
| Weight kept while an arm comes back to the clip | 6 %, for 0.5 s at most                                                   | letting go before it was there threw the hand 20 cm                             |
| Elbow in the finished posture                   | 0–145°                                                                   | the 5° are for reaches; the recorded clips let an arm hang almost straight      |

### Mesh decision — owner approved Remy 0.75 and Kate 1

[Silhouettes](../reviews/TASK-099/proportions.png) at one scale, from Blender 4.5.18 + MPFB `MH_ONLY=body` runs on temporary catalog copies varying only `proportions`. The 1.0 raw buffers matched the local TASK-062 originals byte for byte. These are front projections of bind triangles, not dressed runtime poses. Remy's upper body narrows but wrist to middle knuckle stays 11.2 cm. Kate's increases from 8.7 to 9.2 cm. The owner approved the middle male silhouette and the original female one.

[Original](../reviews/TASK-099/before.png) and [candidate](../reviews/TASK-099/after.png) joint maps: the elbow, wrist, leg and head landmarks remain inside the projected skin. The shoulder moves up and inward. [Remy at 960×740](../reviews/TASK-099/remy.jpeg) still looks broad with large hands; [Kate at 390×844](../reviews/TASK-099/kate.jpeg) has a narrower upper body. Both are dressed WebGL character probes, not a wardrobe or motion sign-off. Local auth refresh on port 31886 refused connections but the probe rendered. These are pre-approval probes.

After approval: [new joint maps](../reviews/TASK-099/approved.png), [Remy desktop](../reviews/TASK-099/remy-approved.jpeg) and [Kate mobile](../reviews/TASK-099/kate-approved.jpeg). The dressed WebGL stills show a narrower male shoulder line and intact default outfits. WebGPU lost the device (`VK_ERROR_OUT_OF_DEVICE_MEMORY`) before rendering Kate. That was the start of the browser with forced Vulkan on the NVIDIA GPU, and it happens on `main` too. The full checks came later: see the [evidence](../reviews/TASK-099/evidence.md).

## 14. Documentation impact

- Documentation required: yes, including `scripts/makehuman/README.md` for the preview workflow.
- Engineering Manual: `docs/technical/character-animation.md` and `docs/technical/assets-licensing.md` for limitations and provenance.
- Game Codex: none; no gameplay or player controls change.
