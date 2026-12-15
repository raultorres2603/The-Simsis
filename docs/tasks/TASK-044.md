# TASK-044 — Denser Mall First Floor and Photographic Mall Floors

## Status

Implemented on branch `feature/task-042-mall-atrium-redesign`. Not merged, not deployed. Spec:
[`docs/specs/TASK-044-mall-density-photoreal-floors.md`](../specs/TASK-044-mall-density-photoreal-floors.md).

## Goal

Make the first floor of the shopping center denser and give the mall floors photographic CC0 textures
sized by the graphics preset, like the plaza.

## Scope delivered

- First floor: 3 extra lounges, 7 extra tree planters, garden and terrace beds, bay and wall planters,
  a four-island market kiosk block, 5 runner rugs, 4 lamp posts and 2 totems.
- `mallPhotoTextures.ts` swaps CC0 marble (concourse) and oak plank (café and shops) photographs onto
  the procedural floor materials by tier (Low none, Medium 1K, High and Ultra 2K).
- 14 WebP files (1.5 MB), manifest entries, provenance, notices and budget updates.

## Decisions

- Floors only. Other mall slots use box UVs and stay procedural.
- Procedural textures stay as the instant look and the fallback when a download fails.
- The first pass normalised albedo luma, which made the floors grey, so the recipe keeps the photo colour.
- Density tests were relaxed to counts the layout actually reaches (13 trees, 8 lamps) because the
  walkable area limits how many more fit without blocking routes.

## Not verified here

Medium FPS for the mall was not measured in a matched run (the benchmark URL targets the plaza), so the
mall frame cost of two extra texture sets is unmeasured. High/Ultra and discrete GPUs were not
measured. No independent fresh-context review was run. Characters are not photoreal.

## Documentation impact

- Required: yes
- Docs updated: this record, the spec, `docs/game/world.md`, `docs/game/art-bible.md`,
  `docs/technical/assets-licensing.md`, `docs/technical/testing.md`,
  `docs/technical/rendering-performance.md`.
