# TASK-049 — Plaza Frame Stalls and Geometry Budget

## 1. Title and task ID

- **Task:** TASK-049, plaza frame stalls, mall triangle budget and plaza draw calls.
- **Initiative:** Graphics, Rendering & Performance Improvement (TASK-045 to TASK-051).
- **Branch:** `feature/task-049-plaza-stalls-mall-geometry`.
- **Depends on:** TASK-045 (baseline, harness flags) and TASK-046 (adaptive quality), both merged.

## 2. Context

The TASK-045 baseline found three problems that adaptive quality does not touch:

1. **Plaza stalls.** Single frames of 0.8–1.6 s in the plaza at Medium and above, on the Intel iGPU
   and on the RTX 5070, never in the mall.
2. **Mall Ultra triangles.** 7.16 M triangles a frame, 1.8 × High, for a scene that looks the same
   at the default camera.
3. **Plaza draw calls.** About 2,200 a frame at Medium to Ultra, twice the mall.

## 3. Goal

Remove the plaza stalls at their root, and cut mall Ultra triangles and plaza draw calls without
changing what the player sees at the default camera or removing any feature.

## 4. Requirements

### 4.1 Root cause of the stalls (measured)

A stall profiler (WebGL `linkProgram` and `deleteProgram` hooks, Long Animation Frame entries and a
V8 CPU profile) showed that the stalls are not periodic. They are synchronous shader links in the
first seconds of play: `getProgramParameter` alone took 491 ms of an 819 ms frame, while linking the
Remy and Kate body and hair programs and the tree bark program.

These programs were compiled at boot, but for the wrong pipeline. three.js keys a program on the
bound render target: drawing into a target selects `NoToneMapping` and linear output; drawing to the
canvas selects the renderer's tone mapping and sRGB output. With the post-processing composer
mounted (Medium and above), the scene is drawn into the composer's input buffer, but
`SceneCompiler` compiled it against the canvas. Objects on screen during boot were relinked
behind the loading screen; objects off screen (characters, distant trees) linked the first time
they scrolled into view. Low mounts no composer, which is why Low had no post-load stalls.

### 4.2 Fix: compile for the pipeline that draws

- `compileForPipeline()` binds a 1 × 1 scratch render target during the synchronous part of
  `compileAsync` when the composer is mounted, and restores the previous target. The target's size
  and texel type do not enter the program key.
- `SceneCompiler` keys its pass on the world generation and the pipeline (`composer` or `canvas`).
  A tier change that mounts or drops the composer compiles again in the background without
  touching boot progress.

### 4.2a Fix: warm-compile content that mounts after boot

- A production profile after 4.2 still showed one 540 ms stall on High: the Remy body and hair
  programs (with and without `USE_MAP`) and the cherry-blossom bark linked on the first frame they
  were drawn. Their GLBs resolve after the boot compile loop ends, so the loop never saw them.
- `useWarmCompile(subtree)` (`game/scene/warmCompile.ts`) hides a late subtree, runs
  `compileForPipeline` on it with the root scene supplying the lights, and shows it once the driver
  reports every program ready (or after 3 s, so a stuck poll never hides a character for good).
  `CharacterModel` calls it after its tint and cosmetic effects; `InstancedGLB` calls it once per
  rebuilt batch set. The same path covers remote players who join later.
- Uploading the subtree's maps ahead of the first draw was measured too (all at once, then one per
  frame). Both moved or multiplied the hitch (a single 134 ms `texSubImage2D`), so maps still upload
  on first draw.

### 4.3 Mall tessellation by on-screen size

- `PartBuilder` (mall shell, shops, fixtures, furniture) picks cylinder and sphere sides and
  rounded-box corner segments from the part's radius on High and Ultra: the fewest sides that
  keep the silhouette within 0.5 device pixels of a true circle at the closest camera zoom on a
  large display (170 device px per metre). The tier count stays the ceiling, so large columns and
  basins keep every side.
- Low and Medium keep their fixed counts. Accessory geometry (`ModelBuilder`) opts out, because its
  radii are not in world metres.

