# Rendering and Performance

> **Status:** living
> **Owner:** engineering
> **Last reviewed:** 2026-12-05
> **Source of truth:** `apps/web/src/game/GameCanvas.tsx`
> **Related spec:** `docs/specs/TASK-003-visual-upgrade.md`, `docs/specs/TASK-004-documentation-system.md`
> **Related code:** `apps/web/src/game/scene/Lighting.tsx`, `apps/web/src/game/scene/Characters.tsx`

## Purpose

Record what the browser actually renders today, how high-frequency state stays out of React, what
the current performance targets are, and which visual-performance work remains paused. TASK-003 is
paused after Phase 3.1 by user instruction. Phase 3.1 is approved; this document must not describe
unshipped effects as current.

## Current renderer

`GameCanvas` creates one React Three Fiber `Canvas` with an orthographic camera and a procedural
scene. The important settings are:

| Setting                | Current value                                                                   |
| ---------------------- | ------------------------------------------------------------------------------- |
| Camera                 | Orthographic; initial position `[23, 27, 23]`, zoom `48`, near `0.1`, far `200` |
| Camera follow          | `CameraRig` follows 32% of the local player position and smooths toward it.     |
| Zoom                   | Multiplier clamped to `0.72–1.9`; base zoom depends on viewport size.           |
| Shadows                | `shadows="soft"`; one directional light casts a 2048 × 2048 shadow map.         |
| DPR                    | `[1, 1.75]` — the device pixel ratio is capped at 1.75.                         |
| Background             | Sky color `#cfe6f3`; matching fog from near `55` to far `115`.                  |
| Antialiasing           | Enabled.                                                                        |
| Power preference       | `high-performance`.                                                             |
| Post-processing        | None.                                                                           |
| Environment map / HDRI | None in the normal plaza.                                                       |
| Physics                | None; movement uses the shared world functions.                                 |

The scene composition is `Lighting`, `Ground`, `DistantScene`, `Fountain`, `Cafe`, `Residence`,
`House`, `Playground`, `Nature`, `StreetFurniture`, `Npcs`, `PlayerAvatar`, `RemoteAvatars`, and
`CameraRig`.

## What is procedural today

- **Ground:** a 96 × 96 grass plane, a 13.4-radius pavement circle, rings, paths, and a spawn marker.
  Grass and pavement textures are generated on a canvas (256 px and 512 px class), with standard
  materials and no normal/roughness/AO maps.
- **Buildings:** café, residence, and house are assembled from dozens of primitives and rounded
  boxes. Windows use emissive materials; the café has an awning, sign, and terrace furniture.
- **Fountain:** stacked cylinders, an animated water material, expanding rings, and droplets driven
  in `useFrame`.
- **Nature:** nine trees and seven bushes from icosahedron canopies and cylinder trunks, plus 90
  instanced grass tufts.
- **Street furniture:** three benches, four lamps (each with a small point light), four flower beds,
  two café tables, and a freestanding board near the café.
- **Distant scene:** twelve simplified houses, two roads, sidewalks, lane markings, and four looping
  cars.
- **Characters:** procedural humanoids built from capsules, spheres, and rounded boxes, with idle
  breathing and a walk gait.
- **HUD:** DOM/CSS over the canvas, plus drei `Html` overlays for name tags, speech bubbles, and the
  café sign.

The normal plaza does not use the Phase 3.1 GLB, PBR, or HDRI assets. They are loaded only by the
development-only asset probe.

## High-frequency state

The renderer keeps world state out of React:

| State                       | Where it lives                      | React involvement                                  |
| --------------------------- | ----------------------------------- | -------------------------------------------------- |
| Local position and rotation | `localPlayerRuntime` mutable object | A throttled minimap sample writes `localPosition`. |
| Local movement keys         | `useKeyboard` ref                   | Only the panel-open boolean is subscribed.         |
| Remote positions and motion | `remoteRuntime` map                 | Roster changes come from the room store.           |
| Character animation phase   | `useFrame` and mutable refs         | None per frame.                                    |
| Camera position and zoom    | `useFrame` mutating the R3F camera  | Store changes only for zoom/reset.                 |
| Network snapshots           | About 10 Hz from `PlayerAvatar`     | None; the client sends imperatively.               |
| Minimap sample              | About every `0.14` s                | One store write.                                   |

The minimap sample is the only per-frame-adjacent React store write. Do not add another one for a
position, animation, or camera value. Add a mutable runtime field and read it inside `useFrame`
instead.

## Performance targets and current evidence

