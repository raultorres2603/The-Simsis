# TASK-021 AC-27: container cold start, smoke, and teardown

Scope: `feature/glb-ground-modules` at `4987e70`, run from a separate detached git worktree
(`/tmp/opencode/task021-ac27`) so Builder's checkout was not touched. No application code changed.

Environment: Podman 6.2.1 with the external `docker-compose` provider v5.6.0, Node 24 on the image,
host Chromium 1255 for the CDP render pass. Date: 2026-12-10.

## Result

| Check                                                    | Result | Evidence                                                             |
| -------------------------------------------------------- | ------ | -------------------------------------------------------------------- |
| Clean stop before start                                  | PASS   | `00-clean-stop-ps.log`                                               |
| `podman compose up --build -d`                           | PASS   | `01-compose-up-build.log`                                            |
| `podman compose ps` (db, migrate, web, api, game-server) | PASS   | `02-compose-ps.log`                                                  |
| Web root, API `/health`, game-server `/health`           | PASS   | `03-health-web-root.log`, `web-root.html.txt`                        |
| Migration ledger and RLS verification logs               | PASS   | `03-migrate-retained-volume.log`, `03-migrate-fresh-bootstrap.log`   |
| RLS state and policies in Postgres                       | PASS   | `03-rls-direct.txt`                                                  |
| Guest WebSocket join (`/rooms/plaza:001`)                | PASS   | `04-ws-join.log`                                                     |
| `podman compose --profile test run --rm check`           | PASS   | `05-check.log`                                                       |
| Baked assets and image hygiene                           | PASS   | `06-image-contents.txt`, `06-image-env.txt`, `06-image-scan.txt`     |
| Container-served ground-module render (High)             | PASS   | `normal-load.json`, `normal-high-1.png`, `normal-high-2.png`         |
| Blocked-model fallback: flat road, no blank frame        | PASS   | `blocked-fallback.json`, `blocked-high-1.png` … `blocked-high-3.png` |
| `podman compose --profile test run --rm smoke`           | PASS   | `07-smoke.log`                                                       |
| No provider request or secret in logs and image          | PASS   | `08-service-logs-all.log`, `06-image-scan.txt`                       |
| `podman compose down` (volume preserved)                 | PASS   | `09-teardown.log`, `09-after-down.txt`                               |

## Commands and output

All commands ran from the worktree with the test-only port override described under Deviations:

```sh
podman compose -f compose.yaml -f /tmp/opencode/task021-ac27.override.yaml down
podman compose -f compose.yaml -f /tmp/opencode/task021-ac27.override.yaml up --build -d
podman compose -f compose.yaml -f /tmp/opencode/task021-ac27.override.yaml ps
curl -s -o web-root.html.txt -w 'web root HTTP %{http_code} bytes=%{size_download}\n' http://localhost:15173/
curl -s http://localhost:18787/health
curl -s http://localhost:18788/health
node /tmp/opencode/ac27-scripts/join-room.mjs ws://localhost:18788/rooms/plaza:001
podman compose -f compose.yaml -f /tmp/opencode/task021-ac27.override.yaml --profile test run --rm -T check
podman compose -f compose.yaml -f /tmp/opencode/task021-ac27.override.yaml --profile test run --rm -T smoke
podman compose -f compose.yaml -f /tmp/opencode/task021-ac27.override.yaml down
```

### Health and web root

```
web root HTTP 200 bytes=827
grep -c 'id="root"' web-root.html.txt -> 1
{"ok":true,"service":"the-simsis-api","version":"0.1.0"} HTTP 200
{"ok":true,"service":"the-simsis-game-server"} HTTP 200
```

Container health states at the same moment: `web healthy`, `api healthy`, `game-server healthy`,
`db healthy`, `migrate` exited `0`.

### Migration and RLS

The named volume `the-simsis-db-data` is preserved by design, so the ledger skipped the
already-applied migration and then reran the full verification on the existing database:

```
Skipping already applied migration: 20261204000100_initial_profiles_and_characters
Running local schema and RLS verification...
psql:...: NOTICE:  Local schema verification passed.
Local database bootstrap complete.
```

To prove the migration path itself, the same migration image was also run once against a throwaway
empty Postgres 17.6 container on a temporary network (removed afterwards):

```
Applying migration in one transaction: 20261204000100_initial_profiles_and_characters
psql:...: NOTICE:  Local schema verification passed.
Local database bootstrap complete.
```

Direct query of the running stack (`03-rls-direct.txt`): `profiles` and `characters` both have
`relrowsecurity = t`; exactly seven policies exist, all granted to `authenticated` only
(3 on `profiles`, 4 on `characters`), with no anonymous/public policy.

### WebSocket room join

```
OPEN ws://localhost:18788/rooms/plaza:001
{"type":"welcome","roomId":"plaza:001","selfId":"6e78cdf2-…","players":[{"id":"6e78cdf2-…","name":"AC27Join"}]}
```

The game-server log records `GET /rooms/plaza:001 101 Switching Protocols`.

### Check gate

`pnpm check` ran inside the test image with the repository docs mounted read-only, exit `0`:

