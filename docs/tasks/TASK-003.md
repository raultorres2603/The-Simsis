# TASK-003 — Visual fidelity upgrade

## Status

implementing (Phase 3.1)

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

Phase 3.1 (asset pipeline) delegated to the Implementer. Phases 3.2–3.5 follow in order after each
phase is verified.

## Review

Pending. Independent review after the implementation phases.

## Verification

Per phase: web typecheck/test/build, asset probe visual check, no 404s, attribution check, and
performance checks. Container build check after asset intake to confirm assets are baked into the
image.

## Open questions / blockers

- Mixamo requires an Adobe account/login that the agents do not have. Phase 3.1 will source a
  clearly licensed CC0 animated humanoid as the initial character asset and document the swap path
  for user-provided Mixamo assets. Do not use unlicensed Mixamo rips.
- Git LFS decision deferred until the asset directory approaches the repository size limit.
