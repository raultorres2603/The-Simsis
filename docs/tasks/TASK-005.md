# TASK-005 — Performance optimization

## Status

approved with measured deviation — independent review 2026-12-05; benchmark executed on the
reference laptop 2026-12-07. Code ACs (AC-10–AC-22, AC-24–AC-28) PASS. Measured: AC-01/05/06/09 PASS;
AC-04/07/08 measured and FAIL on the p95 tail only (averages, p50 and max pass); AC-02/03/23 remain
BLOCKED (pre-change baseline rebuild, ablation edits, screenshots). The `bench:fps` harness itself
had a blocking bug (Node 24 global `WebSocket` used with the `ws` package API) plus a Chromium
discovery gap and a racy settings seed; all fixed on 2026-12-07. Follow-up opened to reach the p95
targets via the spec §4.10 fallback ladder.

## Review

**APPROVED** by independent reviewer on 2026-12-05. All blocking Medium findings (CSS class placement, format:check) resolved and verified. 63 web tests + 17 game-config + 9 validation = 89 tests pass. No Critical or High findings remain.

Final acceptance criteria:

- AC-01: PASS (benchmark harness)
- AC-02–AC-09: BLOCKED (require Chromium/GPU) — superseded for AC-04–AC-09 by the 2026-12-07
  measured runs; AC-02/AC-03 remain blocked.
- AC-10–AC-22: PASS
- AC-23: BLOCKED (screenshots)
- AC-24–AC-28: PASS

Low-severity notes documented in evidence.

## Goal

Make the plaza render smoothly on the available hardware without removing the approved visual
direction or feature set. Baseline at 1440×900 DPR 2: the Intel Raptor Lake-S UHD iGPU measures
about 60 fps at Low, 14.5 fps at Medium, 8.9 fps at High, and 9.3 fps at Ultra; the RTX 5070 Laptop
GPU holds 60 fps (vsync-capped) on every tier. Optimize the integrated-GPU path and tier policy,
then verify with repeatable measurements. The browser is currently using the Intel adapter under
headless ANGLE; the app cannot force a physical GPU from WebGL, so the adapter preference will be a
`powerPreference` request plus detected-adapter UI, not a guarantee.

## Scope

- Measure the actual frame-time/fps profile per graphics tier at DPR 1 and DPR 2 on the available
  Intel iGPU and NVIDIA RTX 5070 Mobile using `scripts/benchmark-fps.mjs`.
- Reduce post-processing cost (`multisampling` 4 → 0 on Medium/High/Ultra), SSAO samples, shadow-map
  sizes/types, point-light shadow casters, DPR caps, anisotropy, and character LOD distances.
- Make the default tier appropriate for high-DPI/integrated hardware while keeping manual overrides.
- Add a `GraphicsAdapterPreference` (`auto`/`discrete`/`integrated`) that maps to the WebGL
  `powerPreference` hint, detects and displays the actual renderer, and remounts the Canvas on
  change; persistence in `the-simsis-preferences`. Default tier heuristic stays on
  `navigator.hardwareConcurrency` (no renderer-string auto-tier switch).
- Add a zero-dependency `bench:fps` script and document a repeatable benchmark.
- Preserve the approved visual direction, colliders/world, protocol v1, store contract, i18n,
  accessibility, and zero-cost boundary.

## Out of scope

- Animation triggers/emotes (TASK-006).
- New paid services, dependencies, CDNs, or stack changes.
- Removing approved features solely to hit a number; any trade-offs must be explicit and measured.
- Claiming reference-GPU results that were not measured.
- Geometry batching/instancing, adaptive DPR/frame governors, decimated character assets, or
  changing the character LOD count cap (all excluded by the spec after baseline analysis).

## Constraints

- Zero cost, no payment card, no paid service or trial.
- No new runtime dependency (the benchmark uses a Chromium CDP script).
- Server authority, protocol v1, and the existing store contract remain unchanged.
- No per-frame React state for world positions, animation, or FPS.
- Keep the isometric scene readable at the default zoom and preserve the approved PBR/HDRI look.
- The adapter preference cannot enumerate or force a physical GPU; the spec documents the
  browser/OS override risk.

## Dependencies

TASK-001 approved. TASK-003 approved. TASK-004 documentation governance approved. TASK-005 uses
the current `animations-characters` branch and the existing Compose stack.

## Spec

- `docs/specs/TASK-005-performance-optimization.md` — READY, 28 acceptance criteria (AC-01–AC-28).
- Key plan: MSAA 0, SSAO samples reduced, shadow maps 2048 (Ultra 4096→2048),
  `pcss→pcf` fallback, point-light shadow casters 2→0, `maxPointLights` 6→4, anisotropy lowered,
  character LOD distances tightened, DPR caps `1.0/1.25/1.5/1.5`, adapter preference via
  `powerPreference`, benchmark script `scripts/benchmark-fps.mjs` plus `bench:fps`.

