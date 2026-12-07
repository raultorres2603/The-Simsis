# TASK-009 Implementation Evidence

Implementation date: 2026-12-06; review fixes: 2026-12-07 (two rounds). Branch:
`animations-characters`. This record covers the interaction catalog, radial action menu,
sit/stand/talk overlays, prop collision, seated-player collision, speech bubbles, protocol
additions, tests, and documentation.

## Animation assets

Source files under `assets-src/mixamo/animations/` (Git- and container-ignored):

| Source                                | SHA-256                                                            |
| ------------------------------------- | ------------------------------------------------------------------ |
| `common-gestures/sitting.fbx`         | `bb03947ad6c5cc310f9a12e56ec47ac43a501e4291588f95d0cc317076e47075` |
| `male-locomotion/sitting idle.fbx`    | `c66f49d21365fbd61f80c2ce045ffbe7e114fe0a612209146d91d1a6b74a701d` |
| `common-gestures/stand up.fbx`        | `37a1a14f019814485ce0af75e2cccd60557bd1234609510c81f6df1f0599a6ed` |
| `common-gestures/talking-1.fbx`       | `87103e7cac9d41343c5e4b7b8310973c32a7a4de3811ab5b12adb28792f9ce3a` |
| `common-gestures/sitting talking.fbx` | `cacb32bf1b05622fedded5188c9f8d0554e60ec0789280eaf43b5755e6a544f2` |

Tools: Assimp 6.0.6 (`assimp-6.0.6-1.fc45.x86_64`), glTF Transform CLI 4.5.1 via `npx --yes`.

Pipeline (staged in `/tmp/opencode/task009-assets`):

```sh
assimp export "assets-src/mixamo/animations/common-gestures/sitting.fbx" sit-down.glb
assimp export "assets-src/mixamo/animations/male-locomotion/sitting idle.fbx" sitting.glb
assimp export "assets-src/mixamo/animations/common-gestures/stand up.fbx" stand-up.glb
assimp export "assets-src/mixamo/animations/common-gestures/talking-1.fbx" talking.glb
assimp export "assets-src/mixamo/animations/common-gestures/sitting talking.fbx" sitting-talking.glb

for file in sit-down sitting stand-up talking sitting-talking; do
  npx --yes @gltf-transform/cli optimize "$file.glb" "$file-opt.glb" \
    --compress false --texture-compress webp \
    --join false --join-named false --simplify false --palette false
done

# One-off GLB JSON chunk rename, not a runtime/build dependency.
node rename-clip.mjs sit-down-opt.glb sit-down.glb SitDown
node rename-clip.mjs sitting-opt.glb sitting.glb Sitting
node rename-clip.mjs stand-up-opt.glb stand-up.glb StandUp
node rename-clip.mjs talking-opt.glb talking.glb Talking
node rename-clip.mjs sitting-talking-opt.glb sitting-talking.glb SittingTalking
```

Shipped files in `apps/web/public/assets/models/animations/`:

| File                  |  Bytes | Clip             | SHA-256                                                            |
| --------------------- | -----: | ---------------- | ------------------------------------------------------------------ |
| `sit-down.glb`        | 141164 | `SitDown`        | `80735949b9bf6fdf1a713c0e87c65d4b4401778e14ff8aa2001874f37f6a0636` |
| `sitting.glb`         |  56336 | `Sitting`        | `b3e6a3cc612ccdead1ecb4bf8649199951510551f12ced173a11db8960e47897` |
| `stand-up.glb`        | 141776 | `StandUp`        | `53b9e9ceeca8e057ee292271a62065542a4c98978ea53f52a4c34c741f735da1` |
| `talking.glb`         | 157636 | `Talking`        | `d031794d5e573d90eb9b8242f336de5a6dfa88250280d9b7cf4b99b8b5a85b61` |
| `sitting-talking.glb` | 665500 | `SittingTalking` | `b8405a3240847cf49cd6c7168f117c44050296e837de7ce9d75a72b4487b7df1` |

Each file is glTF 2.0 binary, animation-only (no meshes, skins, textures, or cameras), with no
`extensionsRequired`.

### Rotation-track mapping

