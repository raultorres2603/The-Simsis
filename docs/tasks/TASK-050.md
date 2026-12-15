# TASK-050 — Cheaper Ambient Occlusion and Lighting Tuning

## Status

Planned.

## Goal

SSAO is the largest single cost on integrated GPUs (High mall 17.3 → 27.4 FPS without it). Make it
cheaper so fewer players lose it:

- Half-resolution SSAO (`resolutionScale`, depth downsampling) and fewer samples at Medium and High.
- Check the composer MSAA cost: turning the whole composer off is slower than turning only SSAO off.
- Tune sun, sky light and shadow cascades for the isometric camera, and review PBR roughness and
  metalness ranges against `docs/art-direction.md` (read-only without approval).

## Documentation impact

- Required: yes
- Docs updated/verified: `docs/technical/rendering-performance.md`.
- Reviewer result: pending.