## Documentation impact

- Required: yes
- Spec section: `docs/specs/TASK-005-performance-optimization.md` §14
- Docs updated/verified: pending Specifier/Implementer; expected `docs/game/README.md`,
  `docs/game/hud.md`, `docs/game/systems.md`, `docs/game/controls.md`, `docs/game/art-bible.md`,
  `docs/game/roadmap.md`, `docs/technical/rendering-performance.md`,
  `docs/technical/development.md`, `docs/technical/testing.md`,
  `docs/reviews/TASK-005/evidence.md`. `docs/tasks/TASK-005.md` is Orchestrator-owned.
- Evidence: pending `npx pnpm docs:check`, benchmark JSON, screenshots.
- Reviewer result: pending

## Implementation

Implemented on 2026-12-05. Key changes:

- Tier retune: DPR caps `1.0/1.25/1.5/1.5`, Ultra shadow `4096→2048` + `pcss→pcf`, composer MSAA `0` on Medium/High/Ultra, SSAO samples halved, anisotropy `2/4/8`, character LOD tightened, point-light shadow casters `2→0`.
- Adapter preference: `GraphicsAdapterPreference = 'auto'|'discrete'|'integrated'` mapped to `powerPreference`, detected renderer displayed in Settings, Canvas remounts on change.
- Benchmark harness: zero-dependency Chromium/CDP `scripts/benchmark-fps.mjs`, `bench:fps` script.
- Full gate: 63 tests pass, typecheck/build/docs:check/format:check all green, 14 assets 10.35 MiB.
- BLOCKED (original round): AC-02–AC-09 benchmark execution and AC-07/AC-08 NVIDIA PRIME.
- MEASURED 2026-12-07 (Intel UHD RPL-S + RTX 5070 Laptop, 1440×900, `--require-hardware`, hardware
  renderer strings recorded, app offline on the preview origin):
  - Intel DPR 2 — Low 60.0 / Medium 31.0–31.6 / High 20.8–20.9 / Ultra 17.0 fps average. Versus the
    pre-retune baseline (14.6 / 8.9 / 9.3) that is +112–116% / +134–135% / +83%.
  - Intel p95 at Medium DPR 2: 40.3–41.2 ms against a ≤33.3 ms target — FAIL (idle p95 matches the
    active p95, so the tail is tier-inherent, not scenario-driven).
  - NVIDIA DPR 2 — 60.0 fps average at every tier; p95 23.4–24.3 ms against a ≤20 ms target — FAIL
    for AC-07/AC-08; p50 16.6 ms and max ≤31.5 ms pass.
  - Raw JSON: `docs/reviews/TASK-005/bench-intel*.json`, `bench-nvidia*.json`
    (`*-loaded.json` are contaminated concurrency-stress runs, kept for reference only).
- Follow-up: apply the §4.10 Medium fallback ladder (SSAO off first) to close the p95 gap.

See `docs/reviews/TASK-005/evidence.md` for the full evidence record.

## Review

Pending.

## Review

Pending.

## Verification

- `npx pnpm --filter @the-simsis/web exec vitest run src/game/settings/` — 10 tests pass (GraphicsConfig + rendererInfo)
- `npx pnpm --filter @the-simsis/web test` — 63 tests pass
- `npx pnpm --filter @the-simsis/web typecheck` — exit 0
- `npx pnpm --filter @the-simsis/web build` — exit 0 (1,698 kB / 474.55 kB gzip)
- `npx pnpm lint` — exit 0
- `npx pnpm docs:check` — exit 0 (65 docs, 516 internal links)
- `npx pnpm format:check` — exit 0
- `npx pnpm check` — exit 0
- `node scripts/verify-assets.mjs` — 14 files, 10.35 MiB
- `node scripts/benchmark-fps.mjs --help` — validates args, exits cleanly without Chromium

## Open questions / blockers

- If Chromium headless cannot expose the RTX even with `__NV_PRIME_RENDER_OFFLOAD=1`/
  `__GLX_VENDOR_LIBRARY_NAME=nvidia`, the discrete-GPU ACs become `BLOCKED`, not waived.
- Browser may override `powerPreference`; the Settings panel shows the detected renderer and a note.
- Intel High/Ultra target is ≥30 fps; if below 30 without gutting the look, evidence recommends
  Low/Medium on the integrated GPU.
- The Medium fallback ladder (SSAO off → DPR 1.0 → bloom off → shadow 512 → `BLOCKED`) is
  documented for the implementer.
