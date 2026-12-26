# TASK-082 evidence — home delivery

Date: 2026-12-26. Baseline: `main` at `34b101c`.

## Automated checks

| Check                                                                                                                   | Result |
| ----------------------------------------------------------------------------------------------------------------------- | ------ |
| `pnpm check`: format, docs, lint, types, tests and builds                                                               | Pass   |
| `verify.sql` on a new plain Postgres with every migration, and in the Compose `migrate` service on the volume there was | Pass   |
| `scripts/verify-local-supabase.sh` against the local Supabase stack                                                     | Pass   |
| `podman compose --profile test run --rm --no-deps smoke`                                                                | Pass   |
| `pnpm security:scan`                                                                                                    | Pass   |

## Game

Local stack, two new confirmed accounts, Chromium through the Playwright MCP, 1440 × 900 on Medium unless said. "Containers" means
the images of the first pass; "Vite" a development server against the same game server and database, after moving the hinges of the
door and the state in the HUD.

| Check                                                                                                                                                                                                | Result | Where      |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | ---------- |
| A microwave and a chair for 139.90 €: the ticket says the delivery is free, 2,000 € become 1,860.10 €, and the workers are on their way                                                              | Pass   | Containers |
| About 10 seconds later the sign is over the door, with the notice and the button; blue tape marks the place of the chair                                                                             | Pass   | Containers |
| Pressing the sign: the character walks, the door opens, the worker steps in and says hello, and the first box comes in                                                                               | Pass   | Both       |
| The same with `Enter` on the button of the HUD, focused by the script, and with a mouse click on it at 390 × 844                                                                                     | Pass   | Vite       |
| From the sofa: the character stands up, walks and opens                                                                                                                                              | Pass   | Vite       |
| A second window sees the order, the door and the work at the same time                                                                                                                               | Pass   | Vite       |
| The browser does not offer the chair on order as a seat, and does once it is unpacked (asked to its code, not by clicking)                                                                           | Pass   | Vite       |
| The editor says to wait while they work                                                                                                                                                              | Pass   | Containers |
| Reloading in the middle: 1 of 2 ready, and the second is ready on time                                                                                                                               | Pass   | Containers |
| Closing the game in the middle and coming back: finished, and nobody inside                                                                                                                          | Pass   | Vite       |
| Nine small pieces: two workers at once                                                                                                                                                               | Pass   | Vite       |
| On the final images: a plant and a washing machine on order are marked in the editor; the plant is sold for 37.95 € before it comes, the balance matches, and the washing machine is delivered alone | Pass   | Containers |
| The button inside its bar at 320, 390, 768 and 844 px; English                                                                                                                                       | Pass   | Vite       |

Each kind of package was also looked at in the development probe, stopped at several moments: a fridge, a double bed laid down from
its end, a chair in the arms, a microwave on a worktop, a lamp on a table, a wall unit lifted to the wall, and two rugs.

- [At the door](screenshots/at-the-door.jpg), [the greeting and the hand truck](screenshots/door-and-hand-truck.jpg)
- [A rug and a fridge on High, and three workers at once](screenshots/unpacking.jpg)
- [Low and Ultra](screenshots/low-and-ultra.jpg), and [390 × 844](screenshots/mobile.jpg)

Found and fixed on the way: the open leaf hid the worker who greets, so the hinges are on the other side; a notice covered the
state of the delivery; on a phone the state covered the chat, and its button left the bar at 320 px; a corner of the landing showed
behind the wall; rugs were under the floor while they unrolled; the hand truck went into the worktop; and in a crowded flat two
workers could stand on the same spot, which has a test that fails without the fix.

### Console

`Attempted to synchronously unmount a root while React was already rendering` appears in development when an `Html` label of drei
leaves the scene, the new sign among them. It already did with the ones there were. Nothing visible happens.

## Frame rate

