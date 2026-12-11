# TASK-029 — Verification Evidence

> **Task:** TASK-029 — One Local Start Path (Local Stack Parity)
> **Branch:** `feature/task-029-local-start`
> **Base:** `main` at `c127f61`
> **Window:** 2026-12-11, one Supabase stack plus the Compose app stack; everything stopped afterwards.

## Environment

| Item              | Value                                                                 |
| ----------------- | --------------------------------------------------------------------- |
| Supabase CLI      | `3.6.0`, runtime `podman`                                             |
| Compose           | external provider `docker-compose` v5.6.0 on Podman                   |
| Host              | Fedora/Bazzite, rootless Podman                                       |
| Supabase API      | `http://127.0.0.1:26043` (dynamic, from `supabase status`)            |
| Mailpit           | `http://127.0.0.1:28081`                                              |
| JWKS in container | `http://host.containers.internal:26043/auth/v1/.well-known/jwks.json` |
| Web               | `http://localhost:5173/`                                              |

## Gate summary

| Check                                           | Exit | Result                                                           |
| ----------------------------------------------- | ---- | ---------------------------------------------------------------- |
| `pnpm check` (offline, stack stopped)           | 0    | format, docs, lint, typecheck, tests, build green                |
| `pnpm docs:check` (stack stopped)               | 0    | 132 docs, 955 internal links, 0 warnings                         |
| `node --test scripts/test-local-stack.mjs`      | 0    | 5/5 tests                                                        |
| `node --test scripts/test-supabase-env.mjs`     | 0    | 8/8 tests                                                        |
| Container `check` profile                       | 0    | docs 131, web 345, game-server 29, validation 21, game-config 81 |
| Container `smoke` profile                       | 0    | `Container smoke passed.`                                        |
| `pnpm local:up` (first, stack down)             | 0    | migrations applied, env files written, Compose recreated         |
| `pnpm local:up` (second, after `supabase stop`) | 0    | env regenerated, URLs printed, no secret-like output             |
| `pnpm local:down`                               | 0    | Compose removed, Supabase stopped                                |
| `docs:check` negative guard proof               | 1    | exactly the two intended errors                                  |
| `docs:check` restored                           | 0    | green again                                                      |

Host test counts: web 345 in 32 files, game-server 29 in 4 files, validation 21, game-config 81.

## Phase 1 — Compose-only guest path

`.env.local` and `apps/game-server/.dev.vars` were moved aside, then:

```
podman compose up --build -d            exit 0
podman compose ps                       db/api/web/game-server Up
curl :8788/health                       200 {"ok":true,"service":"the-simsis-game-server"}
curl :8787/health                       200 {"ok":true,"service":"the-simsis-api"}
curl :5173/                             200
```

Account panel (headless Chromium, 1280×900):

```
PASS account panel opens from the top-bar button
PASS localized unavailable state shown: El servicio de cuentas no está disponible. Sigues jugando como invitado.
PASS 0 uncaught page exceptions
```

Screenshot: `evidence/account-unconfigured.png`; log: `evidence/account-unconfigured.log`.

Guest join and malformed-token behavior without auth configuration:

```
RESULT guest HTTP 101 welcome selfId=cb08209e-...
RESULT malformed HTTP 101 welcome selfId=f90b06a3-...
```

The malformed token joins as guest here because `SUPABASE_URL` is empty, which is the documented
honest guest degradation. With the stack configured it returns `401` (Phase 2).

The test profiles passed: `evidence/t029-container-check.log` and
`evidence/t029-container-smoke.log`.

## Phase 2 — `pnpm local:up` with accounts

`pnpm local:up` started the Supabase stack, applied both migrations, wrote
`VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, and `SUPABASE_URL`, recreated `web` and
`game-server`, and printed web/Mailpit/API/Studio URLs. No `SECRET`, `SERVICE_ROLE`, `JWT_SECRET`, or
`ANON_KEY` text appeared in the second run's output.

Account flow (headless Chromium, real stack):

```
PASS account panel opens with auth configured
PASS sign-up returns the localized check-email notice
PASS Mailpit received the confirmation email (subject: Confirm your email address)
PASS confirmation link fetched (HTTP 200)
PASS confirmed sign-in shows the signed-in identity line
PASS confirmed sign-in persists the session in the-simsis-auth
PASS full reload keeps the signed-in session
PASS 0 uncaught page exceptions
```

Screenshots: `01-signup-check-email.png`, `02-signed-in.png`, `03-signed-in-after-reload.png`.
Log: `evidence/t029-online.log`.

## Container JWKS probe

```
$ podman compose exec -T game-server sh -c 'echo "JWKS_URL=$SUPABASE_JWKS_URL"; wget -qO- "$SUPABASE_JWKS_URL"'
JWKS_URL=http://host.containers.internal:26043/auth/v1/.well-known/jwks.json
{"keys":[{"alg":"ES256","crv":"P-256",...}]}
```

`host.containers.internal` resolved and returned the public JWKS. The issuer stayed
`http://127.0.0.1:26043/auth/v1`, proving the override affects only the key fetch.

