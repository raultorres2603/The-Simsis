# TASK-003 Phase 3.5 — Performance and Character LOD Evidence

Date: 2026-12-05
Scope: tier character LOD, nearest-first count cap, dev-only FPS overlay, production exclusion, and
available performance evidence.
Status: implemented; approved by independent review (2026-12-05).

## Character LOD and cap

The fixed Phase 3.3 defaults (18/30 units) are superseded by the graphics tier:

| Tier   | Full GLB up to | Capsule silhouette up to | Character cap (including local) |
| ------ | -------------- | ------------------------ | ------------------------------- |
| Low    | Never          | Always                   | 5                               |
| Medium | 20 units       | 35 units                 | 10                              |
| High   | 20 units       | 35 units                 | 15                              |
| Ultra  | 25 units       | 45 units                 | 20                              |

The implementation falls back to the old 18/30 defaults only when a config pair is non-finite,
negative, or inverted. Distance is horizontal from the local player, changes use a 2-unit hysteresis,
and sampling is throttled to 0.25 s. The local player is always full detail.

Count policy:

- The local player occupies one slot. The scene builds a nearest-first order of every NPC and remote
  candidate from the mutable local/remote runtime positions, re-sorts it at most every 0.25 s, and
  keeps the nearest `cap - 1` candidates.
- Only those selected candidates are drawn. Cap-excluded characters are not rendered, and their name
  tags and speech bubbles are hidden.
- Distance-hidden characters also stop rendering tags and bubbles.
- Independently of the tier, at most nine remote guests are created because the room admits ten
  players.
- Low uses a palette capsule with no mixer update; the full GLB subtree is not visible at low detail.
  Medium/High use the full GLB near and the capsule beyond 20 units; Ultra extends the full range to
  25 units.

## Dev-only FPS overlay

`?debugFps=1` in a development build mounts a fixed, pointer-transparent overlay showing a smoothed
frame rate and the renderer draw-call count. The sampler updates DOM refs in `useFrame`; it writes no
per-frame React state. The module is imported behind `import.meta.env.DEV` and is lazy-loaded.

Production exclusion was checked against the built bundle:

```sh
grep -o 'debugFps' dist/assets/index-*.js | wc -l
grep -o 'FpsOverlay' dist/assets/index-*.js | wc -l
grep -o 'assetProbe' dist/assets/index-*.js | wc -l
```

All three returned `0` in the 2026-12-05 build. Opening the production build with `?debugFps=1`
produced no overlay.

## Measurements

| Check                                          | Result                                                                        |
| ---------------------------------------------- | ----------------------------------------------------------------------------- |
| SwiftShader Low FPS                            | About `7.8` fps (software renderer, not target hardware)                      |
| SwiftShader Medium FPS                         | About `4.3` fps (software renderer, not target hardware)                      |
| Low cap visual                                 | 4 NPCs rendered / 2 bubbles                                                   |
| Medium cap visual                              | All 5 NPCs / 3 bubbles                                                        |
| `npx pnpm test`                                | Web 42, game-config 17, validation 9; all passed (re-run 2026-12-05)          |
| `npx pnpm check`                               | Exit 0 (implementation run; re-run during documentation finalization: exit 0) |
| `node scripts/verify-assets.mjs`               | 14 files, 10.35 MiB, all checks passed (re-run 2026-12-05)                    |
| `podman compose --profile test run --rm smoke` | Passed: web, API, game-server, and room join (re-run 2026-12-05)              |

The FPS values are instrumentation-only. They are not evidence for the spec's Intel UHD 620, Iris Xe,
GTX 1650, or RTX 3060 targets, and they must not be reported as such. The reference-GPU targets remain
unmeasured.

## Screenshots

- [phase-3.4-low-1440.png](phase-3.4-low-1440.png) — 1440 × 900 Low tier scene with capsule-only
  characters and the reduced effect set.
- [phase-3.4-ultra-1440.png](phase-3.4-ultra-1440.png) — 1440 × 900 Ultra tier scene with the fuller
  character and effects profile.
- [phase-3.3-kate-1440.png](phase-3.3-kate-1440.png) — 1440 × 900 full-detail local character capture.

Screenshots prove composition and tier differences only. They do not prove a frame rate.

## Known limitations

- The available machine rendered through SwiftShader for the measured runs; no reference discrete or
  integrated GPU was available. Target-hardware performance remains unmeasured.
- There is no automated FPS assertion or frame-time budget test. The dev overlay is a manual tool.
- A pre-existing drei `Html` StrictMode development warning remains. It is dev-only and was shown to
  be independent of TASK-003; the earlier `_cacheIndex`/`AnimationMixer` StrictMode errors were fixed.
- Raw Mixamo sources remain in prior Git history (about 124 MB) although the current tree and
  container context exclude them. No destructive rewrite is authorized.
- The asset verifier remains a separate command, not part of `pnpm check`.
- Independent review approved this record on 2026-12-05.
