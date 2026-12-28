# TASK-088 evidence — kitchen cleanup

Date: 2026-12-28. Baseline: `main` at `cc51172`. [Specification](../../specs/TASK-088-kitchen-cleanup.md).

## The crash

A temporary test on `cc51172` built the scene of the two cases, and both threw `Cannot read properties of undefined (reading 'at')` in
`standAt`: serving a plated dish with something on every worktop, and washing up at the sink with no kitchen cabinet. The tests that stay in
`homeKitchen.test.ts` failed before the fix, as did the one of the servings in `packages/validation`.

## Automated checks

| Check                                                                                               | Result                                                                         |
| --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `pnpm check` on the host: format, docs, lint, types, tests and build                                | Pass: 1,865 tests (web 1,287, game config 380, game server 161, validation 37) |
| Every pose, visible object and vertex count, each 0.25 s of 16 activities, two homes, low and ultra | Same                                                                           |

The second one was a temporary test that made a hash of each of the 64 cases before and after the change.

## Seen in the browser

Chromium, the development server, Spanish, 1440 × 900 and 390 × 844. The panel and the notices are the ones of the game, put over the
`mallProbe` view of the home with a made-up kitchen: **without an account, the room or the database**.

| State                                                                                | Desktop | Mobile   |
| ------------------------------------------------------------------------------------ | ------- | -------- |
| Kitchen not known: both tabs say there is no connection, and cooking is disabled     | Pass    | Cook tab |
| A dish half done, with its two buttons                                               | Pass    | Pass     |
| A dish on the worktop: notice, and the tab counts only the fridge                    | Pass    | List     |
| Serving with the worktops taken, and washing up with no cabinet: notice, scene stays | Pass    | Not seen |

- [Panel on desktop](screenshots/panel-desktop.jpg), [on mobile](screenshots/panel-mobile.jpg) and [the worktops taken](screenshots/missing-worktop.jpg)

## Frame rate

Production builds of `cc51172` and `d5462b5` without the address of Supabase, `?adaptive=0&fpsCap=0`, `--idle --no-blur`, 1440 × 900 at DPR 1, 4 s
warm-up, 12 s samples, Intel Raptor Lake-S iGPU, headless Chromium, interleaved. Limits, set before: at most 5 % less FPS and 10 % more p95
than the baseline of the same repeat. Medians of three repeats, FPS / p50 ms / p95 ms; raw files in `bench/`. Nobody was signed in. Only the home
was measured, because nothing that other maps draw has changed.

| Tier   | Before             | After              | Repeats outside | GPU ms  | Draw calls |
| ------ | ------------------ | ------------------ | --------------- | ------- | ---------- |
| low    | 60.0 / 16.6 / 17.6 | 60.0 / 16.7 / 17.6 | 0 of 3          | 1.9→1.9 | 115→115    |
| medium | 60.0 / 16.7 / 17.8 | 60.0 / 16.7 / 17.8 | 0 of 3          | 5.6→5.7 | 152→152    |
| high   | 60.0 / 16.7 / 17.9 | 60.0 / 16.7 / 18.0 | 0 of 3          | 5.9→6.2 | 153→153    |
| ultra  | 60.0 / 16.7 / 17.8 | 60.0 / 16.7 / 17.9 | 0 of 3          | 5.9→5.7 | 153→153    |

**Verdict: pass.**

## Known limits

- Not played with an account: that "thrown away" waits for the room, and that the room refuses other servings, is only checked by unit tests.
- The frame rate while cooking was not measured. The poses and the objects drawn are the same.
- Not measured or seen: the dedicated GPU, WebGPU, a real phone, and Safari or Firefox.
- The change is reviewed only by its author.
