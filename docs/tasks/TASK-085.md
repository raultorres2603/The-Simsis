# TASK-085 — White pixels on clothes and hair

## Status

in-review

## Goal

Single white pixels no longer flicker on the hair, clothes and shoes of characters. Also, two loose ends of TASK-083.

## Spec

- [TASK-085](../specs/TASK-085-white-pixels.md), AC-01 to AC-06.

## What changed

- **Fixed:** 159 worn items with a cut-out texture left holes in the canvas, and the page behind it showed through. The cause was
  `alphaToCoverage`, not the textures. The avatar creator had the same fault.
- **Fixed:** the worker that draws the mat of leaves is closed also when it cannot download or draw it.
- **Added:** `scripts/perf/white-pixels.mjs`, which counts white pixels and holes, and tests for both faults.
- **Corrected:** the evidence of TASK-083 says on which commit each check was made.

No texture, model, dependency or limit changed.

## Verification

See [the evidence file](../reviews/TASK-085/evidence.md).

## Review and limitations

The author self-reviewed the diff. The coordinating agent reviewed the patch and raw benchmark data and verified the signed-in
avatar creator at desktop and mobile widths. No independent full review.

- **AC-05 is not met on High by the rule written beforehand:** p95 was outside in 4 of 15 repeats. The baseline against itself varied as
  much, the cost of a frame is the same, and samples of 30 s show no difference, so the change cannot be told from the noise.
- On High and Ultra the shadow of hair is a little fuller: it now has the shape of the hair that is drawn.
- On Low and in the avatar creator the edge of a cut-out inside a mesh is no longer softened. Its outline still is.

## Documentation impact

Required: yes. Updated the pages listed in section 14 of the spec.