The runtime keeps only quaternion tracks and remaps `*_$AssimpFbx$_Rotation` helper targets to their
base bone. A raw-channel check against both character skeletons reports:

| Clip             | Remy rotation/mapped | Kate rotation/mapped |
| ---------------- | -------------------: | -------------------: |
| `SitDown`        | 52 / 52 (32 helpers) |              52 / 52 |
| `Sitting`        |              51 / 51 |              51 / 51 |
| `StandUp`        | 52 / 52 (32 helpers) |              52 / 52 |
| `Talking`        | 51 / 51 (31 helpers) |              51 / 51 |
| `SittingTalking` | 52 / 52 (32 helpers) |              52 / 52 |

Remy has 129 named nodes; Kate has 216. Both contain every base bone named by the clips.

## Verifier

```sh
node scripts/verify-assets.mjs
```

Result: 20 files, 11.57 MiB total (limit 15 MiB), all signatures, clips, notices, and ignore rules
passed. The five new rows are also in [`THIRD_PARTY_NOTICES.md`](../../../THIRD_PARTY_NOTICES.md).

## Test results

```sh
npx pnpm --filter @the-simsis/game-config test
npx pnpm --filter @the-simsis/validation test
npx pnpm --filter @the-simsis/web test
```

| Suite       | Files | Tests | Result |
| ----------- | ----: | ----: | ------ |
| game-config |     6 |    63 | passed |
| validation  |     1 |    21 | passed |
| web         |    14 |   128 | passed |
| **Total**   |    21 |   212 | passed |

New coverage:

- `interactables.test.ts` (14): bench catalog, seat world poses, every approach walkable and
  reachable from the player start on the nav grid, bench-2 approach search, synthetic overlapping
  click radii, free-seat choice, occupancy keys, and rendered-transform parity.
- `world.test.ts` (11): every prop group has a collider, each bench AABB equals the box derived from
  its shared transform, four tabletop rim points and west-half probes per café table, blockers
  reject movement, player start and all spawn points are walkable, and the seated-circle rule
  blocks reverse crossing while allowing escape.
- `index.test.ts` (21): action and player-action accept/reject cases, action enum, seat bounds, strict
  keys, `at` positivity.
- `actionStateMachine.test.ts` (8): Idle→SitDown→Sitting→StandUp→Idle, standing/seated talk,
  movement cancellation/rejection, revision guard, remount resume, and lost-seat fallback.
- `localActions.test.ts` (4): the Wave-blocked windows for seated, talk, stand, and sit.
- `actionExecutor.test.ts` (2): hit-test → menu action → pending approach → sit executor → stand,
  plus occupied-seat fallback and full-bench toast.
- `characterAnimation.test.ts` (29): locomotion, retarget/remap, cache, Wave preparation/coordination,
  and one-shot/loop roles.
- `useRoomStore.test.ts` (13): seat retention, seat index zero, stand clearing, stale timestamps,
  cleanup, and action revision.
- `speechBubbles.test.ts` (5): two visible bubbles, fading displacement, per-player isolation,
  expiry, and stale append.
- `seatedObstacles.test.ts` (3): prediction blocking, the shared radius, and escape from overlap.
- `assetManifest.test.ts` (12): 20 paths, six animation roles, shared paths.

## Quality gate

```sh
npx pnpm check
```

Result: exit 0.

```text
format:check   passed
docs:check     OK (70 docs, 576 internal links, 8 external links skipped, 0 warnings)
lint           passed
typecheck      6 packages passed
test           game-config 63, validation 21, web 128 (212 total)
build          web Vite + both Worker dry-runs passed
```

`npx pnpm docs:check` was also run directly: `OK (70 docs, 576 internal links, 8 external links
skipped, 0 warnings)`.

## Container verification

```sh
podman compose up --build -d
podman compose ps
podman compose --profile test run --rm smoke
```

`ps` reported `web`, `api`, `game-server`, and `db` up with healthy services. The smoke job passed:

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

The collision probe moves a second client to the seated player's separation circle through a point
that is walkable outside the bench AABB (`z = 7.08` at `bench-0`), so it proves the dynamic check
rather than the static bench collider. The smoke also proves:

