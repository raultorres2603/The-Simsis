# TASK-075 — 30 FPS cap

## Status

in-review

## Scope

The 3D scene draws at most 30 frames per second, as specified in [TASK-075](../specs/TASK-075-frame-rate-cap.md).

## What changed

- **Added:** the cap, in the world and in the character creator; `?fpsCap=0` for benchmarks.
- **Changed:** adaptive quality aims at 30 FPS on every preset; High renders the water reflection on every frame; position
  messages keep the remainder of their timer.
- **Removed:** the 60 FPS goal of Low, High and Ultra.

## Evidence

See [the evidence file](../reviews/TASK-075/evidence.md).

## Review and limitations

Self-reviewed by the author against the diff. No independent review.

## Documentation impact

Required: yes. Updated the pages listed in section 14 of the spec.
