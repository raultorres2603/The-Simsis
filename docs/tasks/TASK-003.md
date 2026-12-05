# TASK-003 — Visual fidelity upgrade

## Status

approved — the user approved resuming TASK-003 on 2026-12-05. Phase 3.1 is approved; Phases 3.2–3.5
and the character-selection extension are implemented, documented, and independently approved on
branch `animations-characters`. TASK-004 is approved and its documentation system governs this work.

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
  `docs/game/roadmap.md`, `docs/game/world.md`, `docs/game/vision.md`,
  `docs/technical/networking.md`, `docs/technical/rendering-performance.md`,
  `docs/technical/assets-licensing.md`,
  `docs/technical/architecture.md`, `docs/technical/testing.md`, `docs/technical/development.md`,
  `THIRD_PARTY_NOTICES.md`, `README.md`, and the new
  `docs/reviews/TASK-003/{phase-3.2,character-selection,phase-3.4,phase-3.5}-evidence.md` records
  with 1440×900/390×844 screenshots. The Orchestrator owns this file.
- Evidence: `npx pnpm docs:check` → `docs:check: OK (56 docs, 505 internal links, 8 external links
skipped, 0 warnings)`; `npx pnpm format:check` → exit 0; `npx pnpm check` → exit 0;
  `node scripts/verify-assets.mjs` → 14 files / 10.35 MiB; container `check` → exit 0 (uncached);
  `podman compose --profile test run --rm smoke` → exit 0. Evidence screenshots are linked from the
  four review records.
- Reviewer result: approved (2026-12-05)

## Implementation

Phase 3.1 (asset pipeline) is implemented and approved. The user approved resuming the remaining
phases on 2026-12-05. Work is delegated in non-overlapping scopes:

- **Phase 3.2 — Scene rebuild:** implemented. PBR grass with a `#b4f0c4` tint, procedural pavement
  albedo/normal/roughness, paved connectors, `Environment` HDRI (`environmentIntensity` 0.6),
  enhanced PBR-style café/residence/house surfaces, instanced flower beds and 160 grass tufts,
  richer cherry/shade trees, bench.glb placement, and fountain/playground material upgrades.
  Colliders, coordinates, camera, spawn marker, and movement are unchanged. `node
scripts/verify-assets.mjs` → 14 files / 10.35 MiB; world tests pass.
- **Phase 3.3 — Character system:** implemented. Required `characterModel` field, validation
  default, persistence migration, Avatar selector/note, rigged Remy/Kate runtimes, separate idle
  clips, rotation-only retargeting, Idle/Walk/Run mixer with 0.2s crossfade, per-mesh tinting,
  NPC/remote/local integration, base 18/30 LOD with hysteresis (superseded by the tier config in
  Phase 3.5), 9-remote cap, procedural fallback, and eight optimized character/animation GLBs. The character GLBs' embedded clip is a seated pose; idle
  comes from `remy-idle.glb` / `kate-idle.glb`. This supersedes the character spec's six-GLB
  AC-17/TS-11 wording; the two idle files were required for a correct standing idle and are
  documented as an approved implementation deviation. Asset hashes: Remy `ff409c5b…`, Kate `58eb82a5…`,
  Remy Idle `9fd4ef15…`, Kate Idle `ddde807d…`, Remy Walk `4a9311ae…`, Remy Run `e242a361…`, Kate
  Walk `ebd7e435…`, Kate Run `26b58e77…`.
- **Phase 3.4 — Graphics settings:** implemented. `GraphicsConfig` (frozen per-tier table),
  persisted `graphics` setting with hardware-concurrency default, Settings panel graphics block,
  dynamic DPR/shadows/fog/anisotropy/pavement resolution/point-light switching, ACES tone mapping,
  and the approved `@react-three/postprocessing` pipeline (Bloom/SSAO/Vignette per config).
  Browser evidence: tier switches kept `navigationCount` at 1, the room WebSocket open, DPR changed
  1.0/1.5/1.75/1.75, labels worked in both locales, and the setting persisted after reload. The
  effects pipeline follows the config table: Medium Bloom+SSAO low, High Bloom+SSAO medium+Vignette
  subtle, Ultra Bloom+SSAO high+Vignette medium, Low none. The 2K HDRI is not shipped; all tiers use
  the existing 1K map. `npx pnpm check` → exit 0; new
  `@react-three/postprocessing@^3.2.2` + peer `postprocessing@^6.39.6` lock entries; bundle delta
  measured by the Implementer at +148.5 kB raw / +47.0 kB gzip.
- **Phase 3.5 — Performance:** implemented. Character LOD and count now follow the tier config:
  Low capsule-only, Medium/High [20, 35], Ultra [25, 45], with hysteresis and the tier cap applied
  to the nearest `cap - 1` NPC/remote candidates; cap-excluded characters are not rendered.
  Added the dev-only `?debugFps=1` overlay (smoothed FPS + draw calls, no per-frame React state) and
  verified production exclusion. SwiftShader measurements (Low ~7.8 fps, Medium ~4.3 fps)
  are instrumentation-only and are not target-hardware evidence. A pre-existing drei `Html`
  StrictMode dev warning remains; it is proven independent of the TASK-003 changes.

### Approved implementation deviations

- **Idle source / eight GLBs.** The embedded character clip is a seated pose, so separate
  `remy-idle.glb` and `kate-idle.glb` files ship. This supersedes the character spec's six-GLB
  AC-17/TS-11 wording; the total is eight. The deviation is recorded here rather than rewriting the
  approved spec.
