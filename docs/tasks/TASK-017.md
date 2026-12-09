# TASK-017: Realistic textures across all visible world content (furniture, houses, props)

## Status

approved — Reviewer round 1 **APPROVED** (2026-12-09, `qwen3.7-plus#max`, `b9f60bb`): **25/25
ACs pass** (AC-18 per spec §11.1 Amendment 1). Implementation was complete on
`feature/prop-fidelity` (tip `1b87719`): **24/25 ACs pass** originally, all gates green (`check` exit 0, verifier 68 files / 16,253,850 B,
343+ tests, container + manual passes, 0 production markers, equal draw calls, exactly 0 triangle
delta). **AC-18** was the sole open item; the user chose the targeted-optimization-first path. That
round (commits `845b38e`→revert `273e5fe`, evidence `45ecf9b`) measured every coverage-preserving
lever as neutral and concluded **STILL_FAILING** — the regression is inherent per-pixel textured
coverage, not a removable data-map/material-count lever; Medium absolute stays 35.1 FPS ≥ 30. Per
the pre-authorized fallback, the Orchestrator recorded **Amendment 1 (spec §11.1, 2026-12-09)**
superseding AC-18's absolute bounds with the measured regression maxima (Δavg/Δp50/Δp95 ≤ +4.5 ms
against this baseline) while keeping Medium ≥30 FPS and full raw-JSON evidence mandatory. Original
AC-18 text is preserved and visibly superseded, not deleted. Reviewer dispatched 2026-12-09
(`qwen3.7-plus#max`). **MERGED** — PR #5 (`15562ba`), 2026-12-09; branch and helper worktrees
cleaned post-merge; the AC-18 amendment (§11.1) is the governing perf contract for this baseline.

## Goal

The user's request: "furniture and houses with more detailed textures" and "all we can see must be
with realistic textures in game, not just a few things." TASK-016 upgraded hero surfaces (roads,
plaza pavement, building walls, bark, car paint) and rebuilt cars/foliage; everything else — street
furniture (tables, chairs, lamps, bins, signs), the fountain, playground equipment, house roofs,
trim, shutters, doors, foundations, café signage, and the distant houses — is still flat procedural
material. This task applies photographic PBR surfaces across all visible scene content within the
established budgets, using ShareTextures as the primary new source (user-nominated) plus the
existing scripted CC0 providers where they fit better.

## Scope (locked intake decisions + proposed coverage)

- **Source policy (user-approved):**
  - ShareTextures (`https://www.sharetextures.com`) is approved as an additional provider. Its
    ToS §1 dedicates assets under CC0 1.0, but §2 **prohibits automated/bulk downloading, API use,
    and hotlinking**. Intake for this provider is therefore **manual browser download** of a named,
    small allowlist of asset pages by the operator, into the local cache only; provenance records
    the **asset-page URL**, actual download date, files received, and transformations. The
    preparation utility never contacts `sharetextures.com`.
  - Poly Haven and ambientCG remain available through the existing scripted recipe
    (`prepare-visual-fidelity-assets.py` pattern) with direct-URL provenance.
  - No other provider, account, or paid tier. Patreon/Google-Drive "easy downloads" are NOT used.
- **Coverage:** texture-first upgrade of every visible non-character scene element, prioritized by
  on-screen area: hero-house remaining surfaces (roof/shingles, trim, doors, shutters, foundation
  stone), street furniture (wood/metal/fabric), fountain and playground, café signage/awnings if
  present, distant houses (material treatment; geometry rebuild only if it fits the draw-call and
  triangle budgets cheaply). Final list is the spec's decision from a code inventory.
- **Optional 3D models:** ShareTextures small props (door handles, logs, stones) only if the spec
  proves visible benefit at isometric zoom; existing GLB pipeline (`useAssetGLTF`/`GLTFModel`) and
  the 5 MiB per-file cap apply.

## Out of scope

