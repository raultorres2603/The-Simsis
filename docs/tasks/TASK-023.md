# TASK-023 — Broadleaf hero foliage upgrade (textured olive + fig)

## Status

in progress (grouped) — 2026-12-10, the amended pre-screen produced ZERO passers and a
structural finding: all four candidates' canopies are 100% flat-shaded/untextured, and the
§15.2 control premise was falsified — even the accepted cherry has an untextured flat-color
blossom canopy; what reads real there is smooth shading + overlapping drift geometry (spec
§15.6). Across seven parsed 3DAssets.dev trees, no canopy mesh carries a texture or MASK
alpha; `stats.textures` always belongs to trunk/ground materials. This closes candidate
sourcing for now. Per the user's approved fallback, shipping scope moves to the hybrid
composite slice **TASK-024**; TASK-023 + TASK-024 form one tightly-coupled group on
`feature/glb-broadleaf-hero`, single PR. Retained: canopy probe + pre-screen tooling
(`9e5616b`), 32/32 intake/probe tests, full rejection evidence. Paddock NOT retired (no true
replacement shipped yet); verifier still 75 files / 16,524,878 B; nothing falsely documented.

## Goal

User-reported quality gap (2026-12-09, screenshot): broadleaf near-LOD trees render as flat
faceted green blobs at close zoom. Diagnosis: not a loading failure (all TASK-019 GLBs served 200) and not a stale build (`graphics:"high"` in preferences, merged `6a1991e`). Root cause is
asset quality: the TASK-019 broadleaf hero — "Paddock Tree" (348 triangles, ZERO textures,
vertex-colored facets) — is inherently blobby up close, and TASK-019's visual-fit gate (default
isometric zoom) was too lenient for foliage detail. The user approved: replace the paddock hero
with textured realistic Mediterranean broadleaf models — Olive Tree (main species) plus Fig Tree
(variation) — reusing the established agent-api intake pipeline, tightening the tree visual-fit
gate to close-up crops, and re-deriving the geometry budgets from the post-TASK-019 measured
baseline.

## Scope

- Intake of exactly two new CC0 GLBs (dated per-asset recheck; catalogue evidence 2026-12-09):
  - Olive Tree (Greek Island Village and Harbour) — slug
    `greek-island-village-and-harbour-olive-tree-b7baf3c7` — 166,084 B; 1,982
    triangles; 3 materials; 2 textures; 3.454×3.600×3.886 m; `KHR_mesh_quantization`,
    `EXT_texture_webp`; cc0-1.0; published.
  - Fig Tree (Greek Island Village and Harbour) — slug
    `greek-island-village-and-harbour-fig-tree-15e48fe1` — 79,580 B; 1,264 triangles; 2
    materials; 1 texture; 3.030×2.904×3.331 m; same extensions/license/status.
    Exact CDN asset ids and full stats must be re-verified with `get_asset` at intake; any drift
    fails closed per the registry rules.
- Remap the 7 broadleaf `TREES` placements (all except `cherry-west`/`south-center`) from
  `paddockTree` to olive/fig per the spec's placement table; keep the two cherry GLBs, all
  procedural mid/far behavior, LOD thresholds/hysteresis, authored transforms, and the existing
  near-GLB partition unchanged in structure.
- Retire `paddock-tree.glb`: remove from `apps/web/public/assets/models/foliage/`, manifest,
  notices and verifier inventory (superseded in provenance, recorded in selection evidence).
  Completion inventory: 76 files (75 − 1 + 2), bytes recomputed.
- Exercise the shipped-but-unused alpha/MASK pipeline if the olive/fig sources contain MASK
  materials or alpha textures; validate cutout shadows per TASK-019 §4.6 rules.
- Tightened visual-fit gate for trees: pass/fail judged at CLOSE-UP crop (character-relative
  framing) in addition to default isometric zoom and mobile 390×844 — no more "fine at plaza
  zoom" approvals for canopy models.
- Re-derive near-LOD triangle/draw-call deltas vs the post-TASK-019 measured baseline (Medium
  1,513 calls / 1,020,307 tris; High 1,506 / 1,018,319; Ultra 1,503 / 1,019,235; Low
  942 / 177,654 exact; Medium+ texture estimate 178,957,012 B) with honest hard caps, including
  per-tier near-count policy if the 5.7× triangle increase per broadleaf placement needs it.
