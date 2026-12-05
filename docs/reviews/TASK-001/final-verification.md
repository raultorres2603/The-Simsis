# TASK-001 final verification

Date: 2026-12-04 23:58 to 2026-12-05 00:04 (local, UTC+01:00).
Verifier: final-verification Implementer subagent.
Scope: verification only. No application, dependency, schema, or architecture changes were made.
The only files added by this pass are this report and the two final screenshots under
`docs/reviews/TASK-001/`.

Result: **READY_FOR_REVIEW**. Every required gate and probe below was executed and observed to
pass, the stack was cold-started from a removed database volume, and the stack is still running and
healthy.

## 1. Host quality gate

Command, exactly as required:

```sh
npx pnpm format:check && npx pnpm lint && npx pnpm typecheck && npx pnpm test && npx pnpm build
```

Observed exit code: `0`.

| Step        | Observed result                                                                                                                  |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `format`    | `All matched files use Prettier code style!`                                                                                     |
| `lint`      | `eslint .` exited 0 with no findings                                                                                             |
| `typecheck` | 6/6 packages successful (3.151 s; 2 turbo cache hits)                                                                            |
| `test`      | 3/3 test tasks successful (432 ms; 1 turbo cache hit): validation 3, game-config 7 (world 3 + gameplay 4), web 4. 14 tests total |
| `build`     | 3/3 build tasks successful (2.763 s; 1 turbo cache hit): Vite `dist`, API `wrangler deploy --dry-run`, game-server dry-run build |

The container gate in section 5 re-ran every turbo task with zero cache hits, so no task was left
unexecuted; the host cache hits are repeated successful results of the same inputs.

## 2. Round-1 fixes present in the code

| Round-1 finding                  | Evidence inspected                                                                                                                                                                                                    |
| -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| H-1 deterministic smoke exit     | `scripts/container-smoke.mjs` calls `scheduleExit()` and `process.exit()` after a bounded flush; observed exit 0 in 2 s (section 6)                                                                                   |
| H-2 time-authoritative movement  | `moveBudgetSeconds` and `clampMoveStep` in `packages/game-config/src/gameplay.ts`; `PlazaRoom` uses both plus the `consumeMoveRateLimit` token bucket; 4 tests in `gameplay.test.ts`; runtime probe in section 7      |
| M-1 unjoined broadcast isolation | `PlazaRoom.broadcast()` skips sockets without `attachment.player`; `fetch()` bounds pending sockets (`maxPendingSockets: 5`) and total sockets (`maxSocketConnections: 20`); runtime probe in section 7               |
| M-2 room-full close path         | `PlazaRoom` sends `room-full` then `ws.close(4004, 'Room full')`; runtime close code 4004 observed in section 7                                                                                                       |
| M-3 UTF-8 byte cap               | `PlazaRoom` measures `TextEncoder.encode(message).byteLength > 8 * 1024`; runtime probe rejected 3,025 code units / 9,025 UTF-8 bytes in section 7                                                                    |
| L-1 room grammar                 | `apps/game-server/src/index.ts` accepts `plaza`, `cafe`, `park` (`:NNN`) and `house` (UUID); HTTP probe returned 426 for all four and 404 for `/rooms/not-a-room`                                                     |
| M-4 WCAG accent contrast         | `apps/web/src/styles/hud.css` defines `--accent-control: #bf4a42`, `--on-accent: #fffaf3`, `--accent-control-hover: #ad3f38` (4.73:1 and 5.70:1; the old `#d95f56` was 3.53:1); served CSS and screenshots confirm it |
| L-2 immutability exception scope | Only `apps/web/src/game/systems/CameraRig.tsx` carries a file-level `eslint-disable react-hooks/immutability` with justification; `eslint.config.mjs` has no broad `game/**` override                                 |
| L-3 `RoomConnection` child       | `App.tsx` selects only `locale` and renders `<RoomConnection />`; `RoomConnection.tsx` calls `useRoomConnection()` and returns `null`; the served App module exposes the same import                                  |

## 3. Cold Podman start from a removed database volume

```sh
podman compose down -v
podman compose up --build -d
```

- `down -v`: exit 0; removed the five project containers, the `the-simsis_default` network, and the
  `the-simsis-db-data` volume.
- `up --build -d`: exit 0. Both images rebuilt (the migration image reused cached layers; the app
  image rebuilt from `node:24.23.0-bookworm-slim`), the volume and network were recreated, and the
  dependency order ran `db` healthy -> `migrate` exited 0 -> web/API/game-server started.
- Containers created at 23:59:21; the readiness poll saw `db`, `web`, `api`, and `game-server`
  healthy and `migrate` exited 0 at 23:59:34 (13 s after creation).
- No `CONTAINERS_CONF_OVERRIDE` workaround was needed. `/tmp/opencode/containers-override.conf`
  exists on this host but was not used, and nothing was added to the repository.