### 4.4 Static batching of plaza props

- `<StaticMerge>` wraps the hand-built plaza props (café, residence, house, playground, street
  furniture, neighbourhood decor, plaza edge). After the children commit, meshes that share a
  material object, shadow flags and a 20 m ground cell are baked into one geometry in the wrapper's
  space; the sources stay mounted and React-owned, but hidden. The cell keeps frustum culling (main
  view and shadow cascades) useful: one batch per material across the whole plaza would never be
  culled.
- Only plain, opaque, single-material meshes with float position, normal and optional UV are merged.
  Transparent, instanced, skinned, multi-material, custom-depth, `onBeforeRender`, layered,
  render-ordered and mirrored meshes stay separate draws.
- A check twice a second rebuilds the bake when React swaps a material or geometry, shows or
  unmounts a source, or mounts a new mergeable mesh. A source that moves is treated as animated and
  kept out of later bakes, so the playground swings never churn the batch.
- The bake runs on Medium and above only (`GraphicsConfig.staticMerge`). On Low, a matched run
  measured the baked plaza about 5% slower whenever the Intel iGPU was GPU-bound (41.4 against 46.4
  FPS without the bake): merging loses the front-to-back sort and per-part culling, which matter more
  on a fill-bound GPU than the saved draw calls.

### 4.5 Diagnostics

- The dev-only `window.__simsisVisualFidelity.geometryBreakdown(depth)` lists visible triangles and
  draws grouped by named ancestors (`depth > 0`), by ancestors plus geometry and material
  (`depth < 0`), or by geometry and material only (`depth = 0`). It is compiled out of production.

## 5. Verification

- Unit tests: `staticMerge.test.ts` (bake, shadow split, restore, exclusions, animated and stale
  detection, new mesh, ground cells), `warmCompile.test.ts` (hidden until linked, timeout, throw
  and cancel), `mall/tessellation.test.ts` (error bound, tier ceiling, Low and Medium
  unchanged), `boot/SceneCompiler.test.ts` (target bound only during compile, restored after).
- Stall profile on a production build, plaza High, 45 s with walking: post-load shader links and
  stalls before and after.
- Matched, interleaved benchmark of `main` against this branch, three or four repeats, on the Intel
  iGPU (Low to Ultra) and the RTX 5070 (High, Ultra), plaza and mall. Evidence:
  [`docs/reviews/TASK-049/evidence.md`](../reviews/TASK-049/evidence.md).

## 6. Limits

- Draw calls and triangles come from dev builds through the debug hook; production builds expose no
  counters.
- The batching check reads about 620 matrices twice a second (0.3 ms median, 0.6 ms worst on the
  Intel iGPU host, measured in a production build); it does not run per frame and the bake does not
  churn (93 batches on Low, 85 on High, unchanged over 15 s).
- A late character or tree appears one or two frames after its GLB resolves, while its programs
  link. Its first draw still uploads its maps; on Ultra that remains a visible hitch.
- One stall of about 0.5 s (High) to 0.7 s (Ultra) remains in the first seconds of the plaza. The
  profile shows it is the shadow-pass depth programs of the skinned characters
  (`USE_SHADOWMAP`/`SHADOWMAP_TYPE_PCF` variants without a material name), which
  `WebGLRenderer.compile` does not cover, plus the first map uploads. Follow-up:
  [TASK-052](../tasks/TASK-052.md). It is still 40–60% shorter than on `main`.
- Mall draw calls are already merged per slot by `PartBuilder` and are not changed.
- No independent review: the initiative forbids extra agents, so the review is a self-review.

## 14. Documentation impact

- **Documentation required:** yes
- **Reason:** boot compile behaviour, mall geometry density and plaza batching change; new dev
  diagnostic.
- **Game Codex:** none — gameplay unchanged
- **Engineering Manual:** `docs/technical/rendering-performance.md` (TASK-049 section) — update
- **ADRs:** none — no stack, cost or security-model change
- **Templates/governance:** none
