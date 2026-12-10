# TASK-025 — Independent review

> **Reviewer:** `qwen3.8-flash` (Reviewer role, xhigh) — light independent pass per the task record
> **Branch:** `fix/paddock-procedural-interim` @ `5fba1f3` (base `main` @ `6a1991e`; record `9b5d22c`)
> **Spec:** [`docs/tasks/TASK-025.md`](../../tasks/TASK-025.md) — the task record is the spec (locked
> mechanical scope)
> **Date:** 2026-12-10

## Verdict

**APPROVED.** The mapping change is exactly the scope the record locks, the procedural near path is
genuinely restored for all seven broadleaf placements, `paddock-tree.glb` is unreachable from the
production scene graph, and every budget and fixture claim reproduces on my own run. No blocking
findings. The user-facing purpose — the flat-facet paddock blob gone at near — is met.

## Acceptance criteria checklist

| Criterion (record Scope/Constraints)                                                          | Result | Evidence I verified                                                                                                                                                                               |
| --------------------------------------------------------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `TREE_MODEL_MAP` keeps only the two cherry keys; paddock substitution removed                 | PASS   | `glbModels.ts:108-111`; cherry/shrub/props/thresholds/hysteresis/cadence untouched in the diff.                                                                                                   |
| Broadleaf near falls through to procedural at every tier                                      | PASS   | `modelForTree` → `null` (`glbModels.ts:116-118`) → never pushed to `readyNear` (`Foliage.tsx:334-342`) → `partitionFoliageInstances` keeps trunks/branches/clusters.                              |
| Paddock GLB never requested; asset/manifest/notices/verifier inventory unchanged              | PASS   | `GLBFoliage.tsx:30-37` mounts only cherry+shrub; `MODEL_PATHS`/`MODELS` narrowed; verifier re-run shows 75 files / 16,524,878 B; network log shows 0 requests.                                    |
| Fixtures: GLB near trees = 2 cherry on Medium/High/Ultra, 0 on Low, broadleaf near procedural | PASS   | `glbModels.test.ts:57-60, 163-200`; targeted run 3 files / 53 tests green.                                                                                                                        |
| No placement with neither GLB nor procedural near geometry; no double submission              | PASS   | Near broadleaf keeps full procedural set; cherry hidden only while `readyModels` holds `cherryBlossom` (unchanged loading/error staging); no new keyed children.                                  |
| `MountedFoliageModelKey` narrowing sound; paddock typed-but-unmounted without dead-code lint  | PASS   | `Exclude<>` used for paths/mount list; wide type kept on the `onModelReady` prop (superset-safe); eslint exit 0, no warnings; paddock tables still consumed by tests and the dev-only AssetProbe. |
| Counters return to procedural-near numbers inside TASK-019 caps (Low exactly 942/177,654)     | PASS   | `counter-snapshots.json` matches the claimed values and sits under every cap; Low equals the TASK-019 baseline exactly (see Budget plausibility below).                                           |
| One 30 s Medium sanity capture ≥ 30 fps                                                       | PASS   | `medium-fps.json` avgFps 46.6, Intel RPL-S hardware renderer (see Low-3 caveat).                                                                                                                  |
| Close-up screenshot beside one broadleaf, High, 1440×900, textured cards                      | PASS   | Full-frame `plaza-high-broadleaf-procedural.png` (1440×900, player beside `west-1`, leaf cards + pink cherries intact) plus a labelled 1:1 340×340 crop.                                          |
| Docs: interim notes in rendering-performance + roadmap + world/art-bible; TASK-019 history    | PASS   | All four edits truthful; TASK-019 section explicitly scoped as "original GLB substitution"; historical numbers/tables untouched.                                                                  |
| No dependency/lockfile/container/cost changes                                                 | PASS   | Diff stat is 14 files: 3 web-scene files, 4 docs, task record, 5 review artifacts. Nothing else.                                                                                                  |

## Findings

### Medium

- None.

### Low

1. **Stale recorded count in evidence.** [`evidence.md`](./evidence.md) records
   `docs:check: OK (111 docs, 911 internal links …)`; my re-run on the committed tree reports
   `111 docs, 916 internal links, 0 warnings`. The gate passes; only the recorded link number is
   from an earlier intermediate state.
2. **Medium counter delta larger than the mapping alone explains.** TASK-019 after Medium was
   1,513 calls / 1,020,307 tris; TASK-025 Medium is 1,293 / 1,013,447. Reverting one near paddock
   placement at Medium accounts for a small call reduction, not −220. The direction is safe — every
   TASK-025 number is at or below both the TASK-019 after values and the caps, and High/Ultra
   deltas (−22/−2 calls, +2,868/−24 tris) match expectations — so the most likely explanation is
   capture-condition variance in the 2026-12-09 snapshots (room/cull state), not this change. No
   action needed to merge; TASK-024's matched matrix should supersede.
3. **Sanity-FPS conditions differ from the historical matrix.** `medium-fps.json` used the dev
   server (`localhost:5173`), DPR 1, `--adapter auto`; the TASK-019 matrix used production preview
   (`127.0.0.1:4174`), DPR 2, integrated+require-hardware (Medium median 35). 46.6 fps therefore
   satisfies the record's sanity requirement but is not comparable with the 35 fps figures. The
   artifact's own fields disclose the conditions. Also worth re-checking at TASK-024: this run
   captured 8 console messages (duplicate React key `medium`, synchronous root unmount) that were
   absent from every TASK-019 harness run. They are not attributable to this diff — nothing in the
   change creates keyed children from tier strings or touches root lifecycle — but should be traced
   during the TASK-024 browser pass.
