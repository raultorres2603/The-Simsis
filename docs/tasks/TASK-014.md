# TASK-014: Fix intermittent black screen blink and run a render stability pass

## Status

approved — Reviewer APPROVED round 1 (2026-12-08, `qwen3.7-plus#max`, zero findings; all 24 ACs met,
AC-08 recorded inconclusive per spec). Branch `fix/render-stability`; PR opened against `main`
(merge by the user). Organic blink remains not-proven-fixed by design — see Review/Verification.

## Goal

While playing, the game view intermittently flashes to black. The user wants this fixed, plus any
safe performance/stability improvements found along the way, following browser-game best practices.

## Scope

- Diagnose the root cause of intermittent black flashes during normal play (dev report from the user;
  repository candidates below) and fix it.
- Add defensive handling for WebGL context loss/restoration on the R3F canvas (`webglcontextlost`,
  `webglcontextrestored`) so a lost context cannot leave the scene permanently or transiently black.
- Audit the Medium+ post-processing pipeline (`GraphicsEffects` / `@react-three/postprocessing`
  `EffectComposer`) and the top-level `<Suspense fallback={null}>` in `GameCanvas` for rebuild or
  re-suspend behavior that can blank the scene for one or more frames.
- Apply only low-risk, measured optimizations discovered during the diagnosis (no visual direction
  change, no new dependencies).

### Initial hypotheses (from Orchestrator code reading, to confirm or discard)

1. `<Canvas>` children: the whole `PlazaScene` sits under a single `Suspense fallback={null}` in
   `apps/web/src/game/GameCanvas.tsx`; any re-suspension (e.g. `usePBRMaterial`, `useAssetGLTF`)
   unmounts the scene and can show a blank frame.
2. `EffectComposer` async rebuild (normal pass flip, `multisampling: 0`, MSAA render-target issues on
   ANGLE) can emit black frames on rebuild.
3. WebGL context loss (`powerPreference: 'high-performance'` GPU switching, driver GC) with no
   `webglcontextlost` handler — canvas stays black until remount.
4. `<Canvas key={`scene-${graphicsAdapter}`}>` remount — should only happen on deliberate settings
   change; verify it is not firing spontaneously (`publishRendererLabel` after context restore).

## Out of scope

- Asset fidelity changes (cars, foliage, textures) — TASK-016.
- Fullscreen and context-menu behavior — TASK-015.
- Any new dependency, post-processing feature, or stack change.
- Replacing the post-processing pipeline wholesale without evidence that a smaller fix is impossible.

## Constraints

- Keep the fixed stack (React, TypeScript, Vite, Three.js, R3F, `@react-three/postprocessing`).
- No per-frame React state; preserve the 60 fps / DPR-cap performance rules in `AGENTS.md`.
- No changes to `docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md` or `docs/art-direction.md`.
- Zero cost; no new paid or unlicensed assets.
- All artifacts in English; user-facing strings (if any) through `@the-simsis/game-config` i18n.
- Branch `fix/render-stability` cut from `main`.

## Dependencies

- None (independent of TASK-015). Findings inform TASK-016's performance budget.

## Spec

`docs/specs/TASK-014-render-stability.md` — **READY**, 24 acceptance criteria, TS-01…TS-12 scenarios.

Hypothesis dispositions (from installed-source evidence, not speculation): H2 composer unready
window = confirmed black-frame path (null `composerState` + positive render priority suppresses R3F
auto-render); H3 context-loss presentation/recovery gap = confirmed; H1 whole-scene Suspense =
refuted as organic cause but redundant blanket boundary removed defensively; H4 spontaneous Canvas
remount, H5 StrictMode recurrence, H6 CSS black exposure, H8 cache eviction = refuted; H7 = two
confirmed inefficiencies (redundant per-frame projection updates; unchanged stationary minimap
writes) — the only two approved optimizations.

