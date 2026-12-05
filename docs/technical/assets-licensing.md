# Assets and Licensing

> **Status:** living
> **Owner:** engineering
> **Last reviewed:** 2026-12-05
> **Source of truth:** `apps/web/src/game/loaders/assetManifest.ts`, `THIRD_PARTY_NOTICES.md`
> **Related spec:** `docs/specs/TASK-003-visual-upgrade.md`, `docs/specs/TASK-004-documentation-system.md`
> **Related code:** `scripts/verify-assets.mjs`, `apps/web/src/game/loaders/useAssetGLTF.ts`

## Purpose

Define the asset policy, the current CC0 inventory, the attribution flow, the verification script,
and the intake checklist. Every shipped asset must be traceable to an author, source, and license.
TASK-003 is **paused after Phase 3.1 by user instruction**. Phase 3.1 is approved; Phases 3.2–3.5 are
not implemented and must not start without explicit approval.

## Policy

- **Allowed:** CC0 assets, CC-BY assets with correct attribution, and the Mixamo license for
  user-provided character work (free account, no payment card). Every asset must have a recorded
  author, source URL, license, and modification note.
- **Forbidden:** asset rips, leaked content, unlicensed textures/models/fonts/audio, copied
  characters or UI from another game, paid asset marketplaces, and any source that requires a
  payment card or a paid subscription.
- **Same-origin only:** the app serves assets from `apps/web/public/assets/` through the Vite dev
  server or the built web bundle. Do not load models, textures, or HDRIs from a third-party URL at
  runtime.
- **No user-generated assets:** there is no upload, URL import, or custom texture path.
- **No secrets in assets:** asset files must not contain credentials, tokens, personal data, or
  unexpected embedded scripts. Inspect downloaded files before committing.
- **Attribution is part of the change:** a new asset is not complete until the manifest, notices,
  and verifier all agree.

## Current inventory

Phase 3.1 ships six CC0 files totalling 4.53 MiB under `apps/web/public/assets/`:

