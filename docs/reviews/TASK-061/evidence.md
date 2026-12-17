# TASK-061 rendering evidence

## Audit

Main at `16cbd88` matched the remote main ref when work started. PR #53 (`d06f93d`) wires the
existing planar pass to the plaza pool and Ultra mall tile and parquet. Its matched benchmark
measured an approximately 465-draw-call Ultra mall cost. PR #54 (`16cbd88`) wires the shared
wardrobe, hair cards, secondary motion and face-bound hair into CharacterModel, with outfit
synchronization in its server and persistence paths. The old task records and reviews describe
their earlier state. Those source files and merges establish what shipped.

| Area                  | State at start                                                                                                                            | TASK-061 work                                                                                                                                       |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Character heads       | Remy and Kate ship named skinned parts. Their face topology is fixed and has no morph targets.                                            | Smooth local contour refinement, with preserved UVs, topology and skin weights.                                                                     |
| Scalp and facial hair | The creator chooses native GLB hair or cards. Beard, moustache and stubble already grow on sampled face triangles.                        | Authored native coverage, procedural hairline fit, smaller facial cards and an atlas with fewer strands per card.                                   |
| Wardrobe              | Shared fabric maps, garment and trim builders, spring bones, Verlet skirt and budget scheduler are in the full model path.                | Visual material tuning. Existing garment templates and simulation still drive the outfit.                                                           |
| Environment           | WebGL Canvas, lighting, compositing, mall environment cube, plaza HDRI, glass, water and planar reflection are in the normal game scenes. | Ultra floor cadence. Existing water, glass, shadow and light models were retained.                                                                  |
| Assets                | Staged GLB loading, Meshopt on selected GLBs, KTX2 on the pilot texture set and PBR lifetime tracking are in the loader path.             | Existing assets and compression coverage retained. No download or upload speed claim.                                                               |
| WebGPU                | No production path. Custom WebGL shaders and post-effects are active.                                                                     | Compatibility review in the [Engineering Manual](../../technical/rendering-performance.md#task-061-character-surfaces-and-mall-reflection-cadence). |

Existing evidence: [TASK-058](../TASK-058/evidence.md), [TASK-059](../TASK-059/evidence.md),
[TASK-060](../TASK-060/evidence.md).

## Asset provenance and render budget

Remy's two base-colour WebP textures keep their original 1024 px dimensions. The embedded masks
come from the user-provided Remy FBX under the existing Mixamo license. The output GLB grows by
302,764 bytes. A buffer-view comparison confirmed that every other binary payload and all mesh,
accessor, node, skin and animation records match the base GLB. The decoded opacity channels match
their authored masks, with the body mask resampled to its existing atlas size.

The regeneration utility is `scripts/restore-remy-opacity.py`. It accepts the original FBX, the
baseline GLB, and the output GLB in that order. The existing `node scripts/verify-assets.mjs`
check passes against the restored model. Origin and modifications are recorded in the existing
[asset manifest](../../../apps/web/src/game/loaders/assetManifest.ts) and
[third-party notices](../../../THIRD_PARTY_NOTICES.md).

The plaza uses a shared 1K environment map with directional and ambient fill. The mall reuses a
cube render target under its light setup. Contact depth comes from shadows and the preset's
screen-space ambient occlusion. The mall floor pass was the measured rendering cost addressed in
this change. New baked lightmaps, additional reflection probes, screen-space reflections and larger
surface textures would need separate quality and upload measurements.

## Visual and integration checks

The DEV character lab captured both faces from the front, three-quarter, profile and rear, with a
gameplay-distance view and a closer creator-style view. The camera, still pose, palette,
lighting, viewport (1280 × 800), DPR (1), and High preset were matched. The remaining shots cover
Short, Ponytail, Bun and Long, the four existing facial-hair choices and a bucket hat. Both
manifests reported 18 ready captures and zero browser errors.

The local head edit reduces nose projection by up to 3.5 mm and adds up to 1.8 mm of cheek
depth and 2.5 mm at the chin. Binding the changes to measured face landmarks keeps the original
expression shapes, eyes, mouth, ears, cranium and neck. The implementation uses one shared
derived geometry per loaded source mesh and disposes it when the source is disposed.

Thin, textured cards preserve the existing attachment and alpha pipeline for alternate
hairstyles and face-bound hair. Individual strands or an imported groom would need new
authoring and browser GPU budgets. A baked tint alone would have no silhouette at the jaw
and upper lip.

The Original cuts now retain their authored strand coverage. Remy's source FBX supplied the
hair and eyelash opacity discarded in the earlier conversion. Both presets have finer lash
outlines, and Remy's beard cards follow the jaw with smaller roots. His front curl still leaves
an opening in its original shape. A trial coverage cap intersected the curls and was discarded.
The bucket hat was moved forward in its head attachment so Kate's forehead no longer intersects
the brim in the checked bun pose. The profile shots also show the hat on both presets.

The High-tier motion probe ran walk, turn, stop/start, sit and gesture with long hair, a bag and
a pleated skirt. All five runs reported active spring and cloth steps and no browser errors.
The sitting still did not establish the final seated pose. These are scripted character-lab cases. They do not prove every accessory combination or NPC
transition in the game.

### Character lab renderer counters

| High, one character          | Draw calls |         Triangles | Geometry objects | Texture objects | Compiled programs |
| ---------------------------- | ---------: | ----------------: | ---------------: | --------------: | ----------------: |
| Remy, Original and beard     |    19 → 19 |   77,724 → 77,282 |          11 → 11 |         33 → 34 |           21 → 25 |
| Kate, Original               |    16 → 16 | 118,386 → 118,386 |            8 → 8 |         30 → 30 |           20 → 21 |
| Remy, Short and clean-shaven |    18 → 18 |   66,350 → 66,608 |          10 → 10 |         29 → 29 |           20 → 23 |
| Kate, Long                   |    17 → 17 | 108,424 → 108,654 |            9 → 9 |         31 → 31 |           23 → 23 |

These counts come from the matching frame in the two capture manifests. They do not measure shader
compile duration.

### Eight-character scene

The same Remy combination, with short hair and a beard, appeared eight times in the lab. Each
preset sustained the test display's 60 Hz. Both revisions recorded 145 draw calls per preset.
The feature added 1,664 to 4,448 triangles across the scene, depending on preset. Geometry
object counts stayed at 10–11, and the feature captured one fewer texture and three to four
fewer compiled programs per preset. At High and Ultra the scheduler selected five and eight
characters respectively, with no active spring or cloth steps in this wardrobe configuration.

## Verification

The full `pnpm check` passed (format, docs, lint, typecheck, 741 web tests, workspace tests and
build). The independent review ran 61 targeted tests and found a camera ordering issue. The
corrected mall callback runs after the gameplay camera. The plaza fountain retains its original
callback order and cadence. A regression test executes the callback with
a Three.js camera and observes refreshes on alternate stationary frames and on the skipped slots
when the camera moves or zooms. The reviewer rechecked the final model, hat and visual evidence
and approved the product changes.

## Gameplay benchmarks

The initial matrix contains 48 runs: three interleaved before/after rounds on the plaza and mall at Low, Medium,
High and Ultra. The baseline uses main at `16cbd88`. Both variants used isolated local Vite servers with diagnostics enabled and the same signed-in
test character, Chromium on Intel RPL-S hardware, 1440 × 900 CSS pixels, DPR 1, the preset pinned
with `adaptive=0`, a stationary camera, the interface hidden and blur disabled, eight seconds of
warm-up and six seconds sampled. The portal and renderer probes verified the live scene and tier. A loopback proxy on port 5173
routed the two permitted hostnames to the detached worktree on port 5197 and the feature checkout
on port 5196.

| Map   | Tier   | Average FPS |      p50 ms |      p95 ms |
| ----- | ------ | ----------: | ----------: | ----------: |
| Plaza | Low    | 60.1 → 59.9 | 16.6 → 16.6 | 22.2 → 21.3 |
| Plaza | Medium | 46.1 → 44.7 | 21.4 → 22.1 | 28.0 → 30.0 |
| Plaza | High   | 29.2 → 34.6 | 28.2 → 28.6 | 46.1 → 40.1 |
| Plaza | Ultra  | 26.1 → 25.0 | 37.7 → 39.9 | 47.8 → 50.1 |
| Mall  | Low    | 60.0 → 60.1 | 16.6 → 16.6 | 18.9 → 18.6 |
| Mall  | Medium | 45.7 → 44.3 | 21.8 → 21.9 | 27.5 → 29.8 |
| Mall  | High   | 33.1 → 34.2 | 29.8 → 29.3 | 37.4 → 36.4 |
| Mall  | Ultra  | 22.2 → 24.2 | 44.6 → 41.1 | 53.0 → 48.8 |

Values are medians across the three rounds. Each matched pair was checked against a maximum 10%
FPS drop and a maximum 15% rise in p95. The p50 change is tracked as a diagnostic. There was one threshold exception, Plaza
Ultra in round 2 (−16.9% FPS, +22.8% p50, +16.2% p95). Its other two pairs passed. Plaza High's
baseline round 2 had a long stall and its median is not a reliable improvement claim. The Ultra
mall improved in all three pairs. A skipped reflection frame in the Ultra mall capture had 1,189
draw calls versus 1,641 in the base capture. Draw and triangle counters are snapshots of a
single frame.

All 48 runs confirmed a signed-in character and the requested tier. The same React
synchronous-root-unmount warning appeared in both variants. No new console warning was observed
in the initial matrix. The measurements are specific to this hardware, browser, resolution,
map positions and stationary camera.

A longer Plaza Ultra check before restricting the callback-order change to the mall measured
28.4 → 26.1 FPS, 32.3 → 38.6 ms p50 and 47.7 → 47.3 ms p95. Chromium estimated 15.62 → 17.21 ms
of renderer main-thread task time per sampled frame. That metric excludes GPU execution and other
threads. The extra asynchronous resource probe returned no results in either of those runs.

### Plaza recheck after the mall-only callback change

The two plaza presets were measured again against the final code. Three interleaved rounds were
run, with order reversed in round 2, a 12 s warm-up and a 10 s sample. The setup otherwise matched the
initial matrix. Every run confirmed the signed-in character, hardware rendering and the requested
tier.

| Plaza | Average FPS |      p50 ms |      p95 ms | Main-thread task ms/frame |
| ----- | ----------: | ----------: | ----------: | ------------------------: |
| High  | 41.5 → 41.5 | 24.0 → 24.1 | 30.3 → 29.2 |             12.18 → 11.53 |
| Ultra | 28.6 → 28.7 | 34.9 → 34.8 | 40.2 → 39.9 |             14.25 → 13.96 |

All six matched pairs passed the 10% FPS and 15% p95 limits. Ultra round 3 was repeated after the
loopback proxy stopped and the first baseline attempt could not find the canvas. The repeated
baseline had a 434 ms stall, and its pair (24.9 → 34.5 FPS) is not used as an improvement claim. Both
variants recorded 1,162 draw calls on the sampled High frame. Scene geometry buffers measured 22.08 →
22.23 MiB and the estimated texture memory 422.6 → 428.1 MiB at High. WebGL timer queries reported
GPU frame times in both variants. These are single-frame samples of 8 frames per run.

### Supplemental checks

- **Boot (Plaza Ultra, one run each):** first HUD at 9.75 s → 9.87 s, 28.29 → 28.59 MB of asset
  transfer before it, 100 → 103 linked programs and 341 → 391 `texSubImage2D` calls (1.69 s → 1.71 s
  CPU). A single run does not establish a loading regression or improvement.
- **Render stability (`scripts/render-stability-check.mjs`, dev mode, no soak):** 101/104 checks on
  both variants, with zero browser exceptions and page errors. The same three checks failed on the
  baseline and feature builds: `low:control-mode-isolation`, `keyboard-control-mode` and
  `moving-minimap-samples`. They predate this change and are not addressed here.
- **Discrete GPU pilot (Mall Ultra, RTX 5070 Laptop, one run each):** both variants held the 60 Hz
  display rate with 1,189 draw calls. p95 was 18.5 → 22.9 ms. One run per variant is not a
  regression gate.

- [Raw gameplay runs and visual manifests](json/)
- [Plaza recheck runs](json/plaza-recheck/) · [Boot, stability and discrete pilot](json/supplemental/)
- [Remy before](screenshots/remy-before.png) · [Remy after](screenshots/remy-after.png)
- [Kate before](screenshots/kate-before.png) · [Kate after](screenshots/kate-after.png)
