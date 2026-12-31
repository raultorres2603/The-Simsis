# TASK-096 — verification

[Specification](../../specs/TASK-096-cloth-simulation.md). Baseline: `main` at `c902a73`.

## Performance

1440 × 900, DPR 1, Intel RPL-S graphics, i9-14900HX, headless Chromium 153, adaptive quality off, three interleaved repeats. Limits written before: no repeat loses
more than 5 % of the frames or 1.5 ms at p95. **All 36 pairs pass.** Raw files in [`bench/`](bench/).

The flat, production builds, the frame cap of the game off. p95 in ms, one figure for each repeat:

| Quality | Before             | After              | Worst FPS | Worst p95 |
| ------- | ------------------ | ------------------ | --------- | --------- |
| Low     | 17.6 / 17.6 / 17.6 | 17.6 / 17.7 / 17.6 | 0.0 %     | +0.1 ms   |
| Medium  | 17.3 / 17.4 / 17.2 | 17.6 / 17.8 / 17.3 | 0.0 %     | +0.4 ms   |
| High    | 17.7 / 17.8 / 17.7 | 17.7 / 17.8 / 17.5 | 0.0 %     | 0.0 ms    |
| Ultra   | 17.8 / 17.8 / 17.7 | 17.8 / 17.8 / 17.5 | -0.2 %    | 0.0 ms    |

The probe page, development builds, everybody in the long kimono `full-3171`, one of the most costly garments. Cloth is the mean CPU of all of it in a frame at the end
of the sample, and in brackets the characters that have it:

| Scene                 | Worst FPS | Worst p95 | Cloth, ms (three repeats)      | Cloth with the 30 fps of the game |
| --------------------- | --------- | --------- | ------------------------------ | --------------------------------- |
| One walking, Low      | 0.0 %     | +0.1 ms   | 0.00 (0) / 0.00 (0) / 0.00 (0) | 0.00 (0)                          |
| One walking, Medium   | 0.0 %     | 0.0 ms    | 0.36 (1) / 0.39 (1) / 0.38 (1) | 0.59 (1)                          |
| One walking, High     | 0.0 %     | 0.0 ms    | 0.53 (1) / 0.49 (1) / 0.48 (1) | 0.78 (1)                          |
| One walking, Ultra    | -0.2 %    | +0.1 ms   | 0.59 (1) / 0.50 (1) / 0.60 (1) | 0.83 (1)                          |
| Group of nine, Low    | 0.0 %     | +0.1 ms   | 0.00 (0) / 0.00 (0) / 0.00 (0) | 0.00 (0)                          |
| Group of nine, Medium | 0.0 %     | 0.0 ms    | 0.46 (1) / 0.43 (1) / 0.42 (1) | 0.60 (1)                          |
| Group of nine, High   | 0.0 %     | +0.1 ms   | 0.85 (2) / 0.93 (1) / 0.91 (2) | 0.78 (1)                          |
| Group of nine, Ultra  | 0.0 %     | 0.0 ms    | 1.30 (2) / 0.66 (1) / 0.85 (2) | 1.03 (1)                          |

- **The screen refreshes at 60 Hz**, so the frames of both builds stop there. The benchmark shows that nothing gets worse than that, not how much room is left.
- **1 ms does not pay for everybody.** At 30 fps the processor lowers its clock and each frame takes two steps, so in a group where all wear a long kimono only the own
  character moves as cloth. The preset would let 3 others on High and 7 on Ultra. Lighter garments leave room for more.
- **The budget is a mean.** Ultra was at 1.30 ms and 1.03 ms at the end of two samples, before the scheduler took a character off.
- The flat was measured at `702137f`. The commit after it only changes how many _other_ characters get cloth, and the flat has one. The probe page was measured again with it.
- The cloth files were packed tighter after the benchmark and the pictures. All 160 decode to the same values as before, so neither was repeated.
- **Visible mesh on the CPU or the GPU.** Positions and normals on the CPU took 0.30 ms for 2,700 vertices and 0.64 ms for 5,000. The GPU does it with the skinning it already has.

## Pictures

Every sheet was looked at, and all but the first of the curtains were made again after the fixes of the review.

| What                                                                     | Sheet                                                                         |
| ------------------------------------------------------------------------ | ----------------------------------------------------------------------------- |
| Before and after, walking                                                | [walk](screenshots/walk.jpg)                                                  |
| Before and after, turning                                                | [turn](screenshots/turn.jpg)                                                  |
| Before and after, sitting down                                           | [sit](screenshots/sit.jpg)                                                    |
| The 80 garments, standing                                                | [Kate](screenshots/kate-standing.jpg) · [Remy](screenshots/remy-standing.jpg) |
| The 80 garments, seated                                                  | [Kate](screenshots/kate-seated.jpg) · [Remy](screenshots/remy-seated.jpg)     |
| Lying down, asleep and up again, six garments on both bodies             | [lying](screenshots/lying.jpg)                                                |
| Crouching to build a table                                               | [crouching](screenshots/crouching.jpg)                                        |
| `?renderer=webgpu`                                                       | [webgpu](screenshots/webgpu.jpg)                                              |
| Curtains: before, then High, Low, Medium, four steps past them and Ultra | [curtains](screenshots/curtains.jpg)                                          |
| Curtains again, with the final code: Low, Medium, High and six steps     | [curtains](screenshots/curtains-after-review.jpg)                             |
| The flat at 1440 × 900 and 390 × 844, High and Low                       | [viewports](screenshots/viewports.jpg)                                        |

The five garments of the first three sheets are a long robe, a dress, a kimono, a long cardigan and a scarf. The short skirts are in the sheets of the 80 garments.

- **Found and fixed on the way:** skin through long skirts, a bare knee when crouching, curtains that hung in the sill.
- **Found in the last look, after the pull request was open:** a knee through `full-222` on the way to lying, on High. A few cells took all of the pull, up to 2.6 times
  their width. The clothes now follow the bones on that way. The earlier sheet left out a capture of Kate that had come out standing. The clip `WakeUp` is not
  played by the probe page, so only a unit test covers it. The benchmark was not repeated: none of its scenes lies down, and the change takes work away.
- **Seen and accepted:** a hand on the lap can go through a full skirt; a fold can pinch behind the knee of who sits in `full-222`.
- **The veil of TASK-094** was compared with `main` in the shower visit, undressed: the same.

## Review

A reviewer with a fresh context read `9b2b793`: no blocking defect and seven findings to fix.

| Finding                                                | Outcome                                                 |
| ------------------------------------------------------ | ------------------------------------------------------- |
| A stale cloth file took the whole character down       | The garment stays on the bones; tested                  |
| Sunk skin could open along its seams                   | It sinks by point and not by vertex; tested             |
| Taking a garment off freed buffers of other characters | The last wearer frees them; tested                      |
| Medium downloaded files it never used                  | Fixed                                                   |
| The 1 ms was not true for sheets and one character     | Sheets count; the specification says what is guaranteed |
| No test of a whole garment                             | `wornCloth.test.ts`                                     |
| Evidence missing                                       | This page                                               |

The fixes themselves were not reviewed by anybody else.

## Not checked

- Two players in a live room. The way of the clothes to other players does not change.
- A phone or another graphics card. The mobile pictures are a small window on this computer.
- WebGPU on its WebGL 2 fallback.
