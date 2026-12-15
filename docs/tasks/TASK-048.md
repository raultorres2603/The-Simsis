# TASK-048 — World-Travel Resource Lifecycle and Memory Growth

## Status

Implemented on branch `feature/task-048-travel-hook`. Not merged, not deployed. Textures and
geometries verified flat signed in and signed out. Evidence: `docs/reviews/TASK-048/evidence.md`.

## Goal

Prove that travelling plaza → mall → plaza many times does not grow GPU textures, geometries or the
JS heap, and fix any leak found.

## Scope delivered

- Dev-only `window.__simsisTravel(mapId)` hook (`?debugFps=1`) so a harness can drive real door
  travel.
- Root causes, found with a WebGL `createTexture`/`deleteTexture` probe that tags each texture
  with what was uploaded into it (signed-out session, `finishTravel()` called by the probe):
  - About 52 textures per round trip were 20 × 20 float bone textures of cloned character skeletons
    that were never disposed. Fixed with `useClonedAssetScene` and `disposeClonedSkeletons`.
  - One PMREM target per mall visit: three.js keeps the PMREM of a render-target environment after
    the target is disposed. Fixed by reusing one cube target for the mall environment.
  - `MallSigns` re-uploaded live sign textures on every re-render (unstable disposal input).
  - 256 "parameter 'emissive' has value of undefined" warnings per trip from flat fallback
    materials.
- Signed in, one foliage shadow-proxy geometry (`IcosahedronGeometry`) leaked per plaza visit.
  Found by DevOps with a geometry tracker and the dev-only `window.__simsisScene` hook; fixed by
  disposing the proxy geometry and material in `Foliage.tsx`.
- Dev-server heap growth is a React Refresh artifact (it keeps drei `<Html>` roots); a build does
  not show it.
- Result over six round trips: live textures stay at 150 in the plaza and 98 in the mall after
  every trip (before: +53 per round trip). Emissive warnings: 256 per trip before, 0 after.
- Unit tests: `game/loaders/disposeClonedSkeletons.test.ts`.

## Not verified here

- Signed-in JS heap growth of about 0.3–0.9 MiB per trip in a build (noisy): not attributed.
  Follow-up TASK-054: take signed-in heap snapshots at trips 2 and 8 and diff retained objects.
- "Attempted to synchronously unmount a root while React was already rendering" (5 per run) comes
  from drei 10.7.9 `<Html>`, which unmounts its React root inside a layout-effect cleanup. Fixing it
  needs a dependency patch or an upgrade; not changed here.
- No independent review.

## Documentation impact

- Required: yes
- Docs updated/verified: this record, `docs/technical/rendering-performance.md` (travel hook and
  lifecycle rules).
- Reviewer result: self-review, not independent.
