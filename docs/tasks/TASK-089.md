# TASK-089 — Character fidelity: gaits, feet, faces and one skeleton

## Status

in-review

## Scope

What the owner asked for on 2026-12-28: people who look and move more like people, with motion generated offline.
Specified in [TASK-089](../specs/TASK-089-character-fidelity.md).

## What changed

- **Added:** 19 walking, jogging, running, starting, stopping and turning clips generated with NVIDIA Kimodo; eight standing and
  conversation motions from Mixamo; a gait controller; an inertial blend between motions; planted feet, slopes and steps; twist and
  eye joints; faces with 19 shapes, teeth and a tongue that blink, look, talk, bite and chew; beards that follow the mouth; the
  scripts that make all of it; measures of sliding feet; [ADR-0008](../adr/ADR-0008-generated-motion-and-one-skeleton.md).
- **Changed:** both bodies stand on one skeleton, and every clip is stored on it; the meshes of a character share one skeleton; the
  player's normal pace is a jog, as 3.4 m/s is for people; four standing clips lend only their upper body.
- **Removed:** the four old gait clips, two idles that stood like a fighter, the helper nodes of the skeletons, and the code that
  stretched a slow walk over a fast one.

## Evidence

See [the evidence file](../reviews/TASK-089/evidence.md).

## Review and limitations

Self-reviewed; no independent review was made. Known limits are at the end of the evidence file.

## Documentation impact

As listed in section 14 of the specification.
