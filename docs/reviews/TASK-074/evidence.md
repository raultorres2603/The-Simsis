# TASK-074 evidence — wall view and doors in the flat

Date: 2026-12-23. Baseline: `main` at `aee5f2e`.

## Automated checks

| Check                                                                     | Result |
| ------------------------------------------------------------------------- | ------ |
| `pnpm check` (format, docs, lint, types, tests, builds)                   | Pass   |
| `scripts/verify-local-supabase.sh` against the local Supabase stack       | Pass   |
| `verify.sql` on a clean bootstrap (Compose `migrate` service)             | Pass   |
| `pnpm local:up` images and `podman compose --profile test run --rm smoke` | Pass   |

The two database checks and the smoke ran before the walls were joined into fewer meshes, a change of the web scene only.

## Game

Local stack, two new confirmed accounts, headless Chromium through the Playwright MCP.

| Check                                                                                                   | Result |
| ------------------------------------------------------------------------------------------------------- | ------ |
| A new account starts with half walls; the button is not in the plaza                                    | Pass   |
| The button goes through the three views, by mouse and with the keyboard, and the notice names each one  | Pass   |
| Walking into the bathroom with full walls: the door opens and the walls fade step by step               | Pass   |
| Sleeping in the bed with full walls: the character is in sight                                          | Pass   |
| One save per change; the same account in another browser shows full walls                               | Pass   |
| Changing the view and signing out at once: the change is saved before the session ends                  | Pass   |
| Signing in with the second account in the same browser: it shows its own view, not the one of the first | Pass   |
| Longest frame while changing the view (Medium, development build)                                       | 28 ms  |

- [Skirting, half, full, and full with the character in the bedroom](screenshots/views.jpg); the red figure of the probe
  stands for the character.
- [Walking into the bathroom](screenshots/walking-into-the-bathroom.jpg)
- [Button](screenshots/desktop-hud.jpg) and [panel](screenshots/desktop-panel.jpg) at 1440 × 900
- [Mobile: flat at 390 × 844, panel in English, and flat at 320 × 568](screenshots/mobile.jpg)
- [Low, High and Ultra](screenshots/tiers.jpg)

Found and fixed on the way: the bedroom door had no lintel, by a rounding error that a test caught; and the button was
over the zoom, where it pushed other buttons under the top bar on screens 600 px high or less. Beside **Wave** it covers
nothing new at 1440 × 900, 1024 × 600, 390 × 844 and 320 × 568.

At 844 × 390 (a phone on its side) the right column was already taller than the screen, and the new button is out of
reach with the rest of its top half. The Home panel has the same options.

The console shows the "synchronously unmount a root" messages recorded since TASK-006 and no new error.

## Frame rate

Production builds, map `house`, `?adaptive=0`, `--no-blur`, 1440 × 900 at DPR 1, 4 s warm-up, 15 s samples, Intel
Raptor Lake-S iGPU, headless Chromium. Baseline, half walls and full walls interleaved, with the order rotated: three
repeats on Low and Medium, six on High and Ultra. Limits, against the baseline of the same repeat: at most 5 % less FPS
and 10 % more p95. Medians, FPS / p50 ms / p95 ms:

| Tier   | Before             | Half (default)     | Full               | Repeats outside: half | Full   |
| ------ | ------------------ | ------------------ | ------------------ | --------------------- | ------ |
| Low    | 60.0 / 16.7 / 17.5 | 60.0 / 16.7 / 17.5 | 60.0 / 16.7 / 17.5 | 0 of 3                | 0 of 3 |
| Medium | 57.5 / 17.5 / 18.7 | 57.2 / 17.6 / 18.8 | 55.7 / 18.0 / 19.1 | 0 of 3                | 1 of 3 |
| High   | 56.5 / 17.5 / 19.7 | 55.1 / 18.4 / 20.1 | 55.6 / 17.9 / 20.2 | 0 of 6                | 2 of 6 |
| Ultra  | 50.9 / 19.8 / 22.6 | 51.1 / 20.0 / 22.8 | 51.0 / 19.2 / 22.9 | 1 of 6                | 2 of 6 |

- **Half walls, what everyone gets, pass on Low, Medium and High.** Ultra does not pass strictly: one repeat lost 9 %.
- **Full walls pass only on Low.** Single repeats lost 7 % on Medium and High and up to 12 % on Ultra, though every median
  is within 4 %. The Ultra baseline alone moves between 46 and 53 FPS, so part of it is noise; these runs do not say how
  much.
- The first version was slower on Ultra (medians −6 % and −9 %; raw files in `bench/first-version/`): it added up to 27
  draw calls. Joining the walls into fewer meshes left about half of them.
- The harness runs without a signed-in player and with the login camera, farther than the one of the game.

## Not run

- Discrete GPU, browsers other than Chromium, WebGPU (`?renderer=webgpu`), and screen readers.
- Reduced motion, which makes the doors open at once, was not looked at in the browser.
- The deployment order (migration first) against a hosted database.
- An independent review.
