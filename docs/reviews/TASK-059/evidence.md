# TASK-059 evidence — garments, hair cards and secondary motion

Date: 2026-12-17. Machine: Linux laptop, integrated Intel Raptor Lake-S UHD (Mesa, ANGLE OpenGL ES
3.2), headless Chrome 159 with hardware acceleration. The discrete GPU was not used.

- **Before:** `main` at `d06f93d` in a separate worktree (with the DEV character probe copied in so
  the same shots can be taken).
- **After:** branch `feature/character-realism` (uncommitted working tree at capture time).

## 1. Rendered screenshots

Taken with the DEV character probe (`?characterProbe=1`) and `scripts/capture-character.mjs`; the
plans are in [`json/plan-tiers.json`](json/plan-tiers.json) and
[`json/plan-motion.json`](json/plan-motion.json). Every shot ran with zero console errors on both
builds. Before and after shots are separate runs, so animation phases are not frame-synchronised:
the pose can differ slightly between a before and an after image.

- [Tier, hair and outfit sheet](screenshots/contact-tiers.jpg): 28 before/after pairs — Remy and
  Kate idle front, side, back and close-up on High, idle front on Low, Medium and Ultra, walk and
  run, a street outfit (hoodie, cargo pants, boots, backpack, cap), an atelier outfit (sweater,
  pleated skirt, canvas shoes, crossbody bag, round glasses), barber bun with copper dye and barber
  quiff, and the five creator hairstyles (0–4) on Kate.
- [Motion sheet](screenshots/contact-motion.jpg): 14 before/after pairs — stop-and-go, turn with
  long hair and with a ponytail, sit and stand, gestures with a hoodie and with long hair, running
  with a ponytail and backpack, walking and sitting in the pleated skirt.
- Individual frames: [`screenshots/before/`](screenshots/before/), [`screenshots/after/`](screenshots/after/),
  [`screenshots/motion/`](screenshots/motion/).

What the images show (checked by eye):

- Identity: faces, skin, proportions and the default hair are unchanged; the default outfit is now a
  separate tee, jeans and sneakers with fabric texture instead of a recoloured body.
- Garments: hood with drawstrings and zip, ribbed cuffs and hems, leather varsity sleeves, cargo
  pockets and belt, boots with soles; the pleated skirt with bare legs in skin tone.
- Hair: Short, Ponytail, Bun and Long as cards, Original as the GLB hair, barber cuts as cards.
- Motion: long hair and the ponytail lag behind turns and runs, the backpack swings, the skirt hem
  trails while walking and lies over the lap when seated (`clothDrape` 1.00).
- Visible flaws: Kate's Short style reads as a bowl cut; Long hair is bulky from the back; the
  barber topknot has a slightly jagged card edge; the probe has no chair, so the seated skirt's side
  panels hang below the thighs.

## 2. Render statistics per shot (probe, one character)

Before → after. The probe stage adds a floor and lights; the numbers compare the same scene.
Errors are console errors before/after. Raw data: [`json/capture-before.json`](json/capture-before.json),
[`json/capture-after.json`](json/capture-after.json).