| Asset                  | Author             | Source                                                       | License | File(s)                                                                                              |
| ---------------------- | ------------------ | ------------------------------------------------------------ | ------- | ---------------------------------------------------------------------------------------------------- |
| Animated Human         | Quaternius         | Poly Pizza / Quaternius                                      | CC0 1.0 | `models/characters/humanoid.glb`                                                                     |
| Bench                  | Quaternius         | Poly Pizza / Quaternius                                      | CC0 1.0 | `models/props/bench.glb`                                                                             |
| Grass Ground           | Charlotte Baglioni | [Poly Haven](https://polyhaven.com/a/grass_ground)           | CC0     | `textures/grass/grass_ground_diff_1k.jpg`, `grass_ground_nor_gl_1k.jpg`, `grass_ground_rough_1k.jpg` |
| Kiara 7 Late-Afternoon | Greg Zaal          | [Poly Haven](https://polyhaven.com/a/kiara_7_late-afternoon) | CC0     | `hdri/kiara_7_late-afternoon_1k.hdr`                                                                 |

The GLB files are glTF 2.0 binary containers with no `extensionsUsed` or `extensionsRequired`.
`humanoid.glb` contains Idle and Walk clips, plus Run, Jump, Punch, Death, Working, and
ArmatureAction.002. The Phase 3.1 evidence recorded byte-identical Poly Pizza GLBs and matching Poly
Haven MD5 values.

No Mixamo files are shipped to the browser. Remy (male) and Kate (female) Mixamo source characters and
70 animation clips are present under `assets-src/mixamo/` and have been reviewed, but they are not
integrated. They are not part of `apps/web/public/assets/`, the production bundle, or the attribution
table above. The [asset review](../reviews/TASK-003/mixamo-assets-review.md) records the inventory and
recommends conversion/retargeting to optimized GLBs before integration. The approved direction is that
both characters become selectable player presets with detailed color customization and a live 3D
preview; a validated appearance/protocol extension is required before implementation. The shipped
Quaternius humanoid remains a pipeline probe, not the final character.

## Asset sources and provenance

The canonical machine-readable inventory is
[`assetManifest.ts`](../../apps/web/src/game/loaders/assetManifest.ts). It carries title, author,
source URL, original source when applicable, license, license URL, modifications, file paths, texture
variants, and required clips. The human-readable attribution is
[`THIRD_PARTY_NOTICES.md`](../../THIRD_PARTY_NOTICES.md).

`scripts/verify-assets.mjs` checks that:

- every manifest path exists under `apps/web/public` and has a valid signature;
- GLBs are glTF 2.0 with no required extensions and include the required clips;
- textures are JPEGs with plausible dimensions;
- the HDR is a Radiance file;
- the total stays under the current 15 MiB phase budget and each file stays under 5 MiB;
- the notices reference every file, title, author, and source;
- `.gitignore` and `.containerignore` do not exclude the public asset directory.

The verifier is a local script and is not yet wired into `pnpm check` or CI. Run it explicitly after
an asset change. Wiring it into the gate is a known follow-up, not a current guarantee.

## Loaders and probe

| File                     | Role                                                                                        |
| ------------------------ | ------------------------------------------------------------------------------------------- |
| `useAssetGLTF.ts`        | Suspense cache wrapper, clone with `SkeletonUtils`, explicit disposal, bind-pose fit.       |
| `GLTFModel.tsx`          | Static cloned GLB with shadow setup and a visible error fallback.                           |
| `AssetErrorBoundary.tsx` | Suspense + error boundary helper with a reset key.                                          |
| `usePBRMaterial.ts`      | Selects the 1K/2K texture variant, sets sRGB/linear maps, repeat, anisotropy, and disposal. |
| `AssetProbe.tsx`         | Dev-only `?assetProbe=1` scene: humanoid Idle/Walk, bench, grass PBR ground, 1K HDRI.       |

Draco and Meshopt are disabled so the loader never fetches a cross-origin decoder. The probe is
lazy-loaded and compiled out of production builds; the normal plaza does not import it. The asset
paths are copied into `dist/assets/` by Vite, not bundled into the JavaScript.

## Scale guardrails

- The current verifier enforces a 15 MiB phase budget and a 5 MiB per-file cap. The TASK-003 spec sets
  a broader ~30 MB download ceiling for the eventual asset library; the current phase budget is the
  one actually enforced.
- Prefer compressed GLB, 1K textures for the working set, and lazy loading. Do not ship an asset just
  because it is free.
- Large binary files belong in the public asset directory only when the manifest and notices are
  updated in the same change.
- Git LFS is not configured. The decision is deferred until the asset directory approaches the
  repository size limit; do not add LFS without approval.
- Do not add a CDN or paid asset host. The app serves assets from its own origin.

## Intake checklist

1. Identify the asset and confirm its license on the source page. Save the source URL and author.
2. Inspect the file: valid GLB/PNG/JPEG/HDR, no unexpected extensions, no embedded scripts or
   credentials.
3. Place it under the appropriate `apps/web/public/assets/` subdirectory.
4. Add a typed entry to `assetManifest.ts` with title, author, source, license, modifications, path,
   and required clips or texture variants.
5. Update `THIRD_PARTY_NOTICES.md` with the same attribution.
6. Run `node scripts/verify-assets.mjs`; fix any signature, clip, notice, or budget failure.
7. Run the web tests and build:
   `npx pnpm --filter @the-simsis/web test` and `npx pnpm --filter @the-simsis/web build`.
8. Confirm the production bundle does not include the dev probe and that the asset is copied under
   `dist/assets/`.
9. Update [Rendering and performance](rendering-performance.md) and, when the look changes,
   [07 — Art Bible](../game/art-bible.md).

## Verification

```sh
node scripts/verify-assets.mjs
npx pnpm --filter @the-simsis/web test
npx pnpm --filter @the-simsis/web build
```

Phase 3.1 evidence:

- [Asset pipeline evidence](../reviews/TASK-003/phase-3.1-evidence.md)
- [Phase 3.1 review](../reviews/TASK-003/phase-3.1-review.md)

The review approved the pipeline and recorded follow-ups for the paused Phase 3.2 work, including
cache disposal, phase-aware budgets, and provenance notes. Those follow-ups are tracked in the task
record; they do not change the fact that the pipeline is approved for Phase 3.1.

## Related sources

- [`assetManifest.ts`](../../apps/web/src/game/loaders/assetManifest.ts) — canonical asset inventory.
- [`THIRD_PARTY_NOTICES.md`](../../THIRD_PARTY_NOTICES.md) — human-readable attribution.
- [`verify-assets.mjs`](../../scripts/verify-assets.mjs) — signatures, clips, notices, and budget.
- [`useAssetGLTF.ts`](../../apps/web/src/game/loaders/useAssetGLTF.ts),
  [`usePBRMaterial.ts`](../../apps/web/src/game/loaders/usePBRMaterial.ts), and
  [`AssetProbe.tsx`](../../apps/web/src/game/dev/AssetProbe.tsx) — loaders and probe.
- [TASK-003 visual upgrade spec](../specs/TASK-003-visual-upgrade.md) — paused asset policy and phases.
- [Mixamo asset review](../reviews/TASK-003/mixamo-assets-review.md) — user-provided source inventory and
  conversion recommendations.
- [Architecture handbook](../LIFE_SIMULATOR_AI_ARCHITECTURE.md) — asset hosting and zero-cost rules.
- [07 — Art Bible](../game/art-bible.md) — visual target and avoid list.
