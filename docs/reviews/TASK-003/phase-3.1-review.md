# TASK-003 Phase 3.1 review

Outcome: **APPROVED** (asset pipeline). No Critical or High findings.

Spec: `docs/specs/TASK-003-visual-upgrade.md`
Evidence: `docs/reviews/TASK-003/phase-3.1-evidence.md`, probe screenshot.

## Passed

- Asset directory structure, GLB/PBR/HDRI loaders, error boundary, dev-only probe.
- Six valid assets, 4.53 MiB, provenance checked; Poly Haven MD5s match; GLBs are byte-identical
  to Poly Pizza downloads.
- Attribution, verifier, build copying, container inclusion, production probe guard.
- Normal plaza unchanged; no server/API/net/HUD/world changes.

## Required before Phase 3.2

- **M1:** `disposeAssetCache` and texture-set disposal must clear each suspense cache path
  individually, not as one combined array. Add a regression test.
- **M4:** fix the `docs/tasks/TASK-003.md` Prettier blank-line failure, rerun `format:check`, and
  correct the evidence claim about formatting.
- **M5:** make `scripts/verify-assets.mjs` budgets phase-aware (or raise them to the spec's ~30MB
  ceiling) and update hard-coded manifest tests before 2K assets arrive.
- **M2:** record the Poly Pizza CC0 snapshot and Quaternius QAL non-retroactivity in the notices and
  manifest, or replace the bench/humanoid with an unambiguous CC0/CC-BY source.

## Character decision

The Quaternius humanoid is a 1,578-triangle, single-mesh, untextured mannequin. It is suitable for
pipeline validation only and cannot meet the Mixamo-style realistic target or the existing
skin/hair/clothing customization. Before Phase 3.3, use one of:

1. A user-provided Mixamo X Bot/Y Bot GLB with Idle, Walk, Run (and Sit/Wave if available) and
   separate skin/hair/top/bottom/shoe materials.
2. A better unambiguous CC0/CC-BY segmented humanoid with 5k–8k tris and compatible in-place clips.
3. Keep the procedural avatar in the live scene until a suitable asset is available; do not ship the
   mannequin as the final player avatar.

## Low-priority hardening

AO-map support or a documented deferral; unlisted-asset reconciliation in the verifier; retry/cache
clearing on load failure; GLB extension hardening; align spec/task-record loader filenames; wire the
asset verifier into `pnpm check`/CI.
