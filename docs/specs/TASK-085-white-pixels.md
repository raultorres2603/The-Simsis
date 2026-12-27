# TASK-085 — White pixels on clothes and hair

## 1. Title and task ID

- **Title:** TASK-085 — White pixels on clothes and hair, and the follow-up of TASK-083
- **Task ID:** TASK-085
- **Spec path:** `docs/specs/TASK-085-white-pixels.md`
- **Status:** implemented, waiting for review
- **Inspected state:** 2026-12-26, `main` at `74f0b70`
- **Dependencies:** [TASK-062](TASK-062-makehuman-characters.md), [TASK-083](TASK-083-photoreal-rendering.md)
- **Readiness:** the High frame-time criterion (AC-05) remains open.

## 2. Context

From the normal distance in the plaza, single white pixels appear on characters and flicker while they move: on hair and where it
meets the face, along seams of trousers, on hems and on shoes. TASK-083 left it as a known limit and suspected bright texels around
the islands of the textures, without proof.

**Cause.** The cut-out materials of worn items used `alphaToCoverage`. With it three.js does not write 1 in the alpha of the picture,
as it does for every other solid material, but the softened edge of the cut-out. That alpha is only useful in a buffer with several
samples for each pixel, and the composer has one. Nobody uses it there, so it reaches the canvas, where alpha is opacity: the page
behind the canvas, which is almost white (`#cfe6f3`), shows through the hair and the clothes. The texels are right.

TASK-083 also left a worker that never ends when it cannot draw the mat of leaves, and an evidence file that says more than was done.

## 3. Goal

No pixel of a character lets the page through, on any preset, with WebGL and WebGPU, in the game and in the avatar creator, and no
colour of clothes, hair or skin changes. This is not a new look: no texture, highlight or effect is touched.

## 4. Functional requirements

### 4.1 White pixels

- A worn item writes a solid colour wherever it is not cut out.
- Hair, beards and clothes keep their holes and the thresholds of the cut.
- A script counts the defect without an account, so it can be measured again.

### 4.2 Leaves

- The worker answers once in every case, with the mat or with nothing, and the page closes it in both. The plain mat stays without one.

### 4.3 Evidence of TASK-083

- The file says which checks were made on which commit, and which were not repeated.

## 5. Non-functional requirements

- **Zero cost and no new dependencies.** No asset changes.
- **Performance.** Limits, written before measuring: against the baseline of the same repeat, at most 5 % fewer FPS and 10 % more
  p95, on the plaza with the four presets; and at most 3 % more GPU time for each frame, in the median.
- **Maintainability.** A test over every shipped item fails if a material can leave a hole again.

## 6. Out of scope

- New textures. They are not the cause: without mipmaps, normal maps or tint over 1 the count does not change.
- An opaque canvas for the game. It would hide the holes there, but not in the avatar creator, whose canvas is transparent on purpose.

## 7. Affected modules and files

| Path                                                            | Change                                                |
| --------------------------------------------------------------- | ----------------------------------------------------- |
| `apps/web/src/game/makehuman/wornMaterials.ts`, `*.test.ts`     | No `alphaToCoverage`; test over every item            |
| `apps/web/src/game/scene/foliageSurface/leafMat*.ts`            | The worker always answers and is always closed; tests |
| `scripts/perf/white-pixels.mjs` (new), `scripts/perf/README.md` | Counts white pixels and holes                         |
| Documentation                                                   | Section 14                                            |

Untouched: the textures and models in `apps/web/public/assets/makehuman/`, `CharacterModel.tsx`, the effects and the canvas.

## 8. Data and API contracts

Unchanged. The message between the page and the worker of the leaves can now be `null`; both are built together.

## 9. Security considerations

- None: no input, permission or secret changes.

## 10. Free-tier and deployment impact

None.

## 11. Acceptance criteria (testable)

- [x] **AC-01 — No holes.** The script finds 0 pixels of the canvas that change with the colour of the page, on the four presets.
- [x] **AC-02 — Same colours.** The old picture over a black page is the new picture, except in the shadow of hair (section 13).
- [x] **AC-03 — Test.** The test over the shipped items fails on `74f0b70` and passes now.
- [x] **AC-04 — Worker.** With a failed download, and with a failed drawing, the worker is closed and the plain mat stays.
- [ ] **AC-05 — Frame rate.** The limits of section 5. Met on Low, Medium and Ultra, and in GPU time on the four. **Not met on High**:
      p95 was over the limit in 4 of 15 repeats, all of 12 s; in the six of 30 s it was not. See the evidence.
- [x] **AC-06 — Seen.** Both bodies, several clothes, hairstyles, beards and colours, near and far, on the four presets.

## 12. Test scenarios

### TS-01 — Count

1. `node scripts/perf/white-pixels.mjs --url http://127.0.0.1:5173/` with the development server.
2. Expected: `holes` is 0 in every row. On `74f0b70` it is in the hundreds on Low and in the thousands on the others.

## 13. Open questions and assumptions

- **Shadow of hair, High and Ultra.** With `alphaToCoverage` three.js cuts the shadow at 0.5 whatever the material says. Now it cuts
  it where the hair is cut, 0.35, so the shadow has the shape of the hair that is seen: a little fuller, on a few pixels.
- **Smoothing on Low and in the creator.** They draw straight to a canvas with several samples, the only place where
  `alphaToCoverage` smoothed anything. The outline of the mesh is still smoothed there; the edge of a cut-out inside it no longer is.

## 14. Documentation impact

- **Documentation required:** yes
- **Game Codex:** none — nothing that a player is told changes
- **Engineering Manual:** `docs/technical/rendering-performance.md`, `docs/technical/testing.md` — update
- **ADRs:** none — no decision beyond this fix
- **Templates/governance:** none
- **Root/project docs:** none — no asset or licence changes. `scripts/perf/README.md` — update
- **Historical records:** `docs/tasks/TASK-085.md`, `docs/reviews/TASK-085/evidence.md` — create; `docs/reviews/TASK-083/evidence.md` — correct
- **Validation:** `npx pnpm docs:check`