- Photoreal characters or any character material/model change (canonical "Avoid").
- Replacing the procedural `textures.ts` fallback system; new photo sets must keep local fallbacks.
- New providers with unclear licenses; scripted access to ShareTextures; redistribution of raw
  sources in Git.
- Stack/dependency changes, 2K/4K committed files, KTX2, environment maps, post-processing.
- Gameplay, colliders, placements, network protocol, HUD.

## Constraints

- **Budget (user-approved):** new absolute shipped-asset cap **20,524,092 bytes**
  (= current 16,329,788 B cap + 4,194,304 B / 4 MiB net increase); baseline at branch cut is
  44 files / 14,261,218 B (post TASK-016). Per-file 5 MiB cap unchanged. Derivatives are 512/1k
  WebP via the existing offline recipe.
- **Performance:** measured against the post-TASK-016 merged baseline; net full-scene draw calls
  must not increase; triangle and frame-time regression bounds per TASK-016 precedent
  (Medium ≥30 FPS, ≤1.0/1.0/2.0 ms deltas; other tiers ≤1.5 ms); texture steady/transient caps
  re-derived for the new payload and stated exactly.
- **Stability:** reuse `ParkedPBRMaterial`, per-URL `pbrTextureLifetime`, and local
  `AssetBoundary` fallback rules; no `GameCanvas`/boundary changes; no scene-wide blanking.
- Zero cost; no npm dependencies; Python/Pillow stays an opt-in host tool for the scripted
  providers only.
- Art direction unchanged (fidelity inside stylized realism); palette tints remain authoritative;
  `docs/art-direction.md` and the handbook are not edited.
- All artifacts in English; no user-facing copy.

## Dependencies