- Palette authority: olive silver-green and fig leaf roles judged against the warm palette
  (#8cb873 grass, PINK_CANOPIES/GREEN_CANOPIES roles); the spec decides tint-role rules or
  per-asset rejection.

## Out of scope

- Cherry models, bushes/shrubs, park props, benches.
- Ground/road modules (TASK-021), buildings (TASK-022), mid/far procedural canopy fidelity,
  new animation systems, sky/lighting/post changes.
- Runtime third-party URLs; catalogue crawling; account/write tools; new dependencies;
  KTX2/Draco/meshopt.

## Constraints

- Zero cost; same agent-api intake rules as TASK-019/TASK-021 (per-asset dated CC0/published
  proof, immutable `cdnUrl` downloaded once into an external cache, fail-closed structural
  validation reusing `prepare-glb-foliage-props.mjs` validator with rule parity, extensions
  only {KHR_mesh_quantization, EXT_texture_webp}, images ≤1024², OPAQUE/MASK only, no starter
  scenes, no substitution beyond the closed list).
- Budgets: branch-cut baseline 75 files / 16,524,878 B; per-task net increase stays inside the
  existing 4,194,304 B allowance (expected ≈ +225 KB); absolute cap 24,718,396 B unchanged;
  effective ceiling re-baselined by the verifier constants for this task; 5 MiB per-file cap.
- Performance: Medium ≥30 FPS and TASK-017 §11.1 Amendment 1 frame-regression bounds
  (≤+4.5 ms) vs a fresh matched post-TASK-019 baseline; Low zero-regression and zero
  TASK-019/023 GLB requests; texture-estimate ceiling
  recomputed (adds ≤3 unique textures; must stay within TASK-019's 196,782,804 B steady bound
  unless re-derived with evidence).
- Stability: `StagedGLB`/`AssetBoundary` fallback semantics retained; failed olive/fig load
  falls back per placement to the existing procedural near geometry (not the removed paddock).
- World contracts: `TREES` positions/scales/rotations/pink flags, `world.ts`, interactables,
  pathfinding, protocol — byte-identical except the model-key mapping in `foliage.ts`/GLB model
  tables where the spec places it.
- Art direction: canonical docs untouched; species-identity prose updates only in Game Codex /
  art-bible current-build sections.
- All artifacts in English; no user-facing copy changes.

## Dependencies

- TASK-019 merged (`6a1991e`) — pipeline, staged loaders, alpha/MASK path, budgets.
- Blocks the START of TASK-021 implementation (shared manifest/verifier/notices files; baseline
  amendment follows this task's merge). TASK-022 unchanged.

## Spec

- `docs/specs/TASK-023-broadleaf-hero-upgrade.md` — **approved 2026-12-09 (30 ACs); §15
  Amendment 1 (2026-12-10) governs candidate selection** (closed 4-candidate pre-screen,
  canopy probe calibrated on the accepted cherry GLB, deterministic selection rule, full
  re-validation of the selected asset(s) under every other rule). Original olive/fig allowlist
  superseded for selection; their rejection evidence retained in `docs/reviews/TASK-023/`.
- Still binding for whichever asset(s) pass: paddock retirement mechanics; verifier constants
  `BASELINE_BYTES 16_524_878` / net ≤ 4,194,304 / effective 20,719,182 / absolute 24,718,396 /
  76-file completion with bytes RECOMPUTED for the chosen models (§15.4.4); species map of 4
  primary + 3 variant placements with base targets re-derived from the chosen sources (the
  3.3825/2.80 numbers were olive/fig-specific); `FOLIAGE_GROUND_SINK` per received bounds;
  footprint guards (walkable intrusion ≤ 1.35; east-road clearance ≥ 0.25) with the one
  pre-authorized remedy ladder; source-colour preservation; MASK `preserve`-branch
  depth-material fix if the chosen canopy is alpha; close-up visual-fit gate versus the
  reported blob; honest per-tier caps recomputed from the post-TASK-019 measured baseline;
  option (a) all-near-GLB posture (option (b) rejected — would re-introduce the blob).
  Catalogue `description` prose contradicts `stats` on this pack family; only `stats` +
  received structure govern (§2.4/§9).

## Documentation impact

- Required: yes
- Spec section: `docs/specs/TASK-023-broadleaf-hero-upgrade.md` §14
- Docs to update (from §14): `docs/game/world.md`, `docs/game/art-bible.md`,
  `docs/game/characters.md` (stale 75-file/20,448,154-byte sentence), `docs/game/roadmap.md`,
  `docs/technical/assets-licensing.md` (intake record incl. retirement + one-sentence
  discovery-guidance update: tree candidates require canopy-level texture/MASK proof from
  received bytes, not aggregate catalogue `stats.textures`),
  `docs/technical/rendering-performance.md` (caps, close-up gate, MASK activation),
  `docs/technical/testing.md`, `THIRD_PARTY_NOTICES.md`, this task record, new
  `docs/reviews/TASK-023/**` evidence. ADRs / templates / governance / root README: none, with
  stated reasons. Canonical handbook, art direction, reference files, TASK-019 records untouched.
- Docs updated/verified: pending implementation
- Evidence: `npx pnpm docs:check` pending (spec file itself: OK — 111 docs, 0 warnings)
- Reviewer result: pending

## Implementation

In progress. Implementer dispatched 2026-12-09 (`minimax-m4#max`; deviation from the `#high`
default recorded with rationale above) on `feature/glb-broadleaf-hero`. Evidence directory:
`docs/reviews/TASK-023/`.

## Review

Pending. Reviewer: `qwen3.8-flash#xhigh` (lineup default) with special attention to the MASK
depth-material change in shared `InstancedGLB`, the guard/remedy application honesty, and the
close-up gate images.

## Verification

Pending. Required: verify-assets, intake validator tests (rule parity), targeted vitest
(glbModels/foliage/assetManifest/renderStats), docs:check, format:check, full check, matched
benchmarks, close-up visual-fit captures (desktop + mobile, before/after of the exact scene in
the user report), blocked-asset fallback drill for the two new paths.

## Open questions / blockers

- Whether olive/fig crown colors hold the palette without procedural-style tinting — resolved
  by the spec's role/tint rules and the tightened gate; a gate failure blocks (hero-class
  assets), no silent fallback to the paddock blob.
- TASK-021's risk-1 (`east-2` grass-collar clearance vs the road pavement edge) must be
  re-judged after this swap — the amendment handles it.