The project targets a readable 60 fps on a mid-range integrated GPU. The DPR cap and the absence of
post-processing are deliberate budget choices. This is a quality goal, not a measured guarantee: the
repository has no automated FPS benchmark, and headless screenshots do not prove GPU performance.

Current constraints:

- No post-processing, environment map, LOD system, or graphics settings in the normal scene.
- Four lamp point lights are part of the procedural street furniture; they are not a configurable
  lighting tier.
- Grass tufts use one `InstancedMesh`; trees, bushes, and street furniture are individual meshes.
- Characters are individual procedural groups; there is no character count cap or LOD.
- Shadows are one 2048 × 2048 map; there is no per-tier shadow setting.
- Texture memory is small because textures are canvas-generated and the only authored PBR/HDRI files
  belong to the Phase 3.1 probe.

> **In this build:** The scene is optimized for a small procedural plaza, not for the full asset
> library or the four graphics tiers. Measure before claiming a frame rate on a specific device.

## Planned graphics tiers

When TASK-003 resumes, Phase 3.4 would add a `GraphicsSetting` type with `low`, `medium`, `high`, and
`ultra`, a persisted store field, a `GraphicsConfig` table for shadows/textures/HDR/effects/LOD/DPR,
and a graphics block in the Settings panel. The spec defines per-tier shadow sizes, fog distance, LOD
distances, character caps, DPR caps, anisotropy, point lights, and target frame budgets. None of that
is implemented today, and no phase may start without explicit approval.

The approved plan also allows `@react-three/postprocessing` for Phase 3.4, with a documented fallback
to tone mapping only if the dependency or WebGL2 support is a problem. It is not installed yet.

> **Next season:** TASK-003 is paused after Phase 3.1 by user instruction. Graphics settings,
> post-processing, HDR environment lighting, and LOD are not implemented; the current Settings panel has no quality control.

## Profiling guidance

When changing the scene or adding assets:

1. Run `npx pnpm --filter @the-simsis/web build` and serve the production build; the dev server is not
   a performance measurement.
2. Use the browser performance panel to record a walk, a zoom, a chat open/close, and a panel open.
3. Inspect frame time, draw calls, triangles, texture memory, and garbage-collection pauses. A
   mid-range integrated GPU is the relevant baseline.
4. Test at 1440 × 900 and at a 390 × 844 viewport. Confirm the HUD does not push the scene into a
   pathological resize path.
5. Check the network cadence: movement should stay near 10 Hz, chat should send only on submit, and
   no new message type should be added for a visual-only effect.
6. Run `node scripts/verify-assets.mjs` after any asset change; it checks signatures, clips,
   attribution coverage, and the current phase budget.

Do not add a performance library or a paid profiling service. Browser dev tools and the existing
signals are sufficient for this prototype.

## Verification

```sh
npx pnpm --filter @the-simsis/web typecheck
npx pnpm --filter @the-simsis/web build
node scripts/verify-assets.mjs
```

Inspect [`GameCanvas.tsx`](../../apps/web/src/game/GameCanvas.tsx),
[`Lighting.tsx`](../../apps/web/src/game/scene/Lighting.tsx),
[`Characters.tsx`](../../apps/web/src/game/scene/Characters.tsx), and
[`CameraRig.tsx`](../../apps/web/src/game/systems/CameraRig.tsx) to confirm the renderer, shadow,
DPR, and data-flow claims above.

## Related sources

- [`GameCanvas.tsx`](../../apps/web/src/game/GameCanvas.tsx) — canvas, camera, DPR, shadows, fog, and
  suspense.
- [`CameraRig.tsx`](../../apps/web/src/game/systems/CameraRig.tsx) — follow, zoom, reset, and
  imperative camera updates.
- [`Lighting.tsx`](../../apps/web/src/game/scene/Lighting.tsx) — current light rig and shadow map.
- [`Avatar.tsx`](../../apps/web/src/game/scene/Avatar.tsx) and
  [`Characters.tsx`](../../apps/web/src/game/scene/Characters.tsx) — procedural characters and
  high-frequency movement.
- [`assetManifest.ts`](../../apps/web/src/game/loaders/assetManifest.ts) and
  [`AssetProbe.tsx`](../../apps/web/src/game/dev/AssetProbe.tsx) — Phase 3.1 loaders and dev probe.
- [TASK-003 visual upgrade spec](../specs/TASK-003-visual-upgrade.md) — paused tiers and phases.
- [TASK-001 completion spec](../specs/TASK-001-completion.md) — the original performance constraints.
- [Assets and licensing](assets-licensing.md) — asset budget and verification.