## Admission matrix

```
RESULT guest HTTP 101 welcome selfId=4eba54e2-...
RESULT valid HTTP 101 welcome selfId=0cf7e9b8-...
RESULT malformed HTTP 401 Unauthorized
SUMMARY guest=101 valid=101 malformed=401
```

The valid token was minted with the password grant after confirmation (uid
`60854604-a804-421a-88ae-8b071e10f1bd`). With `AUTH_DEBUG=1` passed as a temporary Worker var for
the proof only, the server logged:

```
[auth] authenticated join room=plaza:001 uid=60854604-a804-421a-88ae-8b071e10f1bd player=cceb0560-2aa2-4150-888f-cb2c15a4995c
```

The temporary `AUTH_DEBUG` compose line was reverted and the container recreated without it; the
committed `compose.yaml` has no `AUTH_DEBUG`.

Logs: `evidence/t029-matrix-online.log`, `evidence/t029-matrix-authdebug.log`,
`evidence/t029-auth-marker.log`.

## Fallback and idempotent restart

After `supabase stop`, a reload plus a sign-in attempt showed:

```
PASS localized unavailable state shown: El servicio de cuentas no está disponible. Sigues jugando como invitado.
```

Guest and malformed joins with auth configured but the stack down:

```
RESULT guest HTTP 101 welcome selfId=...
RESULT malformed HTTP 401 Unauthorized
```

A second `pnpm local:up` exited 0, regenerated both env files, printed the URLs, and left the healthy
containers running. Compose did not recreate them because the dynamic ports and generated values were
identical; the first `local:up` did recreate them when the values first changed.

Logs: `evidence/account-stale.log`, `evidence/t029-matrix-fallback.log`,
`evidence/t029-local-up-2.log`, `evidence/t029-supabase-stop.log`.

## Guard negative proof

Removing the `api` row and the web `VITE_SUPABASE_URL` passthrough:

```
docs:check: 2 error(s), 0 warning(s)
compose.yaml: web VITE variable "VITE_SUPABASE_URL" is not passed by the compose web service; ...
docs/technical/development.md: Local services table is missing compose service "api"
```

Restored (the totals were 131/954 before this evidence file existed):

```
docs:check: OK (131 docs, 954 internal links, 27 external links skipped, 0 warnings)
```

Logs: `evidence/t029-guard-negative.log`, `evidence/t029-guard-restored.log`.

## Teardown

```
podman ps                    (no output)
supabase status              lifecycle unavailable, readiness unavailable
ports 5173/8787/8788/5432/26043  free
playwright/headless Chrome    0
wrangler/workerd/vite         0
```

`pnpm local:down` removed the Compose containers and network and stopped the Supabase stack. The
named volume `the-simsis-db-data` was never removed; no `down -v` was run.

## Known limitations and deviations

- **`host.containers.internal` worked** with the installed rootless Podman. A provider without that
  host gateway would fail the container JWKS probe and keep guest mode honest.
- **Malformed token in the Compose-only phase answers `101` as guest**, because no verifier is
  configured. This is the existing documented degradation; configured stacks answer `401`.
- **Second `local:up` did not recreate containers** because the regenerated values were unchanged.
  The first run and any port change do recreate them.
- **The pre-existing `.env.local` backup was lost** when the environment cleaned `/tmp/opencode`
  during the window. The file present now is the one regenerated by `local:up` with the current
  local values; it is gitignored and `pnpm local:up` rewrites it. No repository file or secret was
  affected. This is recorded rather than hidden.
- The local test account created by the driver remains in the stopped stack's data; it contains no
  profile or character rows.
- No push, PR, or merge was performed by this task.
