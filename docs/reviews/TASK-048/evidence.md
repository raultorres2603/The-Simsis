# TASK-048 evidence — world-travel memory

Self-review, not independent (the initiative allows only two agents and no subagents).

All runs: headless Chromium (Playwright), Intel iGPU, `?adaptive=0&debugFps=1`, High tier, scripted
door travel through the dev-only `window.__simsisTravel` hook. Commit measured: `ef48c88`.

## 1. Signed in, Vite dev server (DevOps, 10 round trips)

Served by `vite` dev server (`http://127.0.0.1:5173/`), so React Refresh is active.

| Sample      | JS heap (MiB, after GC) | Geometries | Textures |
| ----------- | ----------------------: | ---------: | -------: |
| plaza-start |                   115.2 |        783 |      148 |
| plaza-1     |                   117.5 |        790 |      143 |
| plaza-5     |                   118.1 |        793 |      143 |
| plaza-10    |                   120.8 |        800 |      143 |
| mall-1      |                   148.3 |        566 |       98 |
| mall-5      |                   151.3 |        571 |       98 |
| mall-10     |                   153.7 |        575 |       98 |

Textures are flat (before the fix: +53 per round trip). Geometries grew by about 1 per trip and the
heap by about 0.4 MiB per trip. Console: 5 drei `<Html>` unmount warnings, 1 `THREE.Clock`
deprecation, 0 emissive warnings.

## 2. Where the dev-server heap growth comes from

A heap-snapshot diff between trip 2 and trip 8 on the dev server (signed out) showed +36
`FiberRootNode`, about +5,100 DOM event listeners and their container `div`s. Retainer paths end in
the React Refresh runtime (`@vitejs/plugin-react` `refresh-runtime.js`, `helpersByRoot`). drei
`<Html>` creates one React root per label (avatar names, speech bubbles, café labels). React
Refresh registers every root and only forgets roots that it saw mounted, so these unmounted roots
stay referenced. React Refresh exists only in the dev server; production builds do not contain it.

## 3. Signed out, development-mode build without React Refresh (8 round trips)

Built with `NODE_ENV=development vite build --mode development` (keeps the dev-only travel hook,
drops React Refresh) and served with `vite preview`. The login view never calls `finishTravel()`,
so the probe build exposed it for the probe only; the source was reverted after the build.

| Trip | Plaza geometries | Plaza textures | Plaza heap (MiB) | Mall geometries | Mall textures |
| ---: | ---------------: | -------------: | ---------------: | --------------: | ------------: |
| boot |              783 |            148 |             78.5 |               — |             — |
|    1 |              782 |            150 |             74.8 |             592 |            98 |
|    2 |              783 |            150 |             74.2 |             591 |            98 |
|    4 |              783 |            150 |             74.5 |             592 |            98 |
|    6 |              783 |            150 |             75.1 |             592 |            98 |
|    8 |              783 |            150 |             76.4 |             591 |            98 |

Heap snapshots (they force a full GC) at plaza trip 2 and trip 8: total retained size changed by
−0.15 MB, with no growth in `FiberRootNode`, `PerspectiveCamera` or DOM listeners. The largest
positive deltas are V8 internals and `PerformanceLongTaskTiming` entries kept by the FPS harness
observer. Geometries and textures are flat.

## 4. Signed in, development-mode build (DevOps, 10 round trips)

Same build type as section 3, signed in against the local Supabase stack, served by `vite preview`.

| Trip | Plaza geometries | Plaza textures | Plaza heap (MiB, after GC) |
| ---: | ---------------: | -------------: | -------------------------: |
|    1 |              790 |            143 |                       70.9 |
|    2 |              791 |            143 |                       72.1 |
|    4 |              792 |            143 |                       72.3 |
|    6 |              794 |            143 |                       73.1 |
|    8 |              797 |            143 |                       73.6 |
|   10 |              800 |            143 |                       74.1 |

Mall: geometries 566 → 576, textures 97–98, heap 103.8 → 108.1 MiB. Console: 5 drei `<Html>`
unmount warnings, 1 `THREE.Clock` deprecation.

## 5. Naming the leaked geometry (DevOps, signed in, 6 round trips)

DevOps ran the shared geometry tracker (it tags each `BufferGeometry` uploaded to the GPU and lists
the ones that are no longer in `window.__simsisScene` and were never disposed) on commit `fd4f0cf`.

- Plaza geometries per trip: 790, 791, 792, 792, 793, 794. Mall: 566 → 572.
- Detached and never disposed: one `IcosahedronGeometry` (60 vertices, non-indexed, `normal`,
  `position`, `uv`) per plaza visit, trips 1–5. The mall leaked nothing.
- Source: the foliage shadow proxy in `game/scene/Foliage.tsx` (`coreShadowGeometry` and
  `coreShadowMaterial`), created per mount and never disposed. It is only uploaded once a shadow
  pass draws it, which is why the signed-out run in section 3 stayed flat (inferred).

Fix: the Foliage cleanup effect now disposes both.

## 6. Signed-in re-run on the fix (DevOps, commit `ec6c896`, 6 round trips)

| Trip | Plaza geometries | Plaza textures | Plaza heap (MiB, after GC) |
| ---: | ---------------: | -------------: | -------------------------: |
|    1 |              789 |            143 |                       71.0 |
|    2 |              789 |            143 |                       72.1 |
|    3 |              789 |            143 |                       74.6 |
|    4 |              788 |            143 |                       72.4 |
|    5 |              788 |            143 |                       75.3 |
|    6 |              789 |            143 |                       75.8 |

Mall: geometries 565–566, textures 97–98, heap 104.0 → 106.9 MiB. Tracker: 751 geometries tracked,
0 detached. The heap still rises (about +0.9 MiB per trip by linear fit, noisy and not monotonic).

## Conclusion

- Texture leak: fixed and verified signed in and signed out.
- Dev-server-only heap growth: React Refresh keeps drei `<Html>` roots; not present in a build.
- Signed-in geometry growth (+1 per plaza visit): the foliage shadow proxy, fixed in this PR and
  verified flat signed in (section 6).
- Signed-in JS heap growth in a build (about 0.3–0.9 MiB per trip, noisy) is not caused by GPU
  textures or geometries and is not attributed. Follow-up: TASK-054.