- sit → immediate `stand` (no 500 ms wait) is broadcast and followed by a movement broadcast, so the
  server really released the seat rather than only the client clearing it;
- the seat can be re-taken after that stand;
- two different seats on the same bench, disconnect-free on a seated socket, and
- a rapid second `talk`, `wave`, `cheer`, or `clap` is rejected with `action-rate-limited`, while
  `stand` remains exempt.

## Browser verification

The committed CDP probe is [`scripts/browser-interaction-check.mjs`](../../../scripts/browser-interaction-check.mjs),
run through `npx pnpm check:browser`. It launched the Playwright Chromium headlessly, opened a
1280 × 800 desktop tab and a 390 × 844 DPR 2 mobile tab, and drove real mouse events:

```sh
CHROMIUM_BIN=/home/raultorraco/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome \
  npx pnpm check:browser --out docs/reviews/TASK-009
```

Output:

```text
standing wave active OK
wave stopped by talk OK; clip=Talking; bubble=Hola desde la plaza
desktop menu label: Sentarse
desktop sit frame: {"type":"action","actionId":"sit","objectId":"bench-0","seatIndex":0}
immediate stand after sit OK (7 ms after the local badge); clip=StandUp
wave active before sit OK
second sit frame: {"type":"action","actionId":"sit","objectId":"bench-0","seatIndex":0}
SitDown clip OK; state=sitDown
wave stopped by sit OK
seated clip: Sitting
seated wave disabled OK; toast=Termina la acción actual antes de saludar.
speech bubble: Hola desde la plaza
two-tab remote seated badge count: 1
desktop stand frame OK; clip=StandUp
mobile menu label: Sentarse
mobile sit frame: {"type":"action","actionId":"sit","objectId":"bench-0","seatIndex":0}
mobile seated clip: Sitting
Browser interaction check passed.
```

The `7 ms` figure is measured from the browser's local seated badge (`sitObservedAt`), not from a
network-broadcast timestamp; the reviewer's independent measurement was `6 ms`. The network proof is
the observed `player-action` stand broadcast. The probe fails if the stand is sent `500 ms` or more
after the badge.

It verified:

- a standing Wave was stopped when the chat talk overlay started, and the active clip became
  `Talking`;
- clicking the bench opened the radial menu with the localized `Sentarse` action on desktop and
  mobile;
- Sit sent the expected `action` frame and the seated armchair badge appeared;
- a stand click sent 7 ms after the local seated badge appeared (the reviewer measured 6 ms; the
  figure is not a network-broadcast timestamp) was accepted — the server's `stand` broadcast was
  observed — the badge cleared, and the active clip became `StandUp`; this is the N1 regression;
- a second sit started while a Wave was still active; the probe asserted the `SitDown` clip
  explicitly, the Wave stopped when the sit overlay started, and the active clip progressed to
  `Sitting`;
- the Wave button was `aria-disabled` while seated, showed the blocked toast, and sent no emote;
- a chat message produced one `.speech-bubble` with the exact text;
- the second tab saw the first player's seated badge (two-tab seat visibility);
- clicking open ground while seated sent `stand` and the `StandUp` clip played again; and
- the mobile-seat flow reached the `Sitting` clip with no console errors or exceptions.

Screenshots:

- [Desktop action menu](action-menu-desktop.png)
- [Desktop seated avatar](seated-desktop.png)
- [Desktop speech bubble](speech-bubble-desktop.png)
- [Mobile action menu](action-menu-mobile.png)
- [Mobile seated avatar](seated-mobile.png)
- [Two-tab remote seat](two-tab-remote-seat.png)

The headless tabs render at only a few frames per second with SwiftShader, and the runtime clamps
frame delta to 0.05 s, so each sit transition needs a long wait in headless Chrome. The script opens
the second tab only after the desktop flow and uses `Page.bringToFront` between tabs; otherwise the
background tab's `requestAnimationFrame` pauses and the avatar cannot walk. On a normal display the
clips run at real time.

## Review fixes (2026-12-07)

