# TASK-003 — Visual fidelity upgrade

## Status

implementing (Phase 3.1 approved; Phase 3.2 pending documentation-system rollout)

## Goal

Raise the plaza from procedural primitives to stylized realism through a hybrid of free CC0/CC-BY
GLB assets and enhanced procedural geometry, with PBR materials, HDR lighting, Mixamo-style rigged
characters, optional post-processing, and configurable Low/Medium/High/Ultra graphics settings.

## Scope

- Asset pipeline, licensing, attribution, and optimized loaders.
- Scene rebuild with PBR materials and detailed assets where suitable CC0 assets exist.
- Rigged animated humanoid character system with idle/walk/run animation.
- HDR environment lighting and enhanced shadows.
- Post-processing and four-tier graphics settings UI.
- Performance profiling, LOD, instancing, and texture memory budgets.

## Out of scope

- Game logic, server authority, networking protocol, HUD behavior, i18n copy, database, and
  container changes except where the spec explicitly allows settings UI and docs.
- New avatar customization fields, interiors, furniture, weather, audio, or mobile controls.
- Paid assets, commissioned art, deployment, or CDN changes.

## Constraints

- Zero cost, no payment card.
- All assets CC0/CC-BY with attribution, or clearly licensed Mixamo-free assets. No asset rips.
- Server authority and existing protocol v1 unchanged.
- No per-frame React state for world positions.
- Target 30fps at Medium on integrated GPUs; 60fps at High/Ultra on discrete GPUs where possible.
- Preserve existing colliders, coordinates, UI, and store contracts except the approved graphics
  settings field.
- User approved `@react-three/postprocessing` (MIT) for Phase 3.4.

## Dependencies

TASK-001 approved. Spec: `docs/specs/TASK-003-visual-upgrade.md`.

## Spec

- `docs/specs/TASK-003-visual-upgrade.md` — READY, 40 acceptance criteria.

## Implementation

Phase 3.1 (asset pipeline) is implemented and awaiting independent review:

- 6 CC0 assets, 4.53 MiB: Quaternius humanoid (idle/walk clips), Quaternius bench, Poly Haven
  grass PBR set, Poly Haven 1K late-afternoon HDRI.
- `apps/web/src/game/loaders/**`, dev-only `?assetProbe=1` probe, asset manifest, attribution,
  verification script, tests, build/container inclusion evidence.
- Mixamo was not used because it requires an Adobe login. The shipped CC0 humanoid is a plain
  low-poly mannequin; it passes the pipeline test but is not the final realistic character target.
  A better character source or user-provided Mixamo GLB is required before Phase 3.3.

Phases 3.2–3.5 follow in order after review.

## Review

Phase 3.1 independent review: **APPROVED** — see `docs/reviews/TASK-003/phase-3.1-review.md`.
No Critical/High findings. Medium follow-ups must be closed before Phase 3.2: suspense cache
disposal (M1), task-record formatting/evidence (M4), phase-aware asset budgets and manifest tests
(M5), and CC0/QAL provenance notes or replacement (M2). The current humanoid is not acceptable as
the final avatar (M3).

## Verification

Per phase: web typecheck/test/build, asset probe visual check, no 404s, attribution check, and
performance checks. Container build check after asset intake to confirm assets are baked into the
image.

Phase 3.1 evidence: `docs/reviews/TASK-003/phase-3.1-evidence.md`. Probe and no-regression screenshots
are in `docs/reviews/TASK-003/`.

## Open questions / blockers

- Mixamo asset decision (resolved 2026-12-05): the user provided Remy (male) and Kate (female)
  characters and gender-specific locomotion plus common gestures under `assets-src/mixamo/`.
  Detailed inventory and transition recommendations:
  `docs/reviews/TASK-003/mixamo-assets-review.md`.
- Character selection decision (resolved 2026-12-05): both Remy and Kate are selectable player
  avatars. This requires a validated `characterModel` field (`remy` | `kate`) in the appearance
  contract, matching male/female animation sets, and an updated Avatar panel. Detailed customization
  scope must be specified and approved before Phase 3.3.
- Current asset limits for customization: each Mixamo character has one native hair mesh and one
  outfit mesh. Skin/hair/top/bottom/shoe colors can be tinted from the existing palettes; additional
  hairstyles, outfits, face shapes, and accessories need more authored/CC0 assets or more character
  presets. Faces have no blendshapes.
- Extra animations recommended before Phase 3.3: Sitting Down, Standing Up, and Waving (essential);
  Talking/Listening, Dancing/Clapping, and Jump Start/Landing are optional. Swimming is deferred until
  water interaction exists.
- Raw Mixamo source files stay in `assets-src/` and must be excluded from Git and the container build
  context; only optimized GLBs and attribution ship.
- Git LFS decision deferred until the asset directory approaches the repository size limit.