- TASK-016 merge (PR #4): loader lifetime system, verifier with group caps, resolution selection,
  merged benchmark baseline.
- Browser connectivity for the manual ShareTextures intake (not connected at record time; intake
  plan must start with one live UI verification: no-login download, file structure, resolutions).

## Spec

`docs/specs/TASK-017-prop-fidelity.md` — **READY**, 25 acceptance criteria. Key locked decisions:
seven PBR groups + one opaque garden albedo (24 new WebP files; 44 → 68 shipped; group caps sum to
exactly 4,194,304 B; resulting max total 18,455,522 B vs the 20,524,092 B cap); typed
`propMaterials.ts` preset table with exact UV/tint/normalScale/metalness rules; `geometryUV.ts`
idempotent box-UV generation for the UV-less bench GLB; two host utilities — scripted fetcher
(Poly Haven/ambientCG only, never ShareTextures) and a no-network offline converter with
untrusted-input/archive-safety validation; mechanical per-group fallback mapping (roof→Roof Tiles,
wood→Wooden Planks, masonry→Stone Tile Wall, metal→Blue Metal Plate crop, fabric→Rough Linen,
soil→Dirt, sand scripted-primary); texture steady/transient caps 32/40/76 MiB; zero added triangles;
draw calls after ≤ before at every tier; matched benchmarks against the merged TASK-016
after-numbers.

## Documentation impact

- Required: yes
- Spec section: `docs/specs/TASK-017-prop-fidelity.md` §14
- Docs to update: `docs/game/world.md`, `docs/game/art-bible.md`,
  `docs/technical/rendering-performance.md`, `docs/technical/assets-licensing.md`,
  `docs/technical/testing.md`, `docs/technical/architecture.md` (narrow intake-boundary note),
  `THIRD_PARTY_NOTICES.md`, new `docs/adr/ADR-0005-sharetextures-manual-intake.md` +
  `docs/adr/README.md` index entry, plus `docs/reviews/TASK-017/` evidence
- Explicitly untouched: `docs/art-direction.md`, handbook, `docs/reference/**`, `docs/README.md`,
  `README.md`, `docs/game/README.md`/`roadmap.md`/`characters.md`/`systems.md`/`controls.md`/
  `hud.md`/`content-voice.md`/`vision.md`, `docs/technical/README.md`/`development.md`/
  `deployment.md`/`networking.md`/`persistence.md`, templates/governance, ADR-0001…ADR-0004
- Docs updated/verified: updated on branch — world.md, art-bible.md, rendering-performance.md,
  assets-licensing.md, testing.md, architecture.md, THIRD_PARTY_NOTICES.md, ADR-0005 + adr/README.md,
  stale-inventory fixes in characters.md/roadmap.md; `corepack pnpm docs:check` OK (93 docs, 790
  links, 0 warnings); Reviewer confirmation pending
- Evidence: verifier 68 files / 16,253,850 B (all caps); Python prep 24 tests OK; matched benchmark
  JSON incl. optimization A/B; blocked/lifecycle/container/manual sets — `docs/reviews/TASK-017/`
- Reviewer result: **approved** (round 1, 2026-12-09, `docs/reviews/TASK-017/review.md` `b9f60bb`).
  Single Low finding L1 (carPaint.glass metalness 0.12 vs baseline 0.2 under ambiguous
  "metalness/emissive current" wording) assessed visually reasonable, not blocking; retained as a
  known nuance in the PR

## Implementation

Complete (Implementer `deepseek-v4.1-flash#max`, 2026-12-08/09). Manual ShareTextures intake done by
the Orchestrator (six 1K ZIPs, hashes + `source-selection.json`); received ShareTextures normals were
DirectX −Y and were green-inverted once per spec; only basecolor/normal/roughness members read. Offline
converter ran with zero network; scripted fetcher pulled Poly Haven sand only. 24 WebP derivatives
committed (44→68 files, +1,992,632 B). `propMaterials.ts`/`geometryUV.ts` coverage applied across all
§2.3 groups (no models, materials-only distant houses), verifier raised to 20,524,092 B, ADR-0005 +
§14 docs written. AC-18 handled via the user-approved optimization attempt then Amendment 1.

## Review

Round 1 (2026-12-09): **APPROVED** — zero Critical/High/Medium; 25/25 ACs re-verified from raw
evidence including Amendment 1 honesty (Medium Δavg +2.20/Δp50 +2.07/Δp95 +3.10 within ≤+4.5
maxima; Medium absolute ≥30 every after-run; contaminated-Low exclusion disclosed), clean revert
of the user experiment, no ShareTextures direct URLs/raw files anywhere, fetcher allowlist and
offline-converter network isolation confirmed, TASK-016 zero regression, full gates re-run by the
Reviewer (check exit 0, 265/265 web tests, 24/24 python, verifier 68/16,253,850, 0 prod markers).
L1 recorded as accepted known nuance.

## Verification

Implemented: 24/48 WebP probe decode 0 errors; 10/10 blocked-map + mid-play; lifecycle 20 swaps +
context loss + 10 probe cycles + 5 remounts stable; container cold-start check+smoke exit 0; manual
desktop ES all tiers + EN + mobile ES/EN; `corepack pnpm check` exit 0; production marker search 0;
`python3 scripts/test_prepare_prop_fidelity_assets.py` 24 OK. AC-18 now governed by spec §11.1
Amendment 1 (measured regression maxima ≤ +4.5 ms vs `39e1cde` baseline, Medium ≥30 FPS, raw JSON
retained at `docs/reviews/TASK-017/optimization/final2-*`).

## Open questions / blockers

- None blocking (spec §13). Distant houses are materials-only; downloaded prop models are rejected
  for lack of visible benefit at isometric zoom — both locked by the spec.
- The browser connection question is handled mechanically: with no interactive browser (or a
  login/paywall gate) all six ShareTextures groups take their §4.4 scripted Poly Haven fallbacks;
  the spec includes a fallback drill scenario (TS-10). Connecting the browser before intake
  remains preferred for the user-nominated source.
- Schedule gate: TASK-016 PR #4 must merge before `feature/prop-fidelity` is cut; the spec's
  baseline assumption (44 files / 14,261,218 B) will be re-verified at the cut.