| Shot                           | Draw calls before → after | Triangles before → after | Textures before → after | Programs before → after | Errors |
| ------------------------------ | ------------------------- | ------------------------ | ----------------------- | ----------------------- | ------ |
| remy-idle-front-high           | 13 → 17                   | 68,768 → 69,536          | 25 → 31                 | 11 → 17                 | 0/0    |
| remy-idle-side-high            | 13 → 17                   | 68,768 → 69,536          | 25 → 31                 | 11 → 17                 | 0/0    |
| remy-idle-back-high            | 13 → 17                   | 68,768 → 69,536          | 25 → 31                 | 11 → 17                 | 0/0    |
| remy-idle-close-high           | 13 → 17                   | 68,768 → 69,536          | 25 → 31                 | 11 → 17                 | 0/0    |
| remy-walk-side-high            | 13 → 17                   | 68,768 → 69,536          | 25 → 31                 | 11 → 17                 | 0/0    |
| remy-run-side-high             | 13 → 17                   | 68,768 → 69,536          | 25 → 31                 | 11 → 17                 | 0/0    |
| remy-idle-front-low            | 13 → 17                   | 68,768 → 69,216          | 21 → 17                 | 5 → 8                   | 0/0    |
| remy-idle-front-medium         | 13 → 17                   | 68,768 → 69,344          | 25 → 26                 | 11 → 15                 | 0/0    |
| remy-idle-front-ultra          | 13 → 17                   | 68,768 → 69,792          | 25 → 31                 | 11 → 17                 | 0/0    |
| kate-idle-front-high           | 12 → 16                   | 117,618 → 118,386        | 18 → 30                 | 15 → 20                 | 0/0    |
| kate-idle-side-high            | 12 → 16                   | 117,618 → 118,386        | 18 → 30                 | 15 → 20                 | 0/0    |
| kate-idle-back-high            | 12 → 16                   | 117,618 → 118,386        | 18 → 30                 | 15 → 20                 | 0/0    |
| kate-idle-close-high           | 12 → 16                   | 117,618 → 118,386        | 18 → 30                 | 15 → 20                 | 0/0    |
| kate-walk-side-high            | 12 → 16                   | 117,618 → 118,386        | 18 → 30                 | 15 → 20                 | 0/0    |
| kate-run-side-high             | 12 → 16                   | 117,618 → 118,386        | 18 → 30                 | 15 → 20                 | 0/0    |
| kate-idle-front-low            | 12 → 16                   | 117,618 → 118,066        | 14 → 16                 | 7 → 10                  | 0/0    |
| kate-idle-front-medium         | 12 → 16                   | 117,618 → 118,194        | 18 → 25                 | 15 → 18                 | 0/0    |
| kate-idle-front-ultra          | 12 → 16                   | 117,618 → 118,642        | 18 → 30                 | 15 → 20                 | 0/0    |
| remy-outfit-street-front-high  | 27 → 47                   | 81,312 → 91,388          | 24 → 38                 | 20 → 25                 | 0/0    |
| remy-outfit-street-back-high   | 27 → 47                   | 81,312 → 91,388          | 24 → 38                 | 20 → 25                 | 0/0    |
| kate-outfit-atelier-front-high | 30 → 42                   | 140,274 → 138,498        | 22 → 33                 | 27 → 34                 | 0/0    |
| kate-barber-bun-close-high     | 14 → 17                   | 93,738 → 98,892          | 17 → 30                 | 16 → 23                 | 0/0    |
| remy-barber-quiff-close-high   | 15 → 18                   | 59,964 → 66,633          | 22 → 29                 | 13 → 20                 | 0/0    |
| kate-hair0-close-high          | 12 → 17                   | 117,618 → 99,664         | 18 → 30                 | 15 → 23                 | 0/0    |
| kate-hair1-close-high          | 12 → 16                   | 117,618 → 118,386        | 18 → 30                 | 15 → 20                 | 0/0    |
| kate-hair2-close-high          | 12 → 17                   | 117,618 → 107,388        | 18 → 31                 | 15 → 23                 | 0/0    |
| kate-hair3-close-high          | 12 → 17                   | 117,618 → 104,452        | 18 → 30                 | 15 → 23                 | 0/0    |
| kate-hair4-close-high          | 12 → 17                   | 117,618 → 108,424        | 18 → 31                 | 15 → 23                 | 0/0    |

## 3. Secondary-motion counters (after, High)

From [`json/capture-motion-after.json`](json/capture-motion-after.json). Steps are the spring and
cloth solver steps counted during the measured window. Zero joints means the look has no simulated
part (short or native hair, no skirt, no bag): it is skeletal animation only.

motion-before ANGLE (Intel, Mesa Intel(R) Graphics (RPL-S), OpenGL ES 3.2)
motion-after ANGLE (Intel, Mesa Intel(R) Graphics (RPL-S), OpenGL ES 3.2)

| Shot                     | Draw calls | Triangles | Spring joints | Cloth particles | Lap drape | Spring steps | Cloth steps | Errors |
| ------------------------ | ---------- | --------- | ------------- | --------------- | --------- | ------------ | ----------- | ------ |
| remy-stopgo-side-high    | 17         | 69,536    | 0             | 0               | 0.00      | 0            | 0           | 0      |
| kate-stopgo-side-high    | 24         | 120,386   | 0             | 196             | 0.00      | 0            | 104         | 0      |
| remy-turn-front-high     | 18         | 75,130    | 20            | 0               | 0.00      | 245          | 0           | 0      |
| kate-turn-front-high     | 17         | 107,388   | 3             | 0               | 0.00      | 243          | 0           | 0      |
| remy-sit-side-high       | 17         | 69,536    | 0             | 0               | 0.00      | 0            | 0           | 0      |
| kate-sit-front-high      | 24         | 120,386   | 0             | 196             | 1.00      | 0            | 315         | 0      |
| remy-stand-side-high     | 17         | 69,536    | 0             | 0               | 0.00      | 0            | 0           | 0      |
| remy-gesture-front-high  | 25         | 73,928    | 4             | 0               | 0.00      | 109          | 0           | 0      |
| kate-gesture-front-high  | 17         | 108,424   | 20            | 0               | 0.00      | 321          | 0           | 0      |
| kate-run-back-bag-high   | 19         | 107,652   | 4             | 0               | 0.00      | 572          | 0           | 0      |
| kate-sit-side-skirt-high | 24         | 120,386   | 0             | 196             | 1.00      | 0            | 317         | 0      |
| kate-walk-skirt-high     | 24         | 120,386   | 0             | 196             | 0.08      | 0            | 225         | 0      |

