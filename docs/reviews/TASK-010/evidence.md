# TASK-010 Implementation Evidence

Implementation date: 2026-12-07. Branch: `animations-characters`. This record covers the smooth
sit-down/stand-up transitions, the seated hip height correction, interruption handling, remote
avatars, tests, and the committed browser probe.

## Bugs fixed

- **Sit-down teleport/collision:** the character no longer snaps from the approach point to the
  seat. It starts `SitDown` at the approach and eases position/rotation to the catalog seat over
  `2.9 s`. The seated pose is lowered by the difference between the standing hip height and the
  bench surface, so the pelvis lands on the bench instead of hovering above it.
- **Stand-up teleport:** a stand request keeps the character at the seat while `StandUp` plays and
  eases it to the catalog approach point over `2.4 s`. A click target or held movement key is queued
  and applied only after the transition completes.
- **Interruptions:** movement during sit-down cancels the transition at the current interpolated
  position and sends `stand`; movement during stand-up is queued. Clicking another object while
  seated stands the character and ignores that object action.

## Implementation

- `apps/web/src/game/scene/actionStateMachine.ts`
  - Adds positional transition data to the existing state shape: `startPosition`, `endPosition`,
    `startRotation`, `endRotation`, `startedAt`, `durationMs`, `progress`, and optional
    `pendingMovement`.
  - `advanceActionMachine` accepts `now` from the caller; it never reads a wall clock. Progress is
    sampled from the character animation clock, which advances with the same clamped delta as the
    mixer.
  - Emissions: `completed` carries the final position/rotation for sit and the queued movement for
    stand. A cancelled sit-down exits without a StandUp completion.
- `apps/web/src/game/transitions.ts`
  - Pure ease-in-out cubic, scalar/vector interpolation, shortest-arc rotation, progress sampling,
    and shared transition/completion/pending-movement types.
- `apps/web/src/game/interactions/localActions.ts` / `actionExecutor.ts`
  - `beginSit` starts the transition from the approach; `standUpLocal` starts it from the seat to the
    shared catalog approach and stores queued movement. `cancelSittingDown` clears the optimistic
    seat without snapping; `requestStandUp(target, running)` handles the sit-down cancellation,
    stand-up queue, and seated ground-click path. Clicking an object while seated stands the
    character without executing the object action.
  - Server error recovery cancels a rejected sit-down in place instead of snapping or playing
    StandUp.
- `apps/web/src/game/scene/CharacterActionOverlay.tsx`
  - Maps the new transition state to eased positions/rotation and calls `onActionFrame` every frame
    while active. It also computes the visual seated offset. Existing Wave/talk coordination remains
    intact.
- `apps/web/src/game/scene/CharacterModel.tsx`
  - Finds the `Hips` bone, derives the standing hip height, and applies the negative seated offset
    (`BENCH_SEAT_HEIGHT + SEATED_HIP_CLEARANCE`). This is visual-only; network and server positions
    stay on the ground plane.
- `apps/web/src/game/scene/Characters.tsx`
  - The local player applies transition frames, queues stand movement, blocks walking until the
    stand completes, and exposes dev-only `__simsisLocalPlayerDebug` for the probe.
  - Remote avatars run the same interpolation from a `player-action` broadcast and keep a
    server-parity seated collision circle at the seat centre while visually transitioning.
- `apps/web/src/net/runtime.ts` / `roomClient.ts`
  - Remote runtimes store the transition payload, interpolated visual offset, and seat position;
    move broadcasts are ignored while the server seat/transition owns the body.
- `packages/game-config/src/actions.ts`
  - `SIT_DOWN_TRANSITION_SECONDS = 2.9` (source Hip reaches seated height at ~2.9 s in the 4.43 s
    clip).
  - `STAND_UP_TRANSITION_SECONDS = 2.4` (source Hip reaches standing height at ~2.4 s in the 4.83 s
    clip).
- `packages/game-config/src/world.ts`
  - `BENCH_SEAT_HEIGHT = 0.56` and `SEATED_HIP_CLEARANCE = 0.06` for the visual seat offset.

## Tests

```sh
npx pnpm --filter @the-simsis/game-config test
npx pnpm --filter @the-simsis/validation test
npx pnpm --filter @the-simsis/web test
```

| Suite       | Files | Tests | Result |
| ----------- | ----: | ----: | ------ |
| game-config |     6 |    63 | passed |
| validation  |     1 |    21 | passed |
| web         |    14 |   138 | passed |
| **Total**   |    21 |   222 | passed |

New coverage:

- `actionStateMachine.test.ts` (16): sit progress/completion, stand progress/completion with pending
  movement, sit cancellation without StandUp, queued movement during stand-up, ease-in-out cubic
  endpoints/midpoint, monotonic position interpolation, shortest-arc rotation, missing-clip
  positional fallback, and caller-supplied clock progress.
- `actionExecutor.test.ts` (4): smooth approach → sit start, simulated overlay completion → stand,
  cancel sit-down from the current position with a target, and click-while-seated/queued movement.

## Quality gate

```sh
npx pnpm check
```

Result: exit 0.

```text
format:check   passed
docs:check     OK (73 docs, 586 internal links, 8 external links skipped, 0 warnings)
lint           passed
typecheck      6 packages passed
test           game-config 63, validation 21, web 138 (222 total)
build          web Vite + both Worker dry-runs passed
```

`npx pnpm docs:check` was also run directly: `OK (73 docs, 586 internal links, 8 external links
skipped, 0 warnings)`.

