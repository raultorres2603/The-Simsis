# ADR-0008 — Motion generated offline, and one skeleton for both bodies

> **Status:** accepted
> **Date:** 2026-12-28
> **Owner:** product
> **Last reviewed:** 2026-12-28
> **Source of truth:** `scripts/motion/README.md`, `docs/technical/character-animation.md`
> **Related spec:** `docs/specs/TASK-089-character-fidelity.md`
> **Related code:** `scripts/motion/`, `scripts/makehuman/`, `apps/web/src/game/scene/motion/`
> **Deciders:** User (asked for Kimodo, Blender and MPFB in TASK-089)
> **Supersedes:** none
> **Superseded by:** none

## Context

The walking clip was recorded at about 1.5 m/s and the game moves people at 3.4 m/s, so planted feet slid at
1.3 m/s. There were no clips for starting, stopping or turning, and neither Mixamo nor Mesh2Motion has any
that fit. The two bodies stood on two Mixamo skeletons with up to three helper nodes for each joint and rest
rotations up to 22° apart, so a clip made for one bent the other. The faces did not move at all.

## Decision

1. **NVIDIA Kimodo-SOMA-RP-v1.2 is an approved source of motion, offline only.** It runs on a developer's
   GPU. The game, its build, CI and containers never load the model or contact anybody. Only the clips made
   from its output ship. Registry class: `per-asset-verified`.
2. **It is driven by paths, without text.** Its text encoder needs `meta-llama/Meta-Llama-3-8B-Instruct`,
   which its owner gives only to accounts that were approved. Kimodo defines the empty prompt as zeroed text
   features, so `generate.py` passes zeros and directs the motion with root paths and headings. No copy of
   the gated weights from somewhere else is used.
3. **Both bodies stand on one canonical skeleton**: the woman's, with its helper nodes folded into the
   bones, plus eye and twist joints at the end of the list. The order of the older joints is kept, because
   every garment file refers to them by number.
4. **Clips are local rotations on that skeleton**, plus the sway of the hips as a share of their height. The
   path over the floor is taken out and kept in a table; the game alone moves people.
5. **Mixamo and Mesh2Motion stay** as sources of the other actions.

## Consequences

- A clip means the same on both bodies, and characters have 71 nodes instead of 129 and 217.
- Actions that only words can describe (cooking, talking) cannot be generated until the owner's account has
  access to Llama 3 and accepts its licence. Until then they come from Mixamo or from inverse kinematics.
- The NVIDIA Open Model License was read on 2026-12-28: commercial use is allowed and NVIDIA claims no
  ownership of outputs. The licence has to be read again before another checkpoint is used.
- Rigify was considered as an authoring rig and left out: nothing is posed by hand, so a control rig would
  add a conversion without a use.
- Full motion matching was left out: the set has 19 clips. A search over the few clips that make sense at a
  moment (`matchFeet`) gives the same result for far less data.

## Alternatives considered

| Alternative                                     | Why not                                                                                              |
| ----------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| An ungated copy of Llama 3 from another account | It would go around a control of the owner of the model.                                              |
| Playing the walking clip faster                 | 3.4 m/s needs more than twice the cadence of a walk. People jog at that speed.                       |
| Changing the speed of the game                  | It is a rule of the game that the server checks, not a defect of the animation.                      |
| New bodies on a new rig                         | The 600 garment files were fitted to these ones, and the downloads they came from are not kept here. |
| A clip for turning around at speed              | The body has to go half a metre past the place the server gives it, which puts it through walls.     |

## Related sources

- [Motion pipeline](../../scripts/motion/README.md)
- [Asset registry](../technical/assets-licensing.md#approved-asset-source-registry)
- [ADR-0006](ADR-0006-asset-source-registry.md)
- Kimodo: <https://github.com/nv-tlabs/kimodo>, <https://huggingface.co/nvidia/Kimodo-SOMA-RP-v1.2>