## 4. Frame rate: interleaved before/after benchmark

`scripts/benchmark-fps.mjs`, plaza map as the game loads it (with its five NPCs), `?adaptive=0` (adaptive
quality off), DPR 2, `--no-blur`, 20 s sample, production builds served by `vite preview` on two
ports. Three rounds; the order alternates (odd rounds before first, even rounds after first). The
script is [`json/bench/run.sh`](json/bench/run.sh); the 24 raw files are in
[`json/bench/`](json/bench/). Medians of the three runs:

| Tier   | Before FPS / p95 ms | After FPS / p95 ms | FPS change | p95 change | Runs (avg FPS) before → after       |
| ------ | ------------------- | ------------------ | ---------- | ---------- | ----------------------------------- |
| Low    | 60 / 19.2           | 60 / 19.2          | 0.0 %      | 0.0 %      | 60, 60, 58.1 → 60, 60, 60           |
| Medium | 39.6 / 31.4         | 39.7 / 30.2        | +0.3 %     | −3.8 %     | 37.9, 40.3, 39.6 → 37, 41.4, 39.7   |
| High   | 25.8 / 43.3         | 24.5 / 43.3        | −5.0 %     | 0.0 %      | 23.2, 25.9, 25.8 → 22.1, 24.5, 24.7 |
| Ultra  | 15.1 / 79.7         | 15.0 / 71.1        | −0.7 %     | −10.8 %    | 14.1, 15.2, 15.1 → 13.7, 15, 15     |

All tiers are inside the bounds (average FPS ≤ 10 % lower, p95 ≤ 15 % higher). Low is capped by
the 60 Hz display, so it cannot show a cost. Run-to-run spread (about ±1.5 FPS on Medium and High)
is as large as most of the differences. High drops about 1 FPS in every round and Ultra 0.1 to 0.4
FPS in every round; both are small but consistent costs. The p95 improvement on Ultra is noise, not a gain. The High and Ultra 60 FPS targets were
already missed by the baseline on this GPU at DPR 2. All 24 runs: exit code 0, hardware WebGL, no
console errors.

## 5. CPU cost of the simulation per character

A temporary vitest harness (not committed) ran the worst-case look — Long hair (20 joints), zip
hoodie (4 drawstring joints) and pleated skirt — on the test mannequin with a swinging hip and leg,
600 frames × 5 repeats after warm-up, under Node on the same machine. Median CPU time of
`CharacterWardrobe.update` per frame:

| Tier   | Spring joints | Cloth particles | ms per character per frame | × tier character cap |
| ------ | ------------- | --------------- | -------------------------- | -------------------- |
| Low    | 24 (20 Hz)    | 64 (kinematic)  | 0.028                      | × 1 = 0.03 ms        |
| Medium | 24 (30 Hz)    | 100             | 0.049                      | × 4 = 0.20 ms        |
| High   | 24 (60 Hz)    | 196             | 0.139                      | × 8 = 1.1 ms         |
| Ultra  | 24 (60 Hz)    | 324             | 0.276                      | × 14 = 3.9 ms        |

The last column is the upper bound when every simulated character wears the worst-case look; the
plaza has six characters. Browser JIT timing will differ from Node.

## 6. Tests and checks

- `src/game/wardrobe` and `src/game/cosmetics`: 8 files, all passing; see
  [testing](../../technical/testing.md#task-059-garment-hair-and-secondary-motion-checks-2026-12-17).
- `npx pnpm check`: see the task record.

## 7. Not verified

- The discrete GPU, a phone, Safari and Firefox.
- A crowd frame-rate benchmark: the probe crowd mode is DEV-only, so only the CPU harness above
  measures the cost of many simulated characters.
- A live multiplayer session with real remote players (remote players use the same component and
  the synced `hairStyle`; their outfits stay default until TASK-060).