## Container verification

```sh
podman compose up --build -d
podman compose ps
podman compose --profile test run --rm smoke
```

`ps` reported `web`, `api`, `game-server`, and `db` up; the API and game-server health endpoints
returned `ok:true`, and the web root returned HTTP 200. The smoke job passed:

```text
Checking web root: http://web:5173/
Checking API health: http://api:8787/health
Checking game-server health: http://game-server:8788/health
Joining room: ws://game-server:8788/rooms/plaza:001
Probing emote broadcast, rate limit, unjoined, and invalid emote...
  broadcast OK
  rate limit OK
  unjoined rejection OK
  invalid emote rejection OK
  late join OK
Probing sit broadcast, seat occupancy, stand, and seated collision...
  movement to bench OK
  sit broadcast OK
  immediate stand after sit OK
  post-stand move OK
  re-sit after stand OK
  seat-occupied rejection OK
  seated-player collision rejection OK
  two-seat occupancy OK
  stand broadcast OK
  second stand OK
  disconnect frees the seat OK
  action rate limit OK (talk, wave, cheer, clap)
Container smoke passed.
```

## Browser verification

The committed CDP probe is
[`scripts/browser-interaction-check.mjs`](../../../scripts/browser-interaction-check.mjs), run
through `npx pnpm check:browser`:

```sh
CHROMIUM_BIN=/home/raultorraco/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome \
  npx pnpm check:browser --out docs/reviews/TASK-010
```

Output:

```text
standing wave active OK
wave stopped by talk OK; clip=Talking; bubble=Hola desde la plaza
desktop menu label: Sentarse
desktop sit frame: {"type":"action","actionId":"sit","objectId":"bench-0","seatIndex":0}
immediate stand after sit OK (6 ms after the local badge); sit-down cancelled
wave active before sit OK
second sit frame: {"type":"action","actionId":"sit","objectId":"bench-0","seatIndex":0}
SitDown clip OK; state=sitDown
wave stopped by sit OK
smooth sit OK; maxStep=0.266; seat={"x":0.6000000000000001,"z":7.7}
seated clip: Sitting
seated wave disabled OK; toast=Termina la acción actual antes de saludar.
speech bubble: Hola desde la plaza
two-tab remote seated badge count: 1
smooth stand OK; maxStep=0.333; clip=StandUp
desktop stand frame OK; post-stand walking OK
mobile menu label: Sentarse
mobile sit frame: {"type":"action","actionId":"sit","objectId":"bench-0","seatIndex":0}
mobile seated clip: Sitting; maxStep=0.048
Browser interaction check passed.
```

The probe verified:

- the character walks to the approach and eases onto the seat with no sampled step above `0.5`
  units (`0.266` this run) and a final position within `0.05` of the catalog seat centre;
- the explicit `SitDown` clip plays during the transition and `Sitting` follows;
- the seated model is lowered onto the bench (the screenshots show the corrected pose);
- a ground click while seated starts StandUp, keeps the body on the seat → approach line, does not
  apply the click target early, and begins walking only after completion;
- the existing Wave, talk, bubble, two-tab seated badge, and no-console-error checks still pass;
- the mobile sit run reaches `Sitting` with a maximum sampled step of `0.048` and the same final seat
  match.

Screenshots:

- [Sit-down mid-transition](sit-transition-desktop.png)
- [Seated desktop](seated-desktop.png)
- [Stand-up mid-transition](stand-transition-desktop.png)
- [Desktop action menu](action-menu-desktop.png)
- [Desktop speech bubble](speech-bubble-desktop.png)
- [Two-tab remote seat](two-tab-remote-seat.png)
- [Mobile action menu](action-menu-mobile.png)
- [Mobile seated avatar](seated-mobile.png)

## Known limitations

- The positional durations are derived from the source Hip translation and are fixed in the shared
  catalog. If the animation assets are replaced, the durations must be re-measured.
- The visual seated height uses the rendered bench asset height (`0.56`) plus a `0.06` hip clearance;
  the procedural fallback bench differs by about `0.02` world units.
- A remote avatar that drops below full LOD during a positional transition has no active overlay
  frames while hidden; its runtime keeps the last sampled position until it returns to full LOD. The
  committed probe samples the local and mobile local characters, not a remote mid-transition.
- If an action clip fails to load, the overlay cannot start that clip. The effect boundary keeps the
  rest of the character rendering; the motion fallback is not part of this task.
- The probe samples at about 80 ms in headless SwiftShader. The step threshold (`0.5`) is a
  regression guard, not a frame-rate or motion-quality measurement.
- Clicking another object while seated stands the character and ignores the object action; a second
  click after standing is required. This is the simpler behavior allowed by the task.

## Deviations

- The actual reducer lives in `apps/web/src/game/scene/actionStateMachine.ts`, not
  `packages/game-config`, because it already owned the TASK-009 overlay transitions and depends on
  the web character animation trigger types. The shared catalog still owns the seat/approach poses
  and the action durations.
- The positional clock is the character animation clock rather than wall-clock `performance.now()`.
  This keeps the position interpolation in step with the clipped mixer delta at low frame rates; the
  reducer still receives `now` as required.
- The duration choices are `2.9 s` sit and `2.4 s` stand. The full clips are `4.43 s` and `4.83 s`;
  the extra frames are settle/idle tail and would otherwise slide the character after reaching the
  visible pose.
- No protocol, dependency, Supabase, or server-authority changes. The server continues to hold the
  seat from the sit action until stand and ignores movement while seated.
