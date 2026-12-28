# TASK-090 evidence — walking again, hands that work and meals at a table

Date: 2026-12-28. Baseline: `99adcc0` (TASK-089), in a worktree. [Specification](../../specs/TASK-090-fluid-animation.md).
The two test pages were copied to the baseline, so both builds were seen from the same place.

## Paces

Two accounts in the plaza of the local stack, Medium, each in a browser of its own. The first one moved; both screens were
read every 250 ms.

| Input             | Speed   | Clips of the player  | Clips on the other screen | Both ended at the same place |
| ----------------- | ------- | -------------------- | ------------------------- | ---------------------------- |
| One click         | 1.6 m/s | Walk, start and stop | The same                  | Yes                          |
| Double click      | 3.4 m/s | Jog, start and stop  | The same                  | Yes                          |
| Movement key      | 1.6 m/s | Walk                 | The same                  | Yes                          |
| The key and Shift | 3.4 m/s | Jog                  | The same                  | Yes                          |
| Shift let go      | 1.6 m/s | Walk                 | The same                  | Yes                          |

Before, the other screen showed a walk at any speed. The action overlay and every render put a remote player at the last
reported place, so in two of every three frames they did not move at all and their estimated speed was a third of the real one.

## Hands and what they move

Every recipe and errand, frame by frame at 30 a second, with the bones of the bodies. Before is the first measurement, of
the old acts with the female body.

| What                                         | Before   | After, both bodies          |
| -------------------------------------------- | -------- | --------------------------- |
| Furthest a thing moved from the nearest palm | 0.86 m   | Under 0.26 m, to its middle |
| The parcel, as it leaves the fridge          | 0.86 m   | Under 0.26 m                |
| Closest a dish got to the middle of the head | 0.15 m   | Over 0.27 m                 |
| Fastest hand                                 | 12.6 m/s | Under 6 m/s                 |

`contact.test.ts` holds the right column.

## What was looked at

Strips of pictures, read one by one. Desktop unless it says otherwise.

| Scene                                                                                        | Where                   |
| -------------------------------------------------------------------------------------------- | ----------------------- |
| A roast chicken and an omelette, from the fridge to the dish, from four sides                | Test page               |
| Serving, washing up in the sink, loading a dishwasher, opening the wardrobe                  | Test page               |
| Roast chicken, salad, a baguette and coffee at a table; pasta, a sandwich and coffee on foot | Test page, both bodies  |
| Serving and eating at home, on both chairs of the table                                      | Local stack, signed in  |
| Cooking a roast chicken from the panel, paid, until the room put it on the worktop           | Local stack, 390 × 844  |
| Workers who put a chair together; sitting, talking, waving, standing, walking                | Test page               |
| The new hints in the corner and in the settings                                              | Local stack, 1280 × 800 |

- [Taking the food, before and after](screenshots/cook-gather-before-above-after-below.jpg)
- [The low cabinet and the worktop, before and after](screenshots/cook-cabinet-before-above-after-below.jpg)
- [Cutting and the oven](screenshots/cook-oven.jpg)
- [Roast chicken at a table, before and after](screenshots/eat-at-table-before-above-after-below.jpg)
- [Salad at a table, before and after](screenshots/eat-salad-before-above-after-below.jpg)
- [Eating at home in the real game](screenshots/home-dining-live.jpg)

Found this way and fixed: a lean that stayed on while people walked between two places; a jog started for a walk; deep bends for
food at the back of the worktop; a pan that rose faster than who carried it; a stiff wait before the oven, bent over the worktop.

## Frame rate

**Verdict: Low passes. Medium, High and Ultra are not proven.** The limit was that no repeat may lose more than 5 % of the
frames or 1.5 ms at p95.

Production builds, plaza, signed in, 1440 × 900, dpr 1, integrated Intel GPU (RPL-S), no limit of frames of its own, order of the
builds changed each round. Medians of three.

| Tier   | FPS         | p95 ms      | GPU ms      | CPU ms    | Draw calls  | Repeats outside | Verdict      |
| ------ | ----------- | ----------- | ----------- | --------- | ----------- | --------------- | ------------ |
| Low    | 60.0 → 60.0 | 19.0 → 18.8 | 7.5 → 6.6   | 7.6 → 7.5 | 1378 → 1378 | 0 of 3          | Pass         |
| Medium | 60.0 → 59.9 | 19.1 → 19.2 | 8.9 → 9.3   | 7.4 → 7.3 | 679 → 679   | 1 of 3          | Inconclusive |
| High   | 50.1 → 48.3 | 25.4 → 26.6 | 13.9 → 14.2 | 8.9 → 9.1 | 874 → 874   | 1 of 3          | Inconclusive |
| Ultra  | 45.1 → 44.5 | 28.1 → 30.9 | 15.1 → 15.4 | 9.9 → 9.7 | 871 → 871   | 2 of 3          | Inconclusive |

What is drawn is the same and no asset changed, so the spread is probably of the machine; that is a reading and not a proof. The game
itself is limited to 30 frames. Not measured: somebody who cooks, other GPUs, a phone. The files do not say whether the adaptive
quality acted. Raw files: [`bench/`](bench/).

## Known limits

- Other players do not see how somebody cooks: the room says that they do, not how.
- Skin shows at the collar of the default shirt when both arms are far ahead, as before.
- The place that is served before sitting down is held in the first pose of the recorded clip, with the feet apart.
- A recipe that was left after its first step begins that step again, once, because the steps have other lengths.
- On a phone the bar that offers a serving is wider than the screen. It was so before and was not touched.
- React warns in development that a root is unmounted while rendering. The baseline does it too.