Production builds, map `house` without a delivery, `?adaptive=0&fpsCap=0`, `--no-blur`, 1440 × 900 at DPR 1, 4 s warm-up, 15 s
samples, Intel Raptor Lake-S iGPU, headless Chromium, both versions interleaved with the order rotated. Another task was measuring
on the same machine: each run had it alone. Limits, against the baseline of the same repeat: at most 5 % less FPS and 10 % more
p95. Medians of three repeats, FPS / p50 ms / p95 ms:

| Tier   | Before             | After              | Repeats outside |
| ------ | ------------------ | ------------------ | --------------- |
| Low    | 60.0 / 16.7 / 17.5 | 60.0 / 16.6 / 17.5 | 0 of 3          |
| Medium | 60.0 / 16.7 / 18.0 | 60.0 / 16.7 / 17.9 | 0 of 3          |
| High   | 60.0 / 16.7 / 18.0 | 60.0 / 16.7 / 18.3 | 0 of 3          |
| Ultra  | 60.0 / 16.7 / 17.9 | 60.0 / 16.6 / 18.6 | 0 of 3          |

**Every tier passes.** The runs reach the 60 Hz of the screen, so they show no loss and not the margin that is left.

What a delivery costs, with three workers opening 13 appliances, in the development probe, without a frame cap, 9 s once each:

| Tier   | Empty flat, FPS / p50 / p95 / longest ms | Three workers             |
| ------ | ---------------------------------------- | ------------------------- |
| Low    | 239.9 / 4.2 / 4.3 / 8.4                  | 240.0 / 4.2 / 4.3 / 4.3   |
| Medium | 135.8 / 8.3 / 12.5 / 16.7                | 112.2 / 8.3 / 12.6 / 20.8 |
| High   | 111.2 / 8.4 / 12.6 / 16.7                | 98.3 / 8.4 / 12.6 / 20.8  |
| Ultra  | 82.7 / 12.5 / 16.7 / 25.0                | 75.5 / 12.5 / 20.8 / 25.1 |

No long tasks in any of them. The game is capped at 30 FPS (33.3 ms). Medium was measured again in the second pass, because its first figures were disturbed; the screen
of the browser goes up to 240 Hz.

## Second pass (2026-12-26)

The first version of this file said more than had been tried, so the missing cases were tried in the game, against the local stack.
They found two more defects.

| Defect                                                                                                                              | After the fix                                                                                                                       |
| ----------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Two windows of the account opening the door within a second: the second said that the workers could not come in                     | Each window is told that the door is open. Tried with both at once and a third try 0.4 s later; the room test fails without the fix |
| The first worker never raised his hand, because the wave was asked for while he was still walking, and the player waved at the wall | He raises it once he has stopped, and the player turns to him                                                                       |

| Case                                                                                                                                | Result |
| ----------------------------------------------------------------------------------------------------------------------------------- | ------ |
| A delivery of 17 pieces from beginning to end on High, with three workers: 15 appliances and two lamps in 244 s, all in their place | Pass   |
| Reaching **Open the door** with `Tab` (11 presses, with a visible focus) and pressing `Enter`                                       | Pass   |
| Buying, storing, taking out and opening with taps on a touch screen of 390 × 844 (emulated) on Low                                  | Pass   |
| A plant stored while on order leaves the visit, comes back to it when it is taken out, and nothing more is charged                  | Pass   |
| The greeting seen close: both face each other with a hand up                                                                        | Pass   |
| On the final images: a chair bought, brought and unpacked from beginning to end, with the door closed after the worker              | Pass   |
| In the probe: the cardboard on Low without stripes, and the hand truck of a microwave beside the worktop                            | Pass   |

- [The greeting](screenshots/greeting.jpg) and [three workers in the game](screenshots/three-workers.jpg)

The hand of the player goes to the handle while the door opens, but their own body hides it from the camera.

A home that already has something hanging in front of the front door keeps it, but cannot save other changes until it is moved: the
editor names the piece.

The frame rate runs of the table are of commit `2b50dda`. What changed later is only at work during a delivery.

## Not run

- Ultra in the game: it was seen in the development probe only.

- A real phone, a discrete GPU, browsers other than Chromium, WebGPU and screen readers.
- The deployment order against a hosted database.
- An independent review.
