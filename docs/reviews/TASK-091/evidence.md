# TASK-091 evidence — bladder and hygiene

Date: 2026-12-29. Baseline: `8df8982` (`main`). [Specification](../../specs/TASK-091-bathroom-needs.md).

## In the real game

Local stack, signed in, two windows of one account in its flat, 1280 × 800. The needs were set in the database to 18 (bladder) and 22 (hygiene)
before entering. Both windows were read every 2.5 seconds.

| Step                                                          | Seen in the window that washes  | Seen in the other one                              |
| ------------------------------------------------------------- | ------------------------------- | -------------------------------------------------- |
| The other one stands in the bathroom; the shower is asked for | Walks there and waits           | Told to leave; walks out by the door, to the hall  |
| It begins                                                     | Undresses                       | Same act, same second, same mosaic; the door shuts |
| The other one walks to the bathroom                           |                                 | Stops at the door, with the notice                 |
| The end of the washing                                        | Hygiene 22 → 100                | Hygiene 100 too                                    |
| The end of the dressing, second 44.6                          | Free again                      | Walks in                                           |
| The row in the database afterwards                            | `bladder` 16.4, `hygiene` 99.88 |                                                    |

Also there:

- The toilet, by a right click and its menu, with the woman: 20.9 s sitting, Bladder 15 → 100 in both windows.
- On a phone screen (390 × 844), a held finger opened the same menu. The other window had got to the toilet first, and the phone said that it was taken.
- The shower from the Home panel, on the phone and on the desktop, ended early with **Finish**: it went from second 14 to 34 and the character dressed.
- A bathtub bought for 599 € (2,000 € → 1,401 €) in place of the shower and the washbasin. The delivery was skipped by hand in the database. Then the whole
  bath, on Ultra, seen from a window on Low with whole walls and with only the skirting.

The images of the containers were built again at the end: all healthy, the container smoke test passed, and a new account took a shower from
the Home panel of the served build, cut it short and dressed.

`scripts/verify-local-supabase.sh`: 81 checks passed. `supabase/local/verify.sql` passed in the migration container.

## What was looked at

Strips of pictures, read one by one. The first four are of the test page.

- [The shower, half walls, the man](screenshots/shower.jpg)
- [The bathtub, the woman](screenshots/bath.jpg)
- [The toilet: standing, and sitting to poo](screenshots/toilet.jpg)
- [The clothes on a coat stand](screenshots/coat-stand.jpg)
- [Two windows, live: the bather on the left and the other one on the right](screenshots/two-windows-live.jpg)
- [Phone, live: the menu, the other window on the toilet, the shower and the Home panel](screenshots/phone-live.jpg)
- [Ultra, and the same bather as a simple figure on Low, live](screenshots/ultra-and-low-live.jpg)

Found this way and fixed: a mosaic that was never drawn; knees through the side of the bathtub; feet that stretched through the tray of
the shower to the floor; trousers that lay beside the ankles; specks of skin between the squares; steam like bubbles; a squat too deep to push the trousers down.

## Frame rate

Limit: no repeat may lose more than 5 % of the frames or 1.5 ms at p95.

Production builds, the flat with nobody washing, signed in, 1440 × 900, dpr 1, integrated Intel GPU (RPL-S), adaptive quality off, no limit of frames of
its own, 30 s each, order of the builds changed each round, no room server. Medians of three.

| Tier   | FPS     | p95 ms      | GPU ms      | CPU ms    | Draw calls | Repeats outside | Verdict |
| ------ | ------- | ----------- | ----------- | --------- | ---------- | --------------- | ------- |
| Low    | 60 → 60 | 17.5 → 17.4 | 2.38 → 2.39 | 2.3 → 2.3 | 117 → 117  | 0 of 3          | Pass    |
| Medium | 60 → 60 | 17.4 → 17.4 | 8.74 → 8.75 | 3.2 → 3.3 | 154 → 154  | 0 of 3          | Pass    |
| High   | 60 → 60 | 17.5 → 17.4 | 9.29 → 8.84 | 3.5 → 3.4 | 155 → 155  | 0 of 3          | Pass    |
| Ultra  | 60 → 60 | 17.5 → 17.5 | 9.19 → 9.68 | 3.5 → 3.5 | 155 → 155  | 0 of 3          | Pass    |

During a shower there is no baseline, so it is compared with the same flat a moment before. Development build, one run for each tier:

| Tier  | Idle     | Undressing                | Washing                   | Dressing |
| ----- | -------- | ------------------------- | ------------------------- | -------- |
| Low   | 60.1 FPS | 59.3, worst frame 66.7 ms | 59.9, worst frame 50 ms   | 60.1     |
| High  | 60.0 FPS | 58.9, worst frame 66.7 ms | 59.8, worst frame 66.7 ms | 60.1     |
| Ultra | 60.1 FPS | 59.5, worst frame 50.1 ms | 59.9, worst frame 33.4 ms | 60.1     |

The p95 was 16.8 ms at most. The single long frames come when something is shown for the first time; which part they go in was not looked into. Raw files: [`bench/`](bench/).

## Found in the review of the diff

By the author, so it is not independent. Both have a test that failed before the fix.

- Somebody inside could begin with the toilet while the shower waited for the room to be empty, and stay in it with who undressed.
- More than three orders given on the way out set the character free inside, until the room took them out.

The two windows, the containers and the benchmark were run before these fixes and not again. None of the fixes touches what is drawn.

## Known limits

- A home admits only its own account, so the others in a bathroom are, today, other windows of it. There is no public bathroom: the rule for one is covered by a
  test with a flat without the door.
- The man at the toilet was seen on the test page, and what the room picks in its tests; live, only the woman.
- That nothing is bare without the mosaic is proven for the plan, 30 times a second, and seen in the pictures. No test looks at every drawn frame.
- On Low, the simple figure of another man who pees standing has no squares: nothing of it is bare.
- Not checked: reduced motion, the English texts on screen, and somebody taken out by force or while seated in the real game, which only the tests of the room cover.
- Not checked: WebGPU, which the browser of the tests cannot start; other GPUs; a real phone; a one-piece dress in a picture.
- On Low other players are simple figures that do not sit or lie, here as with a sofa. They do have the squares.
- Behind the mosaic the skin has painted underwear, which is part of its texture.
- React logs `removeChild` now and then on arriving at the flat in development. The baseline does it too: once in five trips.
