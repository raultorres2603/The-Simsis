# Rendering and Performance

> **Status:** living
> **Owner:** engineering
> **Last reviewed:** 2026-12-05
> **Source of truth:** `apps/web/src/game/GameCanvas.tsx`, `apps/web/src/game/settings/GraphicsConfig.ts`
> **Related spec:** `docs/specs/TASK-003-visual-upgrade.md`, `docs/specs/TASK-003-character-selection.md`, `docs/specs/TASK-004-documentation-system.md`
> **Related code:** `apps/web/src/game/scene/Lighting.tsx`, `apps/web/src/game/scene/Characters.tsx`, `apps/web/src/game/settings/GraphicsEffects.tsx`

## Purpose

Record what the browser actually renders today, how high-frequency state stays out of React, what
the graphics tiers change, and which performance claims are measured versus inferred. TASK-003
Phases 3.2–3.5 and the Remy/Kate character extension are implemented and approved by independent
review (2026-12-05). Target-GPU frame rates are not measured yet.

## Current renderer

`GameCanvas` creates one React Three Fiber `Canvas` with an orthographic camera. The renderer reads
the persisted graphics tier and derives the canvas and effect settings from it.

| Setting          | Current value                                                                                                    |
| ---------------- | ---------------------------------------------------------------------------------------------------------------- |
| Camera           | Orthographic; initial position `[23, 27, 23]`, zoom `48`, near `0.1`, far `200`                                  |
| Camera follow    | `CameraRig` follows 32% of the local player position and smooths toward it.                                      |
| Zoom             | Multiplier clamped to `0.72–1.9`; base zoom depends on viewport size.                                            |
| Shadows          | Tiered: basic/hard at Low, percentage/PCF above Low; shadow-map size `512`/`1024`/`2048`/`4096`.                 |
| Shadow camera    | Orthographic `[-24, 24, 24, -24, 1, 80]`; bias `-0.0004`, normal bias `0.025`.                                   |
| DPR              | `[1, dprCap]` with `1.0`/`1.5`/`1.75`/`1.75` per tier.                                                           |
| Background       | Sky color `#cfe6f3`; matching fog from near `55` to far `80`/`100`/`115`/`130`.                                  |
| Antialiasing     | Enabled.                                                                                                         |
| Power preference | `high-performance`.                                                                                              |
| Post-processing  | Low none; Medium/High/Ultra use `EffectComposer` with ACES tone mapping plus tiered Bloom/SSAO/Vignette.         |
| Environment map  | 1K Kiara late-afternoon HDRI on Medium/High/Ultra; Low disables it and keeps ambient `0.16` + hemisphere `0.32`. |
| Physics          | None; movement uses the shared world functions.                                                                  |

The scene composition is `Lighting`, `Ground`, `DistantScene`, `Fountain`, `Cafe`, `Residence`,
`House`, `Playground`, `Nature`, `StreetFurniture`, `Npcs`, `PlayerAvatar`, `RemoteAvatars`, and
`CameraRig`.

## Graphics tiers

The frozen table in [`GraphicsConfig.ts`](../../apps/web/src/game/settings/GraphicsConfig.ts) is the
source of truth. The values below summarize it; code wins if they drift.

| Parameter                | Low     | Medium  | High        | Ultra     |
| ------------------------ | ------- | ------- | ----------- | --------- |
| Shadow map               | 512     | 1024    | 2048        | 4096      |
| Shadow type              | `hard`  | `pcf`   | `pcf`       | `pcss`    |
| Texture scale            | 0.5     | 1.0     | 1.0         | 1.0       |
| HDRI enabled             | No      | Yes     | Yes         | Yes       |
| HDRI resolution config   | 1K      | 1K      | 2K*         | 2K*       |
| SSAO                     | Off     | Low (8) | Medium (16) | High (32) |
| Bloom                    | Off     | Subtle  | Medium      | Full      |
| Vignette                 | Off     | Off     | Subtle      | Medium    |
| Point lights             | 0       | 0       | 4           | 6         |
| Shadow point lights      | 0       | 0       | 0           | 2         |
| Fog far                  | 80      | 100     | 115         | 130       |
| Character LOD (full/low) | 0 / 0** | 20 / 35 | 20 / 35     | 25 / 45   |
| Character cap            | 5       | 10      | 15          | 20        |
| DPR cap                  | 1.0     | 1.5     | 1.75        | 1.75      |
| Anisotropy               | 1       | 4       | 8           | 16        |
| Post-processing          | Off     | On      | On          | On        |
| Target FPS               | 30      | 30      | 60          | 60        |