- **H1 café tables:** both boxes now cover the full tabletop and chair footprint
  (`x -8.15..-6.2` and `x -11.45..-9.5`, `z ±1.2`). `world.test.ts` probes four rim points per table,
  the west-half probes, and the east chair edges; all are `isWalkable === false`. Pathfinding fixtures
  still pass.
- **H2 world doc:** rewritten to describe every solid prop, the A\* routing, the shared bench
  transforms, and the server-authoritative seated-player circle.
- **H3 assets-licensing:** inventory is now 20 files / 11.57 MiB; the shared animation table lists
  Wave, SitDown, Sitting, StandUp, Talking, and SittingTalking with source FBX, Mixamo License, clip,
  size, and SHA-256.
- **M1 action throttle:** the room stores `lastActionAt` on the socket attachment and rejects actions
  inside 250 ms (general) or 500 ms (sit) with `action-rate-limited`; `stand` is exempt (see the
  round-2 fixes). The smoke sends a rapid `talk`/`wave`/`cheer`/`clap` sequence and observes the
  error for each, and the networking doc records the limit.
- **M2 Wave stacking:** a new wave revision is consumed but not started while the action overlay owns
  the body (`decideWaveRevision`), and the HUD Wave button is `aria-disabled` while seated or inside
  the sit/stand/talk window, showing `emote.wave.blocked`. The committed browser probe verifies the
  disabled state, the toast, and that no emote frame is sent. The round-2 fixes also stop an
  in-flight Wave when the overlay starts.
- **M3 tests and probes:**
  - Pure `actionStateMachine` reducer with 8 transition/cancellation/revision tests;
  - 4 `localActions` Wave-blocking tests and 2 `actionExecutor` integration tests over the
    hit-test → menu action → approach → sit executor → stand flow;
  - committed [`browser-interaction-check.mjs`](../../../scripts/browser-interaction-check.mjs) with
    the `check:browser` script, desktop/mobile screenshots, and a two-tab seated-badge assertion;
  - smoke probes for two seats on one bench, disconnect-free, and the action rate limit.
- **M4 escape rule:** an overlapping player may move tangentially/outward but cannot cross through;
  the segment must not approach the seated centre closer than the current point. Tests cover reverse
  crossing blocked and outward/tangential steps allowed.
- **M5 rendering doc:** the character section now describes the action overlay, Wave coordination, and
  the 20-file / 11.57 MiB inventory; the TASK-005 table is explicitly historical and the current
  verifier result is stated outside it.
- **M6 bench transforms:** `BENCH_TRANSFORMS` and `BENCH_FOOTPRINT` live in `world.ts`;
  `interactables.ts` derives the action/seat catalog from them, `COLLIDERS` derives every bench AABB
  from the same transform, and `StreetFurniture.tsx` renders them. A catalog test asserts transform
  parity and a world test asserts collider parity (round 2).
- **L1:** the displaced oldest bubble is marked `fadingOut` and removed after a 200 ms fade; the store
  keeps at most two visible plus one fading bubble, with tests.
- **L2:** networking docs state that an unknown action id fails the strict schema as `invalid-message`;
  `invalid-action` is documented as the defensive catalog-mismatch check.
- **L3:** unused action exports were removed; the overlay derives its clip set and one-shot mapping
  from `ACTIONS`/`ACTION_CLIP_ROLES`, and the talk duration comes from the action definition.
- **L4:** "no teleport" claims now say "walks to the approach point, then snaps to the seat centre."
- **L5:** the codex cover lists interactions, sit/talk, collision, and speech bubbles; desktop, mobile,
  and two-tab screenshots are linked below.
- **L6:** `findNearestInteractable` is tested with two synthetic overlapping radii.

## Round-2 review fixes (N1–N5)

- **N1 stand throttle race:** `stand` is exempt from the action interval; `sit` keeps 500 ms and
  `talk`/`wave`/`cheer`/`clap` keep 250 ms. A stand still updates `lastActionAt` (so a re-sit inside
  the sit interval is rejected), but an accepted stand immediately after a sit is broadcast and the
  next movement is accepted. The smoke now sits and immediately stands, observes both broadcasts,
  moves, and re-sits; it also sends rapid `talk`, `wave`, `cheer`, and `clap` and receives
  `action-rate-limited` for each. The browser check stands 7 ms after the local seated badge
  appears (the reviewer measured 6 ms; this is not measured from the server broadcast), sees the
  server `stand` broadcast, the `StandUp` clip, and a cleared badge, and finds no
  `action-rate-limited` frame.
