# TASK-099: evidence

Base is `main` at `686aae2`. The review was made by the author of the change; nobody else has reviewed it.

## Every action

`everyAction.test.ts` plays 92 actions with both bodies at 30 frames per second, over the recorded idle clip, and reads the **finished** posture. The table counts the runs, of 184, that broke a limit in the first version of this branch (`d234784`) and now.

| Limit                          | First version | Worst then | Now |
| ------------------------------ | ------------- | ---------- | --- |
| Shoulder raised over 160°      | 34            | 162°       | 0   |
| Shoulder behind over 50°       | 12            | 56°        | 0   |
| Upper arm twist, −80° to 70°   | 96            | 178°       | 0   |
| Wrist up or down over 70°      | 11            | 80°        | 0   |
| Wrist to a side, −20° to 30°   | 114           | 63°        | 0   |
| Hip, knee, turn of the head    | 0             |            | 0   |
| Hand inside the head           | 21            | 6.8 cm     | 0   |
| Hand inside the trunk          | 76            | 9.0 cm     | 0   |
| Elbow that jumps round its arm | 81            | 171°       | 0   |
| Knee that jumps round its leg  | 2             | 90°        | 0   |

What the test does not say:

- An elbow may be anywhere from 0° to 145°. The 5° of the request hold for reaches only: 92 of 184 runs go under 5° where the recorded clip lets the arm hang.
- There is a margin of 1°. A jump is more than 45° in a frame, and is not read while the limb is bent under 25°.
- Head and trunk are ellipsoids at 0.86 of the skin, with 1 mm of margin, so a shallow graze of the skin is not seen.
- Walking and the gestures alone are not in it, nor the one posture that waits with a hand on the door handle (`receiveDelivery.ts`).

Two contact checks changed with the solver. The bed test now lets the arms settle for 10 frames in each look, because an arm no longer gets to a far posture in one. The hands rise 12 cm instead of 6 cm on the way to the blanket. The contact thresholds are the same.

## Seen on screen

- [Remy dressed](poses-remy-dressed.jpg), [Remy covered](poses-remy-bare.jpg), [Kate dressed](poses-kate-dressed.jpg) and [Kate covered](poses-kate-bare.jpg): rest, arms up, to the front, crossed, on the head, crouching and sitting. Rows are before and after from the front, then before and after from three quarters.
- [Mobile](mobile.jpg), 390×844.
- [WebGPU](webgpu.jpg) on the Intel GPU, before and after for each body. Forced Vulkan on the NVIDIA GPU loses the device (`VK_ERROR_OUT_OF_DEVICE_MEMORY`), on `main` too.
- The whole wardrobe in 132 outfits, at rest and with the arms up: [Remy](wardrobe-remy-rest.webp), [arms up](wardrobe-remy-up.webp), [Kate](wardrobe-kate-rest.webp), [arms up](wardrobe-kate-up.webp). Looked at as contact sheets, not piece by piece at full size.

Better: with the hands on the head the elbows are in front of the shoulders, the shoulder rises with the arm, and necklines no longer tear.

Still not right:

- With the arms straight up there is a crease in the skin at the shoulder, and short sleeves bunch up at the armpit.
- Remy's hands have the same length as before: `proportions` does not change them.
- Wide sleeves of a few robes and gowns fold over the head with the arms up. Not compared with `main`.
- Moving pictures of the actions were not recorded or watched. The jumps are measured by the test; whether a movement looks natural is for TASK-100.

## Cost

Processor time of the posture of a character, mean of three interleaved rounds: shower 0.036 → 0.046 ms, bath 0.035 → 0.046 ms, cooking 0.034 → 0.044 ms. That is about 0.01 ms more; the limit is 0.1 ms. Measured before the last change of the skin weights and of the most lift of the collarbone.

Frames, signed in, plaza, Intel GPU, 1440×900 at DPR 1 (the specification said 1280×720), 10 s of warm-up and 20 s of sample, interleaved, final assets and solver. No pair loses more than 5 % of frames or 1.5 ms in mean, p50 or p95:

| Tier and run | FPS         | Change | p50 ms      | p95 ms      | Result |
| ------------ | ----------- | ------ | ----------- | ----------- | ------ |
| low 1        | 60 → 59.8   | -0.3 % | 16.7 → 16.7 | 19.4 → 19.6 | pass   |
| low 2        | 60 → 60     | 0.0 %  | 16.7 → 16.7 | 19.4 → 18.7 | pass   |
| low 3        | 60 → 60     | 0.0 %  | 16.7 → 16.7 | 19 → 19     | pass   |
| medium 1     | 60 → 60     | 0.0 %  | 16.6 → 16.7 | 19.2 → 18.8 | pass   |
| medium 2     | 57.9 → 59.3 | 2.4 %  | 16.7 → 16.7 | 19.6 → 19.4 | pass   |
| medium 3     | 60 → 60     | 0.0 %  | 16.7 → 16.6 | 18.9 → 19.6 | pass   |
| high 1       | 49.3 → 50.2 | 1.8 %  | 19.6 → 19.3 | 25.2 → 24.5 | pass   |
| high 2       | 50.2 → 51.1 | 1.8 %  | 19.6 → 19.2 | 24.2 → 23.5 | pass   |
| high 3       | 49.2 → 48.4 | -1.6 % | 19.4 → 19.7 | 26.6 → 27.3 | pass   |
| ultra 1      | 47.2 → 46.9 | -0.6 % | 20.7 → 20.7 | 26.5 → 26.5 | pass   |
| ultra 2      | 47.1 → 45.6 | -3.2 % | 20.7 → 20.6 | 26.6 → 27.8 | pass   |
| ultra 3      | 45.5 → 46.1 | 1.3 %  | 21.1 → 20.8 | 29.1 → 28.1 | pass   |

The plaza has characters that stand and walk. No home action was on screen during the benchmark.