\* The 2K HDRI is not shipped. High/Ultra keep the 2K config label and the stronger environment
intensity (`0.6`) but load the 1K file; Medium uses `0.55`. Low disables the HDRI.

\** `[0, 0]` is the capsule-only mode: every character allowed by the Low cap keeps a palette
silhouette and is never hidden by distance.

Two configuration details matter when reviewing the renderer:

- Three r186+ removed `PCFSoftShadowMap`. `GameCanvas` maps the `hard` tier to `shadows="basic"` and
  every other tier to `"percentage"` (PCF). The Ultra `pcss` value therefore falls back to the PCF
  path; it is not a separate PCSS implementation.
- The config also carries `lodDistances` for environment LOD, but the current scene does not run a
  separate environment LOD system beyond fog and the existing distant scene. Character LOD is the
  implemented distance system.

### Effects pipeline

`GraphicsEffects` mounts no composer for Low. For the other tiers it renders:

| Tier   | Effects                                                        |
| ------ | -------------------------------------------------------------- |
| Medium | Bloom subtle (`0.15`), SSAO low (8 samples), ACES tone mapping |
| High   | Bloom medium (`0.2`), SSAO medium (16), Vignette subtle, ACES  |
| Ultra  | Bloom full (`0.25`), SSAO high (32), Vignette medium, ACES     |

The values are static: there is no bloom pulse, exposure adaptation, or animated vignette. That is
why the pipeline needs no separate `prefers-reduced-motion` branch; reduced-motion still applies to
HUD motion.

## Scene materials and lighting

- **Ground:** a 96 × 96 grass plane uses the 1K Poly Haven grass PBR set with a `#b4f0c4` tint and a
  `32 × 32` repeat. The pavement circle, rings, and five path segments use procedural
  albedo/normal/roughness maps at `512 * textureScale` (minimum `128`) with tier anisotropy. The
  procedural grass texture remains the error fallback.

  **Partial deviation:** AC-06 asks texture resolution to match the graphics setting. All four tiers
  use the same 1K grass PBR set; only the procedural pavement follows `textureScale`. This is a
  partial deviation, accepted to keep the 15 MiB asset budget. Do not claim tier-matched grass
  resolution.

- **Lighting:** the 1K HDRI provides ambient and reflections; environment intensity is `0.6` for
  High/Ultra and `0.55` for Medium. Ambient is `0.16`, the hemisphere fill is `0.32`, the warm sun is
  `2.25` at `[14, 22, 10]` (`#fff2d8`), and the cool fill is `0.24` at `[-12, 10, -10]`
  (`#bcdcff`). Low disables the HDRI entirely; ambient `0.16` and hemisphere `0.32` remain. The
  `0.85` hemisphere fallback exists only inside the enabled-HDRI `AssetBoundary`, while the HDRI is
  loading or has failed; it is not the Low-tier lighting.
- **Buildings and props:** the café, residence, house, and playground use procedural plaster, stone,
  and shingle PBR material sets. Three benches use `bench.glb` with a procedural fallback. The
  fountain uses stone PBR materials and an animated water normal map.
- **Vegetation:** nine trees and seven bushes use layered procedural canopies; four flower beds add
  60 instanced flowers, three wild patches add 52, and 160 grass tufts use one instanced mesh.
- **Distant scene:** twelve simplified houses, two roads, sidewalks, lane markings, and four looping
  cars remain procedural and outside the walkable bounds.
- **Characters:** rigged Remy/Kate GLBs with `MeshStandardMaterial` clones for palette tinting; see
  the next section.
- **HUD:** DOM/CSS over the canvas, plus drei `Html` overlays for name tags, speech bubbles, and the
  café sign.

The 1K HDRI is the only environment map shipped. A 2K map would push the asset budget close to the
15 MiB verifier limit and is not part of this build.

## Character runtime

`CharacterModel` loads a character GLB plus separate idle, walk, and run GLBs through the Phase 3.1
loader cache. The character GLB's embedded character clip (source name `mixamo.com`, renamed `Idle`)
is a seated pose and is not played; idle comes from `remy-idle.glb` / `kate-idle.glb`.

- **Fit:** every preset is fitted to `1.75` world units with `computeModelFit`; Diego's `0.82` scale
  is applied outside the fit group.
- **Retargeting:** only quaternion tracks are kept. Root translation and scale are dropped,
  `_$AssimpFbx$_Rotation` helper targets fall back to the base bone, unresolved tracks are ignored,
  and duplicates keep the exact target.
- **Mixer:** Idle/Walk/Run with a `0.2` s crossfade. Run requires `4.2` units/s for `0.25` s; current
  movement is `3.4`, so normal play uses Walk. Missing clips degrade Run → Walk → Idle.