Approved fixes: dev-only `?renderStability=1` probe (`window.__simsisRenderStability`) + zero-dep
`scripts/render-stability-check.mjs` (`check:render`); `WebGLContextGuard` + pure `contextLoss.ts`
(sky shown instead of browser-black canvas, in-place restore without Canvas remount, two-frame
reveal, race/cleanup rules); removal of the blanket `PlazaScene` Suspense; priority-1 base render /
priority-2 composer readiness gate preserving every tier effect; corrected dev draw-call counter;
`CameraRig` and minimap optimizations; matched before/after production benchmarks with
regression bounds (avg ≤ 10%, p95 ≤ 15%) or explicit BLOCKED.

## Documentation impact

- Required: yes
- Spec section: `docs/specs/TASK-014-render-stability.md` §14
- Docs to update (exactly): `docs/technical/rendering-performance.md`, `docs/technical/testing.md`,
  `docs/technical/development.md`, plus `docs/reviews/TASK-014/evidence.md` and the named
  `*-before/after.json` and PNG artifacts in §7
- Verified-no-change tracks (record in evidence): all Game Codex docs, ADRs, templates/governance,
  root docs, `docs/README.md`, handbook, art direction, earlier historical records; `package.json`
  diff limited to the `check:render` script
- Docs updated/verified: pending implementation
- Evidence: pending (`npx pnpm docs:check`, `npx pnpm format:check`, `npx pnpm check`, container
  check + smoke, bundle marker search)
- Reviewer result: **approved** (round 1, 2026-12-08). All 14 code/evidence areas re-verified
  independently: render-ownership states exhaustive (one path per frame), context-loss machine
  race-tested (7 unit tests), Suspense inventory confirmed, optimizations exact, production bundle
  0 debug markers / 3 real handler matches, bench + stability JSONs match evidence tables, docs
  numbers spot-checked, scope invariants clean. `pnpm check` exit 0, `verify-assets` OK, `docs:check`
  OK re-run by Reviewer.

## Implementation

Complete per spec (Implementer report, 2026-12-07). Diagnosis: organic blink NOT reproduced in four
ten-minute soaks (zero lifecycle events, zero remounts); four single-frame black captures recorded
as UNCONFIRMED (compositor/readback artifact vs one-frame gap undistinguishable). AC-08 honestly
marked INCONCLUSIVE; the two code-confirmed black-frame paths (composer-unready ownership, missing
context-loss presentation/recovery) are closed and verified by forced tests, plus defensive Suspense
removal and the two approved optimizations (stationary projection writes 197→0; minimap writes 33→0;
single render owner proven by all-pass draw-call samples: never 0, never the double-render sum).
Gates: focused 34/34, full suite 268, `pnpm check` exit 0, `verify-assets` OK, `check:render`
dev-after 104/104 and production-after 84/84 (before: 0-confirmed-black dev 91/100, prod 78/84),
Podman cold start + check + smoke exit 0, production bundle marker search 0 hits, matched benchmarks
within avg ≤10% / p95 ≤15% bounds (Δ ≤1.2%). Pre-existing React 19/R3F `removeChild` exceptions on
deliberate adapter remounts recorded before AND after (not introduced here). Evidence:
`docs/reviews/TASK-014/` (evidence.md + all named JSON/PNG).

## Review

Round 1 (2026-12-08): **APPROVED** — zero findings at all severities. Residual (documented, not
defects): organic blink not proven eliminated (spec-sanctioned inconclusive; both code-confirmed
black-frame paths closed and force-tested); pre-existing React 19/R3F `removeChild` console
exceptions on deliberate adapter remounts (identical before/after, opt-in harness path only);
four single-frame black captures classified unconfirmed (normal 80 ms re-capture, no lifecycle
correlation, occurred before and after the fix).

## Verification

Per spec §11/§12: focused `contextLoss.test.ts` + existing renderer/asset suites;
`npx pnpm check`; `node scripts/verify-assets.mjs`; `check:render` on dev and production preview;
matched `bench:fps` runs (all four tiers, two isolated runs each phase); Podman cold-start check +
smoke; production bundle marker search; docs checks. `npx` wrapper may fail `ECOMPROMISED` on this
host — repo-pinned `corepack pnpm` / direct binaries succeeded; record which form was run.

## Open questions / blockers

- User's original browser/GPU/tier/build remains unknown (spec §13, non-blocking: all tiers and both
  builds are covered by forced repros).
- Process serialization only: dispatch waits for TASK-015's Implementer to free the checkout.
