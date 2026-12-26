# TASK-083 — Photorealistic rendering enhancement

## Status

in-review

## Scope

The audit of the Three.js pipeline that the owner asked for, and the improvements that came out of it, as specified in
[TASK-083](../specs/TASK-083-photoreal-rendering.md).

## What changed

- **Added:** leaves on every hedge, shrub and crown; clear water with a lit bottom; contact shadows from the depth of the picture;
  smooth edges on Medium and above; light that goes a little into skin and leaves; haze outdoors; `--gpu-cost` in the benchmark.
- **Changed:** the sun comes from the left and is the only one; garden beds have the grass of the plaza; windows reflect the sky by
  day; polished floors are satin; only what shines by itself glows.
- **Removed:** the second render of the scene that the old ambient occlusion needed, and the sun inside the sky photograph.

## Evidence

See [the evidence file](../reviews/TASK-083/evidence.md).

## Review and limitations

Self-reviewed by the author against the diff. No independent review.

- Characters are still stylized: only the edge of the shade on their skin changed, and its tone, which is warmer.
- The light has one hour of the day. There is no weather.
- Caustics and refraction are worked out for flat bottoms. Nothing under the water of the pools is drawn, as before.

## Documentation impact

Required: yes. Updated the pages listed in section 14 of the spec.