- **Tinting:** body/skin keeps its face map; hair, top, bottom, and shoes clone materials, remove the
  albedo map, and set the palette color. Eyes and eyelashes keep the original material. Skin
  roughness is `0.75`, hair `0.65`, clothing/shoes `0.85`; metalness is `0`.
- **Shadows:** body, hair, and clothing cast shadows; eyes and eyelashes receive but do not cast.
  Skinned meshes set `frustumCulled = false`; non-skinned geometry recomputes its bounding sphere.
- **LOD:** local player always full. Non-local characters use the tier distances with 2-unit
  hysteresis, checked four times per second. Low is a palette capsule with no mixer update; beyond
  the low distance the character is hidden. Name tags and bubbles hide with it. The low silhouette
  is a few hundred triangles and uses no new asset.
- **Count cap:** the local player occupies one slot; only the nearest `cap - 1` NPC/remote candidates
  are drawn. The order is sampled at 0.25 s from mutable runtime positions. Cap-excluded characters
  are hidden (no character draw calls), and their tags/bubbles are not rendered. Independently, the
  scene renders at most nine remotes because the room admits ten players.
- **Fallback:** every character subtree uses `AssetBoundary` with the procedural `AvatarModel` as both
  the loading and error fallback; the reset key includes the character, idle, walk, and run paths.

## High-frequency state

The renderer keeps world state out of React:

| State                         | Where it lives                                | React involvement                                        |
| ----------------------------- | --------------------------------------------- | -------------------------------------------------------- |
| Local position and rotation   | `localPlayerRuntime` mutable object           | A throttled minimap sample writes `localPosition`.       |
| Local movement keys           | `useKeyboard` ref                             | Only the panel-open boolean is subscribed.               |
| Remote positions and motion   | `remoteRuntime` map                           | Roster changes come from the room store.                 |
| Character animation phase     | `useFrame`, mixer, and refs                   | None per frame.                                          |
| Character LOD level           | Throttled local state                         | One write at most every `0.25` s when a threshold moves. |
| Character nearest-first order | Mutable module store + `useSyncExternalStore` | Re-sorted at most every `0.25` s.                        |
| Camera position and zoom      | `useFrame` mutating the R3F camera            | Store changes only for zoom/reset.                       |
| Network snapshots             | About 10 Hz from `PlayerAvatar`               | None; the client sends imperatively.                     |
| Minimap sample                | About every `0.14` s                          | One store write.                                         |
| Debug FPS overlay             | Dev-only DOM refs and `useFrame` sampler      | No React state; compiled out of production.              |

The minimap sample is the only per-frame-adjacent React store write. Do not add another one for a
position, animation, or camera value. Add a mutable runtime field and read it inside `useFrame`
instead.

## Performance evidence and current limits

The project still targets a readable 60 fps on a mid-range integrated GPU, with the tier table
defining 30 fps targets for Low/Medium and 60 fps for High/Ultra. Those target-device numbers are
goals, not measured results.

Measured evidence on 2026-12-05:

| Check                                     | Result                                                         |
| ----------------------------------------- | -------------------------------------------------------------- |
| `npx pnpm test`                           | Web 42, game-config 17, validation 9; all passed               |
| `npx pnpm --filter @the-simsis/web build` | `dist/assets/index-*.js` 1,694.76 kB / 473.60 kB gzip          |
| `node scripts/verify-assets.mjs`          | 14 files, 10.35 MiB total, all checks passed                   |
| `npx pnpm check`                          | Exit 0 (format, docs, lint, typecheck, tests, build)           |
| Container smoke                           | Passed; web/API/game-server health 200 and room join succeeded |
| Production bundle search for `debugFps`   | 0 matches; the dev FPS overlay is excluded                     |
| Production bundle search for `assetProbe` | 0 matches; the dev probe is excluded                           |

The available FPS measurements come from headless Chrome using SwiftShader, not from the reference
GPUs. Low measured roughly `7.8` fps and Medium roughly `4.3` fps in that software renderer. Those
numbers are instrumentation-only and must not be presented as Intel UHD 620, Iris Xe, GTX 1650, or
RTX 3060 results. The reference-GPU acceptance targets remain unmeasured until suitable hardware is
available.

Other current limits:

- The tier config includes environment `lodDistances`, but no separate environment LOD system consumes
  them yet; fog and the existing distant scene provide the current horizon treatment.
- The 2K HDRI is not shipped; High/Ultra use the 1K file at the stronger intensity.
- The character GLBs are shipped at float precision with WebP textures, not
  `KHR_mesh_quantization`; the animation GLBs keep float keyframes and use no geometry/texture
  compression. This was a recorded deviation to keep bind-pose fitting correct. The files remain
  inside the 5 MiB per-file and 15 MiB total budgets.