- **N2 in-flight Wave:** `CharacterActionOverlay` calls `onActionStart` before starting a sit,
  stand, or talk transition. `CharacterModel.cancelWaveForAction` resets the locomotion action,
  stops the Wave action, and clears `wavePlayback`, so only the action overlay owns the mixer. The
  Wave action keeps its ref after a natural finish, so the next revision can replay it. The browser
  check asserts Wave → chat (standing `Talking`) and Wave → sit (explicit `SitDown` clip after the
  Wave was active immediately before the click).
- **N3 shared bench colliders:** `BENCH_TRANSFORMS`, `BENCH_FOOTPRINT`, `benchColliderFor`, and
  `BENCH_COLLIDERS` live in `world.ts`; `COLLIDERS` spreads the derived boxes and `interactables.ts`
  derives the catalog entries from the same transforms. `world.test.ts` asserts each bench collider
  equals its transform-derived box, and `docs/game/world.md` now states the real dependency.
- **N5 active clip checks:** `CharacterModel` registers dev-only `__simsisWaveDebug` and
  `__simsisActionDebug` hooks only for the local character (`debugLocal`), so remote characters in
  the same tab cannot overwrite them. The committed browser probe asserts `Talking`, `SitDown`,
  `Sitting`, and `StandUp` at the relevant steps.
- **N4 task record:** `docs/tasks/TASK-009.md` is Orchestrator-owned and was not edited.

## Deviations and known limitations

- The spec table describes `SitDown` as “first 30 frames”. The source `sitting.fbx` reaches the
  seated pose at about 2.9 s, so a 1 s trim would crossfade mid-descent. The full source clip is
  shipped and played once; the sit transition is therefore about 4.4 s. `StandUp` is about 4.8 s.
- Bench-2's ideal front approach falls inside the flower-bed collider margin. The shared catalog
  searches outward deterministically, then snaps the result to a walkable nav-grid cell so the A*
  follower ends exactly on it. Both the client and server use the resulting point. The base search
  distance is 1.8 units on bench-2 (about 2.2 units after the snap) and 0.8 on bench-0/1.
- The seated character snaps from the approach point to the seat center when SitDown starts. The
  walk-to-bench travel is not a teleport, but this final 0.8–1.8 unit lock is instantaneous. It is
  covered by the sit animation.
- Walking players still pass through each other; only seated players are dynamic obstacles. This is
  the spec's stated limitation.
- Seat state is not added to `welcome`. A late joiner recognises a seated position by matching it
  against the shared seat catalog, then starts the Sitting loop directly. Live actions use
  `player-action`.
- The Wave overlay remains a separate one-shot. A new revision is consumed and suppressed while the
  sit/stand/talk overlay owns the body, and an in-flight Wave is stopped when that overlay starts;
  the HUD Wave button is disabled in those states. The chat-talk overlays use the dedicated seated
  talking clip.
- A player already overlapping a seated player can move tangentially or outward but cannot cross
  through the circle; this is intentionally stricter than a simple endpoint-distance check.
- The headless browser has no GPU; its screenshot is visual evidence, not a frame-rate measurement.
- `check:browser` is a local CDP integration probe. It needs a running stack and a Chromium binary,
  is not part of `pnpm check`, and pauses `requestAnimationFrame` in background tabs, so the script
  opens the second tab only after the desktop flow and brings each tab to the front.
- The action rate limit counts accepted actions. Rejected actions (occupied seat, too far, unknown
  object) are not broadcast and do not start a cooldown; this is intentional, but error responses
  themselves are not throttled beyond the socket's general limits. `stand` is exempt, but because an
  accepted stand updates `lastActionAt`, a re-sit inside the 500 ms sit interval is rejected.
- `__simsisWaveDebug` and `__simsisActionDebug` are `import.meta.env.DEV`-only hooks for the local
  character. They are absent from production builds and are not a public game API.
