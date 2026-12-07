# TASK-003 Phase 3.1 — Asset Pipeline Evidence

Date: 2026-12-05
Scope: asset intake, manifest, license-safe loaders, dev-only probe, attribution, verification.
Status: approved by independent review (2026-12-05).

## Asset inventory

All files live under `apps/web/public/assets/`. Total size is 4.53 MiB.

| Asset                  | Author             | Source                                                                  | License | File(s)                                     | Size        | SHA-256                                                            |
| ---------------------- | ------------------ | ----------------------------------------------------------------------- | ------- | ------------------------------------------- | ----------- | ------------------------------------------------------------------ |
| Animated Human         | Quaternius         | <https://poly.pizza/m/c3Ibh9I3udk> (original: <https://quaternius.com>) | CC0 1.0 | `models/characters/humanoid.glb`            | 698,560 B   | `ce4d543e82e455d5a1253798c9759f12b9eec74929ddbca464447eeaa3a42c5d` |
| Bench                  | Quaternius         | <https://poly.pizza/m/jLxjFxFRpw> (original: <https://quaternius.com>)  | CC0 1.0 | `models/props/bench.glb`                    | 21,952 B    | `9e923fef29388cca35f8eb473e95bc5ef32fea733682e9e54b6b944e3c055204` |
| Grass Ground           | Charlotte Baglioni | <https://polyhaven.com/a/grass_ground>                                  | CC0     | `textures/grass/grass_ground_diff_1k.jpg`   | 876,584 B   | `a79cc5ed65af0f80261b39a383b64a8c5272c5144d724deb43dbc29f0e4cd19b` |
| Grass Ground normal    | Charlotte Baglioni | <https://polyhaven.com/a/grass_ground>                                  | CC0     | `textures/grass/grass_ground_nor_gl_1k.jpg` | 1,310,516 B | `7000e2ccd479bb7b66dcdf4faef7b47554324566886314ca620cbf03e274e826` |
| Grass Ground roughness | Charlotte Baglioni | <https://polyhaven.com/a/grass_ground>                                  | CC0     | `textures/grass/grass_ground_rough_1k.jpg`  | 328,190 B   | `111341f948b7e073edf7ac6add8777e1bf10df8959400df3863243e89bbc8c08` |
| Kiara 7 Late-Afternoon | Greg Zaal          | <https://polyhaven.com/a/kiara_7_late-afternoon>                        | CC0     | `hdri/kiara_7_late-afternoon_1k.hdr`        | 1,510,522 B | `d17787e1e404b601e2ec5a2e5910aa739130ad25477d1da8220cec4ca7291eb5` |

The GLB files are glTF 2.0 binary containers with no `extensionsUsed` or `extensionsRequired`.
`humanoid.glb` contains eight clips: ArmatureAction.002, Death, Idle, Jump, Punch, Run, Walk, and
Working (source names carry the `Human Armature|` prefix). The Poly Haven MD5 values from the API
match the downloaded files exactly.

Mixamo was not used because it requires an Adobe account login that the environment does not have.
No Mixamo rip is present. The CC0 Quaternius humanoid supplies Idle and Walk for this phase; the
Mixamo swap path is documented in `THIRD_PARTY_NOTICES.md`.

## Loader and probe design

- `apps/web/src/game/loaders/assetManifest.ts` — typed entries with title, author, source URL,
  license, modifications, paths, texture variants, and required clips. Also exports a spec-shaped
  manifest, flat entries, path helpers, and resolution fallback.
- `apps/web/src/game/loaders/useAssetGLTF.ts` — wraps `useGLTF` with Suspense, caches the parsed
  source, clones with `SkeletonUtils` for skinned instances, explicitly disposes object graphs and
  clears the suspense cache, and computes static bind-pose fit without double-counting armature
  scale. Draco/Meshopt are disabled so no cross-origin decoder is fetched.
- `apps/web/src/game/loaders/GLTFModel.tsx` — renders a static cloned GLB with shadow setup and a
  visible wireframe error fallback.
- `apps/web/src/game/loaders/AssetErrorBoundary.tsx` — Suspense + error boundary helper with a
  reset key and a visible placeholder.
- `apps/web/src/game/loaders/usePBRMaterial.ts` — selects the requested 1K/2K variant with fallback,
  sets albedo to sRGB and normal/roughness to linear, configures repeat wrapping, anisotropy, and a
  fully map-driven roughness material; disposes the material on unmount and exposes texture-set
  disposal.
- `apps/web/src/game/dev/AssetProbe.tsx` — lazy, dev-only probe behind `import.meta.env.DEV` and
  `?assetProbe=1`. It renders the humanoid twice (Idle and Walk), the bench, the 1K grass PBR ground,
  and the 1K HDRI environment with a directional sun. It is not rendered in the normal plaza or in
  production builds.