- Raw Mixamo sources remain in prior Git history (about 124 MB) even though the current tree and
  container context exclude them; removing history requires an unauthorized destructive rewrite.
- A pre-existing drei `Html` StrictMode development warning remains. It is dev-only and independent
  of TASK-003.

## Debug FPS overlay

Development builds support:

```text
http://localhost:5173/?debugFps=1
```

The overlay shows a smoothed frame rate and the renderer draw-call count. The sampler writes text
content through DOM refs, not React state. The module is lazy-loaded behind `import.meta.env.DEV` and
is absent from the production bundle.

## Profiling guidance

1. Run `npx pnpm --filter @the-simsis/web build` and serve the production build; the dev server is not
   a performance measurement.
2. Use `?debugFps=1` in a development build for a quick signal, then use the browser performance
   panel for frame time, draw calls, triangles, texture memory, and garbage-collection pauses.
3. Record a walk, a zoom, a chat open/close, a panel open, and a graphics-tier switch. Note that a
   tier change reconfigures shadows, DPR, fog, materials, lights, and the effect composer without a
   page reload.
4. Test at 1440 × 900 and at a 390 × 844 viewport. Confirm the HUD does not push the scene into a
   pathological resize path.
5. Check the network cadence: movement stays near 10 Hz, chat sends only on submit, and no new message
   type is added for a visual-only effect.
6. Run `node scripts/verify-assets.mjs` after any asset change; it checks signatures, clips,
   attribution coverage, extension allowlist, raw-source ignore, and the current budget.

Do not add a performance library or a paid profiling service. Browser dev tools and the existing
signals are sufficient for this prototype.

## Verification

```sh
npx pnpm --filter @the-simsis/web typecheck
npx pnpm --filter @the-simsis/web build
node scripts/verify-assets.mjs
```

Inspect [`GameCanvas.tsx`](../../apps/web/src/game/GameCanvas.tsx),
[`GraphicsConfig.ts`](../../apps/web/src/game/settings/GraphicsConfig.ts),
[`GraphicsEffects.tsx`](../../apps/web/src/game/settings/GraphicsEffects.tsx),
[`Lighting.tsx`](../../apps/web/src/game/scene/Lighting.tsx),
[`Characters.tsx`](../../apps/web/src/game/scene/Characters.tsx), and
[`CameraRig.tsx`](../../apps/web/src/game/systems/CameraRig.tsx) to confirm the renderer, shadow,
DPR, LOD, and data-flow claims above.

## Related sources

- [`GameCanvas.tsx`](../../apps/web/src/game/GameCanvas.tsx) — canvas, camera, DPR, shadows, fog,
  effects, and suspense.
- [`GraphicsConfig.ts`](../../apps/web/src/game/settings/GraphicsConfig.ts) — the authoritative tier
  table.
- [`GraphicsEffects.tsx`](../../apps/web/src/game/settings/GraphicsEffects.tsx) — Bloom, SSAO,
  Vignette, and ACES presets.
- [`CameraRig.tsx`](../../apps/web/src/game/systems/CameraRig.tsx) — follow, zoom, reset, and
  imperative camera updates.
- [`Lighting.tsx`](../../apps/web/src/game/scene/Lighting.tsx) — HDRI, sun, fill, and shadow setup.
- [`Ground.tsx`](../../apps/web/src/game/scene/Ground.tsx) and
  [`textures.ts`](../../apps/web/src/game/textures.ts) — PBR grass and procedural pavement.
- [`CharacterModel.tsx`](../../apps/web/src/game/scene/CharacterModel.tsx),
  [`characterAnimation.ts`](../../apps/web/src/game/scene/characterAnimation.ts), and
  [`characterTint.ts`](../../apps/web/src/game/scene/characterTint.ts) — character rendering,
  animation, tinting, and LOD.
- [`assetManifest.ts`](../../apps/web/src/game/loaders/assetManifest.ts) and
  [`FpsCounter.tsx`](../../apps/web/src/game/dev/FpsCounter.tsx) — asset inventory and dev-only
  counter.
- [TASK-003 visual upgrade spec](../specs/TASK-003-visual-upgrade.md) and
  [character-selection spec](../specs/TASK-003-character-selection.md) — tier and character scope.
- [Phase 3.4 evidence](../reviews/TASK-003/phase-3.4-evidence.md) and
  [Phase 3.5 evidence](../reviews/TASK-003/phase-3.5-evidence.md) — tier and LOD evidence.
- [TASK-001 completion spec](../specs/TASK-001-completion.md) — the original performance constraints.
- [Assets and licensing](assets-licensing.md) — asset budget and verification.