- **Grass texture resolution.** All tiers load the 1K grass set; only the procedural pavement follows
  `textureScale`. The parent AC-06 ideal of per-tier grass resolution is a documented partial
  deviation, accepted to keep the 15 MiB asset budget.
- **HDRI tier.** The 2K HDRI is not shipped; High/Ultra keep the 2k config label but load the 1K map
  at `0.6` environment intensity. Medium uses `0.55`; Low disables the HDRI.

The raw Mixamo sources remain under `assets-src/mixamo/` on disk for preparation but are excluded
from Git (`git ls-files assets-src` is empty) and `.containerignore`; only optimized GLBs ship.

## Review

Phase 3.1 independent review: **APPROVED** — see `docs/reviews/TASK-003/phase-3.1-review.md`.
No Critical/High findings. Phase 3.1 follow-ups M1–M5 are being addressed or recorded as part of the
remaining phases where applicable.

Phases 3.2–3.5 and the character-selection extension: **APPROVED** by independent review (2026-12-05).
No Critical, High, or Medium findings remain. The reviewer confirmed the contract/validation,
character runtime, scene, graphics tiers, docs accuracy, raw-asset boundary, protocol v1, and gates.
Non-blocking notes: reference-GPU FPS/memory unmeasured; 2K HDRI not shipped; Ultra `pcss` falls back
to PCF; flower/bench/lamp counts differ from the softer target ranges; `settings.graphics.applied`
is unused; the pre-existing drei `Html` StrictMode dev warning remains; raw FBX remains in prior Git
history; first-load graphics detection uses hardware concurrency only.

## Verification

- Host: `npx pnpm docs:check`, `npx pnpm format:check`, `npx pnpm lint`, `npx pnpm typecheck`,
  `npx pnpm test`, `npx pnpm build`, and `npx pnpm check`.
- Assets: `node scripts/verify-assets.mjs`; GLB signatures, clips, required-extension allowlist,
  notices, size budget, and raw-source ignore.
- Characters: validation/palette/panel tests, animation/tint unit tests, browser check of Remy/Kate,
  idle/walk transitions, tinting, NPC/remote presets, fallback by blocking each GLB, and LOD/count.
- Graphics: both locales, each tier, persistence across reload, dynamic switching without room
  disconnect, reduced-motion behavior, and no page reload. Phase 3.4 evidence: `npx pnpm check` →
  exit 0; `navigationCount` stayed 1 across Low→Medium→High→Ultra; both room sockets stayed open;
  DPR measured 1.0/1.5/1.75/1.75 at deviceScaleFactor 2; Ultra persisted after reload; no console
  errors after the shadow-map warning fix; screenshots captured for all four tiers.
- Scene: desktop/mobile screenshots, no asset 404s, collider/world tests, and visual mood check.
  Phase 3.2 evidence: `npx pnpm check` → exit 0; `npx pnpm --filter @the-simsis/game-config exec
vitest run src/world.test.ts` → 3 passed; `npx pnpm build` → 3/3; screenshots captured by the
  Orchestrator at 1440×900.
- Characters: Phase 3.3 evidence: game-config 17 tests, validation 9 tests, web 42 tests (final
  suite), `npx pnpm check` → exit 0, asset verifier 14 files / 10.35 MiB, and browser verification of
  standing idle, walking, and Kate selection at 1440×900.
- Phase 3.1 M1: per-path `useGLTF.clear`/`useTexture.clear` disposal with a regression test in
  `apps/web/src/game/loaders/assetCache.test.ts`; `npx pnpm check` → exit 0.
- Container: `podman compose up --build -d`; web/API/game-server health; room join; GLB HTTP 200s;
  `podman compose --profile test run --rm check` and `smoke`.
- Performance: measured on the available hardware only; reference-GPU targets are not claimed
  without measurement. Phase 3.5 evidence: `npx pnpm check` → exit 0; Low cap rendered 4 NPCs /
  2 bubbles, Medium all 5 NPCs / 3 bubbles; production `?debugFps=1` produced no overlay;
  SwiftShader-only FPS/draw-call values are recorded as non-representative. `_cacheIndex` /
  `AnimationMixer` StrictMode errors are fixed; the Phase 3.1 M1 per-path cache clear is fixed with a
  regression test (web 42 tests); only the pre-existing drei `Html` dev warning remains.

Phase 3.1 evidence: `docs/reviews/TASK-003/phase-3.1-evidence.md`. Phase 3.2–3.5 and
character-selection evidence: `docs/reviews/TASK-003/phase-3.2-evidence.md`,
`character-selection-evidence.md`, `phase-3.4-evidence.md`, and `phase-3.5-evidence.md`.

## Open questions / blockers

- Asset-preparation deviation (resolved during implementation): the optimized character GLBs keep
  float positions with WebP textures instead of `KHR_mesh_quantization`, because normalized
  quantized positions make `computeModelFit` read a 2-unit bind-pose box. The float files remain
  under the 5 MiB per-file and 15 MiB total budgets.
- 2K HDR tier: the existing 1K HDR is shipped; adding a 6.2 MiB 2K HDR would push the total near the
  15 MiB verifier budget. Phase 3.4 uses the 1K map for all tiers unless the budget is explicitly
  raised.
- Raw Mixamo source history: the files are untracked from the current index and excluded from the
  container context, but 124 MB remains in prior commits. Removing it requires an unauthorized
  destructive history rewrite.
- Reference-GPU performance targets (Intel UHD 620, Iris Xe, GTX 1650, RTX 3060) remain unmeasured
  unless the available hardware matches. Record actual measurements and limitations.
- Character LOD/count and graphics-tier caps are implemented within the existing room and NPC
  bounds; no new protocol field or message is introduced.
