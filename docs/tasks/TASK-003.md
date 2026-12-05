# TASK-003 — Visual fidelity upgrade

## Status

implementing — the user approved resuming TASK-003 on 2026-12-05. Phase 3.1 is approved; Phases
3.2–3.5 and the character-selection extension are in progress on branch `animations-characters`.
TASK-004 is approved and its documentation system governs this work.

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

TASK-001 approved. TASK-004 approved. Specs:
`docs/specs/TASK-003-visual-upgrade.md` (parent) and
`docs/specs/TASK-003-character-selection.md` (Phase 3.3 extension). The user approved Remy and Kate
as selectable player avatars and approved `@react-three/postprocessing` for Phase 3.4.

## Spec

- `docs/specs/TASK-003-visual-upgrade.md` — READY, 40 acceptance criteria.
- `docs/specs/TASK-003-character-selection.md` — READY, 24 acceptance criteria; Phase 3.3
  appearance/runtime extension.

## Documentation impact

- Required: yes
- Spec section: `docs/specs/TASK-003-character-selection.md` §14 and
  `docs/specs/TASK-003-visual-upgrade.md` §5; TASK-004 §14 governance
- Docs updated/verified: `docs/game/characters.md`, `docs/game/systems.md`, `docs/game/hud.md`,
  `docs/game/art-bible.md`, `docs/game/controls.md`, `docs/game/README.md`,
  `docs/game/roadmap.md`, `docs/game/world.md`, `docs/technical/networking.md`,
  `docs/technical/rendering-performance.md`, `docs/technical/assets-licensing.md`,
  `docs/technical/architecture.md`, `docs/technical/testing.md`, `docs/technical/development.md`,
  `THIRD_PARTY_NOTICES.md`, `README.md` if the graphics description changes, and
  `docs/reviews/TASK-003/**` evidence. The Orchestrator owns this file.
- Evidence: pending implementation and review; final `npx pnpm docs:check` result will be recorded
  here.
- Reviewer result: pending

## Implementation

Phase 3.1 (asset pipeline) is implemented and approved. The user approved resuming the remaining
phases on 2026-12-05. Work is delegated in non-overlapping scopes:

- **Phase 3.2 — Scene rebuild:** PBR ground, HDR environment, enhanced lighting/buildings/vegetation,
  bench GLB, flower beds, and fountain/playground material upgrades.
- **Phase 3.3 — Character system:** optimized Remy/Kate GLBs, validated `characterModel` appearance
  field, `CharacterModel` runtime, idle/walk/run state machine, tinting, NPC/remote integration,
  LOD/count bounds, fallback, and Avatar panel/preview changes.
- **Phase 3.4 — Graphics settings:** `GraphicsConfig`, persisted Low/Medium/High/Ultra setting,
  Settings panel block, dynamic DPR/shadows/fog/texture/anisotropy/point-light switching, and the
  approved `@react-three/postprocessing` pipeline.
- **Phase 3.5 — Performance:** settings-aware character LOD/count, instancing/asset budgets,
  dev-only FPS counter, and measured evidence on the available hardware.

The raw Mixamo sources remain under `assets-src/mixamo/` on disk for preparation but are excluded
from Git (`git ls-files assets-src` is empty) and `.containerignore`; only optimized GLBs ship.

## Review

Phase 3.1 independent review: **APPROVED** — see `docs/reviews/TASK-003/phase-3.1-review.md`.
No Critical/High findings. Phase 3.1 follow-ups M1–M5 are being addressed or recorded as part of the
remaining phases where applicable.

Phases 3.2–3.5: implementation in progress; independent review pending.

## Verification

- Host: `npx pnpm docs:check`, `npx pnpm format:check`, `npx pnpm lint`, `npx pnpm typecheck`,
  `npx pnpm test`, `npx pnpm build`, and `npx pnpm check`.
- Assets: `node scripts/verify-assets.mjs`; GLB signatures, clips, required-extension allowlist,
  notices, size budget, and raw-source ignore.
- Characters: validation/palette/panel tests, animation/tint unit tests, browser check of Remy/Kate,
  idle/walk transitions, tinting, NPC/remote presets, fallback by blocking each GLB, and LOD/count.
- Graphics: both locales, each tier, persistence across reload, dynamic switching without room
  disconnect, reduced-motion behavior, and no page reload.
- Scene: desktop/mobile screenshots, no asset 404s, collider/world tests, and visual mood check.
- Container: `podman compose up --build -d`; web/API/game-server health; room join; GLB HTTP 200s;
  `podman compose --profile test run --rm check` and `smoke`.
- Performance: measured on the available hardware only; reference-GPU targets are not claimed
  without measurement.

Phase 3.1 evidence: `docs/reviews/TASK-003/phase-3.1-evidence.md`. Phase 3.2–3.5 evidence will be
written under `docs/reviews/TASK-003/`.

## Open questions / blockers

- Asset-preparation deviation (resolved during implementation): the optimized character GLBs keep
  float positions with WebP textures instead of `KHR_mesh_quantization`, because normalized
  quantized positions make `computeModelFit` read a 2-unit bind-pose box. The float files remain
  under the 5 MiB per-file and 15 MiB total budgets.
- 2K HDR tier: the existing 1K HDR is shipped; adding a 6.2 MiB 2K HDR would push the total near the
  15 MiB verifier budget. Phase 3.4 will use the 1K map unless the budget is explicitly raised.
- Raw Mixamo source history: the files are untracked from the current index and excluded from the
  container context, but 124 MB remains in prior commits. Removing it requires an unauthorized
  destructive history rewrite.
- Reference-GPU performance targets (Intel UHD 620, Iris Xe, GTX 1650, RTX 3060) remain unmeasured
  unless the available hardware matches. Record actual measurements and limitations.
- Character LOD/count and graphics-tier caps are implemented within the existing room and NPC
  bounds; no new protocol field or message is introduced.
