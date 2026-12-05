# TASK-003 Phase 3.4 — Graphics Settings and Post-Processing Evidence

Date: 2026-12-05
Scope: four-tier graphics config, persisted setting, Settings panel block, dynamic renderer switching,
post-processing, and dependency intake.
Status: implemented; approved by independent review (2026-12-05).

## Tier table

`apps/web/src/game/settings/GraphicsConfig.ts` holds a frozen table. The test suite copies the values
independently and asserts equality, so a silent drift fails a test.

| Parameter                | Low   | Medium | High   | Ultra  |
| ------------------------ | ----- | ------ | ------ | ------ |
| Shadow map               | 512   | 1024   | 2048   | 4096   |
| Shadow type              | hard  | pcf    | pcf    | pcss   |
| Texture scale            | 0.5   | 1.0    | 1.0    | 1.0    |
| HDRI enabled             | no    | yes    | yes    | yes    |
| HDRI resolution config   | 1k    | 1k     | 2k*    | 2k*    |
| SSAO                     | off   | low    | medium | high   |
| Bloom                    | off   | subtle | medium | full   |
| Vignette                 | off   | off    | subtle | medium |
| Point lights             | 0     | 0      | 4      | 6      |
| Shadow-casting lights    | 0     | 0      | 0      | 2      |
| Fog far                  | 80    | 100    | 115    | 130    |
| Character LOD (full/low) | 0/0** | 20/35  | 20/35  | 25/45  |
| Character cap            | 5     | 10     | 15     | 20     |
| DPR cap                  | 1.0   | 1.5    | 1.75   | 1.75   |
| Anisotropy               | 1     | 4      | 8      | 16     |
| Post-processing          | off   | on     | on     | on     |
| Target FPS               | 30    | 30     | 60     | 60     |

\* The 2K HDRI is not shipped. High/Ultra keep the 2K config label and use the 1K map at environment
intensity `0.6`; Medium uses `0.55`; Low disables the HDRI.

\** `[0, 0]` is capsule-only: every character allowed by the Low cap keeps a palette silhouette and is
never hidden by distance.

## Implementation

- `GameCanvas` reads the persisted `graphics` setting and derives DPR, `shadows` (`basic` for hard,
  `percentage` for the other tiers), fog far, and the effect composer. Three r186+ removed
  `PCFSoftShadowMap`; the Ultra `pcss` config therefore falls back to the PCF/percentage path rather
  than a separate PCSS implementation.
- `Lighting` reads the tier for shadow-map size and applies `shadow-radius` only on non-hard tiers. It
  always loads `kiara_7_late-afternoon_1k.hdr` when HDRI is enabled; no 2K request is made.
- `Ground` scales the procedural pavement texture from `textureScale` and caps anisotropy at the
  renderer's maximum.
- `StreetFurniture` adds warm point lights only on High/Ultra, up to `maxPointLights`; Ultra marks the
  first two as shadow casters.
- `Characters` uses the tier character LOD/count values; Phase 3.5 evidence covers the nearest-first
  cap.
- `GraphicsEffects` mounts no composer on Low. Medium/High/Ultra add ACES tone mapping plus Bloom,
  SSAO, and Vignette presets. The values are static, so no effect animation needs a
  `prefers-reduced-motion` branch.
- The store adds `graphics` and `setGraphics` to the existing persist entry (`the-simsis-preferences`,
  `version: 1`) and validates the hydrated value with `isGraphicsSetting`. The first-load default is
  Low when `navigator.hardwareConcurrency <= 4`, otherwise Medium.
- `SettingsPanel` adds a labeled Graphics block with four `aria-pressed` buttons and the localized
  description. Changing the tier applies immediately and persists; it does not reload the page or
  disconnect the room.
- Dependencies: `@react-three/postprocessing@^3.2.2` and its peer `postprocessing@^6.39.6`. The
  implementation run measured the bundle delta at +148.5 kB raw / +47.0 kB gzip.

## Commands and results

| Command                                                                                      | Result                                                                        |
| -------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `npx pnpm --filter @the-simsis/web exec vitest run src/game/settings/GraphicsConfig.test.ts` | 1 file, 4 tests passed (re-run 2026-12-05)                                    |
| `npx pnpm test`                                                                              | Web 42, game-config 17, validation 9; all passed (re-run 2026-12-05)          |
| `npx pnpm --filter @the-simsis/web build`                                                    | Passed; main JS 1,694.76 kB / 473.60 kB gzip (re-run 2026-12-05)              |
| `npx pnpm check`                                                                             | Exit 0 (implementation run; re-run during documentation finalization: exit 0) |
| `node scripts/verify-assets.mjs`                                                             | 14 files, 10.35 MiB, all checks passed (re-run 2026-12-05)                    |

## Browser evidence recorded during implementation

- Switching Low → Medium → High → Ultra kept `navigationCount` at `1` (no page reload).
- The room WebSocket stayed open across the switches.
- DPR measured `1.0`/`1.5`/`1.75`/`1.75` at `deviceScaleFactor: 2`.
- The Settings labels resolved in both `es` and `en`.
- The selected tier persisted after reload.
- No console errors remained after the shadow-map warning fix.
- Screenshots were captured for the Settings block and the Low/Ultra output.

These are manual/headless browser observations, not automated visual-regression assertions.

## Screenshots

- [phase-3.4-settings-1440.png](phase-3.4-settings-1440.png) — 1440 × 900 Settings panel capture with
  the four graphics tiers.
- [phase-3.4-low-1440.png](phase-3.4-low-1440.png) — 1440 × 900 Low tier output: no
  post-processing, coarse shadows, close fog.
- [phase-3.4-ultra-1440.png](phase-3.4-ultra-1440.png) — 1440 × 900 Ultra tier output: stronger
  bloom/SSAO/vignette, fine shadows, farther fog.

The screenshots show visual differences between tiers. They do not prove a frame rate.

## Known limitations

- The 2K HDRI is not shipped; High/Ultra use the 1K map at the stronger intensity.
- Ultra's `pcss` config falls back to the PCF/percentage shadow path because the current Three.js
  renderer no longer provides the former soft-shadow map type.
- The tier config carries environment `lodDistances`, but no separate environment LOD system consumes
  them yet.
- Post-processing values are static by design; no animated exposure/bloom/vignette exists.
- Target-GPU frame-rate targets are unmeasured. SwiftShader numbers are instrumentation-only.
- Independent review approved this record on 2026-12-05.