`App.tsx` only gained the dev/query guard and lazy probe branch. The normal plaza path is unchanged.

## Verification commands and results

| Command                                          | Result                                                                                                            |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------- |
| `node scripts/verify-assets.mjs`                 | All checks passed: 6 files, signatures valid, required clips present, notice coverage complete, 4.53 MiB / 15 MiB |
| `npx pnpm --filter @the-simsis/web typecheck`    | Passed                                                                                                            |
| `npx pnpm --filter @the-simsis/web test`         | Passed: 2 files, 9 tests                                                                                          |
| `npx pnpm --filter @the-simsis/web build`        | Passed; all six assets copied under `dist/assets/`; probe code and asset paths absent from the JS bundle          |
| `npx pnpm exec prettier --check <touched files>` | All matched files use Prettier style                                                                              |
| `npx pnpm exec eslint <touched files>`           | Passed                                                                                                            |
| `npx pnpm lint`                                  | Passed                                                                                                            |
| `npx pnpm typecheck`                             | Passed: 6 packages                                                                                                |
| `npx pnpm test`                                  | Passed: game-config 7, validation 3, web 9                                                                        |
| `npx pnpm build`                                 | Passed: web, API, and game-server dry-run builds                                                                  |
| `npx pnpm format:check`                          | Fails only on pre-existing `docs/specs/TASK-003-visual-upgrade.md` and `README.md`; all Phase 3.1 files pass      |
| `podman build -t the-simsis-dev:phase31 .`       | Succeeded                                                                                                         |
| `podman run --rm the-simsis-dev:phase31 ...`     | Confirmed all six assets, `THIRD_PARTY_NOTICES.md`, and the manifest inside the image                             |

The built web bundle is `dist/assets/index-B7SjiCrC.js` at 1,373.53 kB (374.54 kB gzip). Searching
it for `assetProbe`, `ASSET PROBE`, `kiara_7_late-afternoon`, and `grass_ground` returns zero
matches, confirming the probe is tree-shaken out of production. `dist/` is 6.1 MiB, of which 4.53
MiB is the copied public asset set. `.containerignore` and `.gitignore` do not exclude
`apps/web/public/assets`.

## Screenshots

| File                                                         | Notes                                                                                                                                                                                    |
| ------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `docs/reviews/TASK-003/phase-3.1-probe-desktop-1440x900.png` | 1440×900 headless Chrome, SwiftShader WebGL2; humanoids in Idle and Walk poses, bench, PBR grass, HDRI background; 0 console errors, 0 exceptions, 0 HTTP errors, 0 failed loads         |
| `docs/reviews/TASK-003/phase-3.1-plaza-no-regression.png`    | 1440×900 normal plaza with the existing procedural scene and HUD; no probe overlay. The game server was not running, so the connection chip shows the expected local/reconnecting state. |

The probe requested exactly the six manifest asset URLs with HTTP 200 responses. The overlay reported
`loaded 8/8 resources` because Three's loading manager also counts internal loader requests; the
manifest itself lists six files.

## Environment limitation

Default headless Chrome on this machine selected the NVIDIA Vulkan path and rendered all lit
(`MeshStandardMaterial`) surfaces black, while unlit meshes and the DOM rendered normally. This is a
headless GPU-path issue, not an application issue: the same probe rendered correctly in headful Chrome
using Intel Mesa. The final screenshot was captured in headless Chrome forced to SwiftShader by
launching the flatpak with the bundled ICD:

```sh
flatpak run --command=sh com.google.Chrome -c \
  'export VK_ICD_FILENAMES=/app/extra/vk_swiftshader_icd.json; \
   export VK_DRIVER_FILES=/app/extra/vk_swiftshader_icd.json; \
   exec /app/extra/chrome --no-sandbox --headless=new --remote-debugging-port=9222 \
     --user-data-dir=/home/raultorraco/.var/app/com.google.Chrome/config/simsis-sw \
     --no-first-run --no-default-browser-check --enable-unsafe-swiftshader about:blank'
```

WebGL then reported `ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)), SwiftShader driver)`.

## Known limitations and follow-ups

- Only a representative 1K asset set is included. The 2K HDRI/texture variants, Mixamo replacement,
  KTX2 compression, and the full 35–50 asset library are later phases.
- `usePBRMaterial` configures tiling on the suspense-cached texture objects. A future surface that
  needs different tiling for the same texture set must clone the maps or use a dedicated set.
- `disposeAssetCache` and `disposePBRTextureAsset` are explicit teardown utilities; call them only
  after all instances have unmounted.
- No new dependencies, no post-processing, no settings store/UI, no server/network/HUD/i18n changes,
  no commits, pushes, or deployments were made.