`podman compose ps --all`:

```text
the-simsis-api-1           ...   Up 4 minutes               127.0.0.1:8787->8787/tcp
the-simsis-db-1            ...   Up 4 minutes               127.0.0.1:5432->5432/tcp
the-simsis-game-server-1   ...   Up About a minute          127.0.0.1:8788->8788/tcp
the-simsis-migrate-1       ...   Exited (0) 3 minutes ago   5432/tcp
the-simsis-web-1           ...   Up 4 minutes               127.0.0.1:5173->5173/tcp
```

`podman inspect` confirmed `db`, `web`, `api`, and `game-server` are `running` with
`health=healthy`, and `migrate` is `exited` with exit code 0. The `podman compose ps` table on this
provider does not print the health word in its `STATUS` column, so health was verified with
`podman inspect` and the process table.

## 4. Endpoints, migration idempotency, and database/RLS

| Check                          | Observed result                                                         |
| ------------------------------ | ----------------------------------------------------------------------- |
| `http://localhost:5173/`       | HTTP 200, body contains `id="root"`, title `The Simsis — Plaza central` |
| `http://localhost:8787/health` | HTTP 200, `{"ok":true,"service":"the-simsis-api","version":"0.1.0"}`    |
| `http://localhost:8788/health` | HTTP 200, `{"ok":true,"service":"the-simsis-game-server"}`              |

`podman compose logs migrate` showed the local-only shim, the unmodified migration, seven
`CREATE POLICY` statements, `Running local schema and RLS verification...`, and
`Local database verification passed.` / `Local database bootstrap complete.`

Re-run:

```sh
podman compose run --rm migrate
```

Exit code 0. Output included `Skipping already applied migration:
20261204000100_initial_profiles_and_characters`, `Local schema verification passed.`, and
`Local database bootstrap complete.`

Direct SQL against `the_simsis` confirmed:

- `profiles` and `characters` both exist with `relrowsecurity = true`.
- Exactly 7 public policies, all with role `{authenticated}`:
  `profiles_select_own`, `profiles_insert_own`, `profiles_update_own`,
  `characters_select_own`, `characters_insert_own`, `characters_update_own`,
  `characters_delete_own`.
- `anon` policies: 0. `authenticated`-only grants: 7 (select/insert/update on `profiles`;
  select/insert/update/delete on `characters`).
- Updated-at triggers `profiles_set_updated_at` and `characters_set_updated_at` exist.
- The migration marker `20261204000100_initial_profiles_and_characters` exists in
  `public.local_schema_migrations`.
- `auth.uid()` exists in the local `auth` schema.

## 5. Container quality gate

```sh
podman compose --profile test run --rm check
```

Observed exit code: `0`.

The container ran `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && pnpm build`
with all turbo tasks as cache misses (`Cached: 0 cached` for typecheck, test, and build):

- format: `All matched files use Prettier code style!`
- lint: exit 0
- typecheck: 6/6 packages successful (4.041 s)
- test: 3/3 tasks successful (536 ms): validation 3, game-config 7, web 4
- build: 3/3 tasks successful (3.081 s): Vite production bundle, API dry-run, game-server dry-run

## 6. Deterministic container smoke

```sh
timeout 60s podman compose --profile test run --rm smoke
```

Observed exit code: `0` after 2 seconds (no timeout, no hang). Output:

```text
Checking web root: http://web:5173/
Checking API health: http://api:8787/health
Checking game-server health: http://game-server:8788/health
Joining room: ws://game-server:8788/rooms/plaza:001
Received welcome for room plaza:001 as 9ff20a52-cf06-46d9-a8fc-4968ad11adba
Container smoke passed.
```

No smoke container remained after the command. The smoke also restarted the one-shot `migrate`
dependency, which exited 0 again.

## 7. Container-network security/protocol probe

Probe: `/tmp/opencode/verify-ws.mjs` (outside the repository), Node 24 built-in `WebSocket` and
`fetch`, run with `timeout 90s node /tmp/opencode/verify-ws.mjs`. Exit code 0 after 3 seconds;
15/15 checks passed.

```text
PASS | capacity: ten joined clients (park:001) | 10 sockets opened
PASS | capacity: 11th client error | error code="room-full"
PASS | capacity: 11th client close 4004 | close code=4004 reason="Room full"
PASS | movement: 20 rapid messages stay inside time budget | events=20 distance=0.479 allowed=0.678 elapsedMs=23
PASS | movement: normal 10 Hz snapshots move at player speed | newEvents=10 distance=3.000 target=3.0 tolerance=2.5..3.6
PASS | broadcast: joined observer receives chat | author="MoverFast"
PASS | broadcast: unjoined socket receives nothing | unjoined messages=0
PASS | admission: unjoined chat returns join-required | error code="join-required"
PASS | wire cap: multibyte message over 8192 UTF-8 bytes rejected | codeUnits=3025 utf8Bytes=9025 error="invalid-message"
PASS | wire cap: socket usable after rejection | pong received
PASS | http: /rooms/park:001 non-upgrade | HTTP 426
PASS | http: /rooms/cafe:001 non-upgrade | HTTP 426
PASS | http: /rooms/plaza:001 non-upgrade | HTTP 426
PASS | http: /rooms/house:11111111-2222-3333-4444-555555555555 non-upgrade | HTTP 426
PASS | http: /rooms/not-a-room | HTTP 404
```

