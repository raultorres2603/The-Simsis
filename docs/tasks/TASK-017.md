# TASK-017: Realistic textures across all visible world content (furniture, houses, props)

## Status

blocked (decision) — implementation complete on `feature/prop-fidelity` (through `b4412c3`, clean
tree, never pushed): **24/25 ACs pass**; all gates green (`check` exit 0, verifier 68 files /
16,253,850 B under cap, 343+ tests, container + manual passes, 0 production markers, equal draw
calls, exactly 0 triangle delta). **AC-18 fails measured bounds**: matched 3-run production
benchmarks on the reference Intel iGPU show Medium Δavg +2.10 ms / Δp50 +2.0 / Δp95 +4.3 (gates
1.0/1.0/2.0), High +4.41/+4.3/+5.3, Ultra +2.12/+2.8/+0.9 (other-tier gate 1.5). Medium absolute
35.1 FPS still ≥ 30; High/Ultra absolute misses are pre-existing. Ablations found no coverage-
preserving subset that passes. No gate or coverage was weakened — Orchestrator/user decision
requested 2026-12-08: accept-and-document vs optimization attempt vs coverage reduction.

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
- Docs updated/verified: pending implementation
- Evidence: pending (`npx pnpm docs:check`, `npx pnpm format:check`, `npx pnpm check`, verifier,
  `python3 scripts/test_prepare_prop_fidelity_assets.py`, matched benchmarks)
- Reviewer result: pending

## Implementation

Pending spec approval. Planned order: UI download verification → asset selection lock-in + manual
intake → derived WebP + provenance → materials per element group → optional props/models → verifier
cap raise → matched benchmarks → §14 docs.

## Review

Pending.

## Verification

Pending spec §11/§12. Expect: screenshot pairs per element group, verifier green at the new cap,
matched `bench:fps` on the integrated GPU, lifecycle/blocked-map tests, container + manual passes,
`npx pnpm check` (or repo-pinned `corepack pnpm check`), `docs:check`.

## Open questions / blockers

- None blocking (spec §13). Distant houses are materials-only; downloaded prop models are rejected
  for lack of visible benefit at isometric zoom — both locked by the spec.
- The browser connection question is handled mechanically: with no interactive browser (or a
  login/paywall gate) all six ShareTextures groups take their §4.4 scripted Poly Haven fallbacks;
  the spec includes a fallback drill scenario (TS-10). Connecting the browser before intake
  remains preferred for the user-nominated source.
- Schedule gate: TASK-016 PR #4 must merge before `feature/prop-fidelity` is cut; the spec's
  baseline assumption (44 files / 14,261,218 B) will be re-verified at the cut.