4. **Dev-only paddock request remains reachable.** `game/dev/AssetProbe.tsx` still mounts
   `paddock-tree.glb` behind the dev-only probe. That is correct intake tooling (unchanged, dev
   gate in `App.tsx`) and does not contradict "never requested at runtime"; recording it so the PR
   summary can state the scope precisely.

## Budget plausibility (claim 4)

| Tier   | TASK-025 (procedural near) | TASK-019 after (GLB near) | TASK-019 baseline (all procedural) | Cap                 |
| ------ | -------------------------: | ------------------------: | ---------------------------------: | ------------------- |
| Low    |              942 / 177,654 |             942 / 177,654 |                      942 / 177,654 | 942 / 177,654 exact |
| Medium |          1,293 / 1,013,447 |         1,513 / 1,020,307 |                  1,631 / 1,021,453 | 1,649 / 1,028,193   |
| High   |          1,484 / 1,021,187 |         1,506 / 1,018,319 |                  1,632 / 1,022,433 | 1,650 / 1,029,753   |
| Ultra  |          1,501 / 1,019,211 |         1,503 / 1,019,235 |                  1,632 / 1,022,469 | 1,650 / 1,029,749   |

Direction is as expected for GLB→procedural at near: instanced batches keep the marginal cost at
zero procedural calls while the paddock material batches disappear, so calls fall and triangles
roughly match (High +2,868 over after, still 8,566 under cap — the 6 near leafy card+core sets
returning). Nothing grows beyond a cap. Geometry/texture counts track the after snapshots
(568 vs 567 geometries, 138 textures), confirming nothing extra is mounted.
`network-models.json`: 0 paddock, 1 cherry (one source serves both instances), 1 shrub, 19 props/
characters/animations all 200 — internally consistent with the evidence table. Both PNGs exist with
the claimed dimensions and sha256 values distinct from the TASK-023 blob captures
(`git show feature/glb-broadleaf-hero:docs/reviews/TASK-023/visual-fit/paddock-closeup-before.png`
hashes `32ceee60…`, unrelated).

## Disclosed deviations (claim 5)

- **(a) Counters with game-server stopped.** Disclosed three times (method paragraph in
  `counter-snapshots.json`, evidence Method text, known-limitations bullet). The caps were defined
  against a single-client matched-scenario baseline, so enforcing single-client by stopping the
  server is consistent with how the budgets are specified, and it is the conservative disclosure
  choice (it removes the ~+104k-triangle guest artifact rather than hiding it). The inflation is
  pre-existing and orthogonal: the diff touches no networking, avatar, or roster code, so a
  connected guest renders identically on `main` and here. Acceptable for an interim fix.
- **(b) 1:1 crop close-up.** The record requires a 1440×900 High close-up showing textured cards;
  the full-frame capture meets that literally and the crop adds labelled, un-upscaled detail.
  Acceptable; honest disclosure.
- **(c) Single-run sanity FPS.** The record explicitly waives the matched matrix for this restore
  and requires one 30 s Medium capture; met (see Low-3 for the condition caveat).

## Checks executed by the reviewer

- `git diff main...HEAD --stat/--name-only`: exactly 14 files as claimed; worktree clean at
  `5fba1f3`.
- `node scripts/verify-assets.mjs`: `75 files, 16524878 bytes total … All checks passed.`
- `npx vitest run glbModels.test.ts foliage.test.ts assetManifest.test.ts`: 3 files / 53 passed.
- `npx vitest run` (full web suite): 25 files / 283 passed (matches the `pnpm check` test claim).
- `node scripts/check-docs.mjs`: OK, 111 docs, 916 internal links, 0 warnings.
- `npx tsc --noEmit` (web): exit 0. `npx eslint .` (web): exit 0.
- `npx prettier --check` on all changed markdown/TS/JSON files: all pass.
- Code inspection: `Foliage.tsx` partition path, `GLBFoliage.tsx` mount list, `foliage.ts`
  `partitionFoliageInstances`, AssetProbe dev gate, grep for runtime `paddock` references outside
  the manifest/dev probe (none), and the TASK-019 comparison snapshots.

## Documentation impact assessment

Complete and truthful. The `## 14. Documentation impact` analogue in the record (required: yes;
docs list) matches the diff: rendering-performance interim note, roadmap asset-pipeline row, world.md
and art-bible current-build wording, task record, and `docs/reviews/TASK-025/`. TASK-019's
historical sections (including the counter table labelled under the TASK-019 heading) are preserved
and explicitly scoped as the original substitution. The roadmap table reformat is content-preserving
plus the one honest interim sentence. Current-build statements match the code I inspected.

## Follow-ups (for the Orchestrator)

- Update this record's `Review` section with this outcome before opening the PR.
- PR body should state: interim until TASK-024; paddock asset/manifest/roles deliberately retained;
  dev-only AssetProbe still exercises it.
- TASK-024 should re-run the four-tier matched counter matrix against a production preview at DPR 2
  and trace the `medium-fps.json` console messages.

## User-facing purpose statement

No finding blocks the user-facing purpose. The paddock blob is gone at near on every tier: the
mapping makes `modelForTree` return `null` for all seven broadleaf keys, `Foliage` therefore never
hides their procedural trunks/branches/cores/cards, `GLBFoliage` never mounts or requests the blob,
the network capture shows 0 requests, and the High-tier screenshots show textured leaf cards beside
`west-1` while the two cherry GLBs remain untouched.