Capacity was exercised in `park:001` because an already-running OpenCode desktop browser holds one
`plaza:001` slot (an established host connection to `127.0.0.1:8788` from the `ai.opencode`
process). Capacity is enforced per room by the same `PlazaRoom` Durable Object, so this is the same
code path; the 11th client still received `room-full` and close code 4004. This is an environment
artifact, not a product defect.

The rapid-movement result is the key H-2 regression check: 20 immediate messages moved 0.479 units
instead of the previous per-message `+0.35` behavior (~10.4 units). Normal 10 Hz movement then moved
3.000 units over 10 snapshots, matching the 3.4 units/s speed without per-message slack.

## 8. Visual and served-asset spot check

Fresh headless screenshots were captured with the installed Google Chrome flatpak
(`158.0.8127.107`) at device scale factor 1, using the running container web server:

```text
docs/reviews/TASK-001/final-container-1440x900.png   1440x900  1,061,516 bytes
docs/reviews/TASK-001/final-container-390x844.png     390x844    299,203 bytes
```

Image statistics (ImageMagick `identify`), showing the images are not blank:

| File                           | Colors | Mean     | Standard deviation |
| ------------------------------ | ------ | -------- | ------------------ |
| `final-container-1440x900.png` | 48,038 | 0.577245 | 0.222064           |
| `final-container-390x844.png`  | 30,736 | 0.471642 | 0.260960           |

Both images show the rendered isometric plaza plus the HUD. The desktop image shows the profile
chip/XP, coins and gems, connection chip, nav, chat, three dock cards, zoom controls, and hint. The
390-wide image shows the compact profile, currency row, four-button nav rail, chat strip, and dock.
The screenshots show `2 en línea` because the external OpenCode browser and the screenshot page were
both connected; this also confirms the rebuilt web app reaches the container game server.

Served-asset checks against the rebuilt container also confirmed:

- `GET /src/styles/hud.css` contains `--accent-control: #bf4a42`, `--on-accent: #fffaf3`, and the
  deeper hover token.
- `GET /src/game/scene/Characters.tsx` imports `DEFAULT_PLAYER_NAME` and no longer contains the
  hardcoded `¡Hola!` bubble.
- `GET /src/App.tsx` imports `RoomConnection`; `GET /src/main.tsx` imports `base.css`, `hud.css`,
  and `panels.css`.

The detailed 1440x900, 1280px, 820px, 600px, and 390x844 panel/focus/overflow evidence remains in
`docs/reviews/TASK-001/visual-evidence.md` and `visual-evidence.json`; this pass adds only the two
fresh container-connected screenshots requested above.

## 9. Final stack state

The stack was left running for the independent Reviewer:

| Container                  | State               |
| -------------------------- | ------------------- |
| `the-simsis-db-1`          | running, healthy    |
| `the-simsis-migrate-1`     | exited 0 (one-shot) |
| `the-simsis-web-1`         | running, healthy    |
| `the-simsis-api-1`         | running, healthy    |
| `the-simsis-game-server-1` | running, healthy    |

Final endpoint re-check: web HTTP 200, API HTTP 200, game-server HTTP 200. No check or smoke
container remains. No commit, push, deployment, secret, or environment file was created.

Note: the game-server was restarted once at 00:01:55 after the cold start to rule out stale Durable
Object state while investigating the external plaza occupant; it returned to healthy and has
remained healthy.

## 10. Residual risks and limitations

- An external OpenCode desktop browser remains connected to `plaza:001` and occupies one of the ten
  slots. The 10-client capacity check therefore ran in `park:001` (same `PlazaRoom` code path). The
  reviewer can still join `plaza:001`; if a full ten-client plaza check is required, close that
  browser tab first.
- Headless Chrome used software WebGL. The screenshots prove the DOM/CSS/HUD and scene composition,
  not GPU performance or the 60 fps target on real hardware.
- `podman compose ps` on this provider omits the health word in `STATUS`; health was verified with
  `podman inspect` instead. The documented host-only healthcheck workaround was not needed.
- The host gate had a few turbo cache hits from the same working tree; the container gate re-ran all
  typecheck/test/build tasks with zero cache hits and passed, which removes that gap.
- The smoke script leaves a 250 ms stdout-flush window before `process.exit`; the observed run
  printed the complete success output and exited 0 well inside the 60-second timeout.