```
docs:check: OK (123 docs, 950 internal links, 27 external links skipped, 0 warnings)
@the-simsis/game-config:test: Test Files 8 passed (8)
@the-simsis/validation:test:  Test Files 1 passed (1)
@the-simsis/web:test:        Test Files 28 passed (28)
@the-simsis/web:build:       built in 646ms
Tasks: 6 successful, 6 total
```

One earlier invocation stopped in `format:check` because the two new evidence JSON files were not
yet Prettier-formatted. Formatting the evidence fixed it; the application gate did not fail.

### Container smoke

```
Checking web root: http://web:5173/
Checking API health: http://api:8787/health
Checking game-server health: http://game-server:8788/health
Joining room: ws://game-server:8788/rooms/plaza:001
Received welcome for room plaza:001 as 0425851a-…
broadcast OK | rate limit OK | unjoined rejection OK | invalid emote rejection OK | late join OK
movement to bench OK | sit broadcast OK | immediate stand after sit OK | … | seated leg-area blocking OK
two-seat occupancy OK | stand broadcast OK | second stand OK | disconnect frees the seat OK
action rate limit OK (talk, wave, cheer, clap)
Container smoke passed.
```

## Container-served render and blocked-model fallback

Both passes used headless Chromium over CDP against `http://localhost:15173/` at 1440 × 900, tier
`high`, `?renderStability=1&debugFps=1`. The tester script is outside the repository
(`/tmp/opencode/ac27-scripts/container-ground-check.mjs`); no product code was modified.

### Normal load

- Both same-origin modules were requested from the container web server and returned `200`
  `model/gltf-binary`: `street-road-section.glb` and `street-road-gully.glb` (`normal-load.json`).
- Renderer: `ANGLE (Intel, Mesa Intel(R) Graphics (RPL-S), OpenGL ES 3.2)`, tier `high`, canvas
  visible, one canvas, HUD and chat present.
- External request list: empty apart from same-origin `data:` and `blob:` URLs. No provider call.
- Screenshots: [normal-high-1.png](normal-high-1.png), [normal-high-2.png](normal-high-2.png).

### Blocked model

`street-road-section.glb` was failed at the CDP `Fetch` layer before it left the browser
(`Fetch.failRequest`, `net::ERR_FAILED`). The gully model still returned `200`.

- The retained flat road renders across all three sequential captures, with the plaza, HUD, chat,
  and other props live. No blank, black, or magenta frame.
- `pixel-stats.json`: the three blocked frames are byte-stable in aggregate
  (mean RGB `132.96 / 131.17 / 117.17`, stddev `70.76 / 64.81 / 64.52`); the normal frames sit at
  mean RGB `133.55 / 131.86 / 118.31` and `133.61 / 131.87 / 118.30`. A blank frame would read
  near-zero mean and near-zero variance.
- Screenshots: [blocked-high-1.png](blocked-high-1.png), [blocked-high-2.png](blocked-high-2.png),
  [blocked-high-3.png](blocked-high-3.png).
- Console: the expected `Could not load /assets/models/ground/street-road-section.glb: Failed to
fetch` asset error, plus the pre-existing duplicate-key and synchronous-unmount warnings already
  recorded for TASK-024. No new error class, no retry loop, no whole-scene Suspense.

## Image hygiene and secret scan

`06-image-contents.txt`: image `the-simsis-dev:local` (`b0a38ad04213`, 2.01 GB) contains both baked
ground GLBs (`120,200 B` and `132,796 B`), excludes `docs/` and `.git/`, and holds no `.env`,
`.env.*`, or `.dev.vars*` file.

`06-image-env.txt`: `Config.Env` contains only `PATH`, `NODE_VERSION`, `YARN_VERSION`,
`COREPACK_ENABLE_DOWNLOAD_PROMPT`, `COREPACK_HOME`.

`06-image-scan.txt`: no private-key block, service-role assignment, Cloudflare token, or bearer
token in `/app` outside `node_modules`. The provider host appears only in
`apps/web/src/game/loaders/assetManifest.ts`, the inert catalogue metadata (`pageUrl` / `cdnUrl`
fields, the same TASK-019 pattern); runtime never fetches it, as the empty external request list
shows.

`08-service-logs-all.log`: no `3dassets.dev` / `cdn.3dassets.dev` reference, no service-role or
provider credential, and no outbound HTTP call to any non-local host.

## Teardown

`podman compose down` exited `0`. All five containers and the `the-simsis_default` network were
removed. `the-simsis-db-data` volume remains, as required (`09-after-down.txt`).

## Deviations

- **Published ports.** Builder's host dev servers for this same branch already held `5173`
  (Vite, pid 2890116) and `8788` (wrangler/workerd, pid 2951706), so the stack published on
  `15173`, `18787`, and `18788` via a test-only Compose override (internal service names, ports,
  and healthchecks unchanged). Those host processes were not touched.
- **Render page multiplayer.** The game-server origin allowlist only accepts `:5173`, so the render
  page ran with `VITE_MULTIPLAYER=off` to avoid a rejected cross-port socket. The room protocol was
  exercised directly against the container game server (`04-ws-join.log`) and by the container
  smoke test inside the Compose network.
- **Retained database volume.** As specified, teardown used `down` without `-v`; the migration
  ledger therefore skipped the already-applied migration. A separate throwaway empty database
  proved the cold migration application path without deleting the shared local volume.
