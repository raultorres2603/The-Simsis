# TASK-084 evidence — furniture assembly

Baseline: `main` at `74f0b70`, where the implementation worker recorded 1,636 passing tests. Follow-up code: `9552273`.
[Specification](../../specs/TASK-084-furniture-assembly.md).

## Automated and container checks

| Check                                               | Result                                                                                                   |
| --------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `pnpm check`                                        | Pass: format, docs, lint, types, 1,705 tests across four packages, and builds.                           |
| `pnpm docs:check`                                   | Pass.                                                                                                    |
| `node scripts/verify-assets.mjs`                    | Pass; no new downloadable assets.                                                                        |
| `pnpm security:scan` on the committed code          | Pass; 0 dependency or code findings.                                                                     |
| `ALLOW_GUESTS=1 pnpm local:up`; `podman compose ps` | Application containers healthy, on loopback. Local migration job passed its furniture verification.      |
| `bash scripts/verify-local-supabase.sh`             | Pass: real local authentication, owner reads, browser writes and assembly RPCs denied.                   |
| `podman compose --profile test run --rm check`      | Pass: 1,705 tests, lint, types, docs and builds inside the image.                                        |
| `podman compose --profile test run --rm smoke`      | Pass: container-network web root, health, room join, and existing movement, chat and interaction checks. |

The `npx pnpm` wrapper attempted to fetch an unpinned package-manager release and was stopped. The installed repo-pinned `pnpm`
12.26.0 was used for the successful runs. The first verification of the follow-up test used a Promise API outside the server's
TypeScript target. Both gates caught it; the test was rewritten to use the mocked async store and both gates were rerun.

## Start and stop

The implementation worker checked message ordering after `9e183d1`: the last stationary move is sent before assembly start; in six
of six repeats it started and Stop preserved the completed step. A separate race found in code review lets a genuine movement
arrive while the database is confirming the start. The integration test reproduced the server attaching work to the moving player.
The server now rechecks the fresh socket, seat, movement and reach before starting; the focused room/clock suite passes (28 tests).
This delayed response is injected in the test, not timed artificially in the game. With `9552273` and an already delivered chair,
five consecutive pointer start/stop cycles returned the expected server broadcasts with one saved step. A separate keyboard
activation worked once; an immediate keyboard repeat timed out waiting for the active state and did not produce a start broadcast.
This was not a five-purchase replay or a clean keyboard-repeat result.

## Visual and live checks

- **390 × 844, English, Low** on `9e183d1`, Chromium via Playwright MCP, local signed-in account. Inspected the
  [ticket](screenshots/mobile-ticket.jpg) and [active assembly HUD](screenshots/mobile-assembly.jpg). The two item lines and their
  switches fit; only the coat stand was selected. €89.95 + €39.95 + €10 = €139.90, leaving €1,860.10. The workers built the stand
  and left the chair; the player reached step 2 and stopped, with one step saved. After reload and travel home, the desktop box
  list showed one step done and a **Keep assembling** action. The completion toast can briefly coexist with the delivery count as
  the crew leaves; the Stop control remains visible.
- **Desktop, Spanish**, earlier implementation-worker [live sequence](screenshots/desktop-flow.jpg), reviewed from rendered
  frames: parts on the floor, player building and completing a table, and a worker finishing a partly built chair. The screen
  remains legible; the animation is not proved by stills alone. The older screenshot series is not a full replay of `9552273`.
- **1440 × 900, English, Low** on `9552273`, with the same signed-in environment: calling a worker for a chair with one of six
  steps saved debited €13.49, kept that step, and produced the [finished chair](screenshots/desktop-worker-finished.jpg) without a
  box prompt. The render and balance were inspected after the visit.
- **Desktop detail** in the [desk chair development probe](screenshots/chair-steps.jpg): the pile falls away from the work area,
  the base and seat are fitted first, then the arms and back. The empty strips are contact-sheet padding. White specks in the
  probe hair belong to TASK-085, a separate patch. Visual samples do not certify every pose for every SKU. The sampled movement
  threshold was relaxed from 0.9/0.75 m to 0.95/0.8 m per 0.1 s for fast part rotations. It does not establish a 0.5 m bound.
  The floor assertion did not change: the current test fails on `45aa51d` with the coffee-table part 10.8 cm below the floor at
  18.9 s, and passes after the actual motion changes.

### Unresolved browser exception

Two of the implementation worker's six development Chromium runs on `9e183d1` logged a React `NotFoundError` in
`removeChildFromContainer` before reaching the ticket. Both still completed the tested assembly start/stop flow. A signed-in
follow-up on the feature observed no mismatched DOM removals; instrumented plaza/home transitions on `main` (`74f0b70`, room
networking off for comparison) did not reproduce it either. There is not enough evidence to classify the exception as either an
existing defect or a regression. The known drei synchronous root-unmount warning is separate and does not explain the exception.

## Performance

[Raw per-tier runs](bench/runs.jsonl). Intel Raptor Lake-S integrated GPU (ANGLE OpenGL), headless Chrome 159, WebGL, 1440 × 900
at DPR 1, adaptation off, no application cap. The driver was `node scripts/benchmark-fps.mjs --idle --no-blur` with the machine lock
held. Production previews of `74f0b70` and `9552273` used loopback ports 4184 and 4185, respectively. The idle flat used the same
signed-in local account in both builds, with room networking off, and the runner checked the rendered HUD to exclude the login
view. Three interleaved pairs per preset (A/B, B/A, A/B), 4 s warm-up and 12 s samples. All samples passed the limits of 5% FPS loss
and 10% p95 increase. Numbers are capped by the 60 Hz headless display, not a measurement of uncapped throughput.

The development probe used an empty flat and the first three of six placed wardrobes, with three simultaneous assembly jobs from
21.28 s to 76.8 s after start (checked with the shared delivery planner). One active run per preset, 24 s warm-up and 12 s sample.
All four meet the absolute budget of at least 45 FPS and at most 33.3 ms p95. This is not a second matched comparison or a live
network measurement.

| Preset | Idle before FPS / p95 | Idle after FPS / p95 | Outside limit | Three workers FPS / p95 |
| ------ | --------------------- | -------------------- | ------------- | ----------------------- |
| Low    | 60.0 / 17.4 ms        | 60.0 / 17.4 ms       | 0 of 3        | 60.0 / 17.5 ms          |
| Medium | 60.0 / 18.0 ms        | 60.0 / 17.6 ms       | 0 of 3        | 60.0 / 18.4 ms          |
| High   | 60.0 / 17.6 ms        | 60.1 / 17.5 ms       | 0 of 3        | 60.0 / 18.7 ms          |
| Ultra  | 60.0 / 17.6 ms        | 60.1 / 17.7 ms       | 0 of 3        | 60.1 / 18.6 ms          |

## Not covered

- Hosted Supabase, deployment, other browsers or hardware, a physical phone, or a full visual replay of all four presets and
  the insufficient-funds flow with an account on the final code. Balance/permission failures have automated coverage.
- An independent full review. The coordinating agent reviewed the authority, start order and storage race, reviewed the rendered
  evidence above, and ran the gates; they also authored the follow-up race fix.
