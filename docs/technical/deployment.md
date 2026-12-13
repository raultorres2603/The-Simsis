# Deployment

> **Status:** living
> **Owner:** engineering
> **Last reviewed:** 2026-12-11
> **Source of truth:** `apps/api/wrangler.jsonc`, `apps/game-server/wrangler.jsonc`
> **Related spec:** `docs/specs/TASK-001-completion.md`, `docs/specs/TASK-004-documentation-system.md`
> **Related code:** `apps/api/wrangler.jsonc`, `apps/game-server/wrangler.jsonc`, `.github/workflows/ci.yml`

## Purpose

Record the current deployment status, the intended zero-cost topology, the configuration and secret
boundaries, the migration runbook, and the pre-deployment checklist. The project is **not deployed**;
this document is a guardrail, not evidence of a live service.

## Current status

| Area               | Status                                                                                                                                 |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------- |
| Hosted environment | None. No production URL, account, domain, or provider project is configured.                                                           |
| Web                | Runs locally through Vite or the Compose web service.                                                                                  |
| API Worker         | Runs locally through Wrangler or Compose.                                                                                              |
| Game-server Worker | Runs locally through Wrangler or Compose, with a local Durable Object.                                                                 |
| Supabase           | No project linked. The migration has run on the local plain-Postgres shim and the real local Supabase stack; no hosted project exists. |
| CI deployment      | None. CI runs quality gates and container build validation only.                                                                       |
| Production secrets | None configured or committed.                                                                                                          |
| Local containers   | The only verified end-to-end stack.                                                                                                    |

The repository contains `deploy:api` and `deploy:game-server` scripts, and the Workers have
`wrangler.jsonc` files. Their existence is not a deployment claim. Running a deploy command is a
production action and requires explicit approval.

## Intended zero-cost topology

The handbook selects this shape. It is a plan, not a current environment:

```text
User browser
  ├─ static web build ───────────────> Cloudflare Pages (or equivalent static host)
  ├─ HTTPS API ──────────────────────> Cloudflare Worker (apps/api)
  └─ WSS room ───────────────────────> Cloudflare Worker + Durable Object (apps/game-server)

Supabase PostgreSQL + Auth <────────── future accounts/persistence phase
```

Key properties:

- The web build is static; it has no Node server.
- The API and game-server are Workers, not a persistent Node process.
- Each room is a Durable Object; room state is in memory/socket attachments, not a database row.
- Assets are served from the same origin as the web build.
- Supabase is the future system of record for profiles and characters; it is not connected today.
- No Redis, Colyseus, Oracle VM, paid runner, or card-required service is part of the plan.

Free-tier quotas are quotas, not guarantees. Before any deployment, verify the current Cloudflare
and Supabase terms, limits, and account requirements:

- [Cloudflare Workers documentation](https://developers.cloudflare.com/workers/)
- [Cloudflare Durable Objects documentation](https://developers.cloudflare.com/durable-objects/)
- [Cloudflare Pages documentation](https://developers.cloudflare.com/pages/)
- [Supabase documentation](https://supabase.com/docs)
- [Supabase pricing](https://supabase.com/pricing)

Do not copy a quota number from an old task record into a new decision. Check the provider page and
record the date of the check.

## Required configuration

| Variable / setting              | Where                           | Requirement                                                                    |
| ------------------------------- | ------------------------------- | ------------------------------------------------------------------------------ |
| `VITE_GAME_SERVER_URL`          | Web build                       | Hosted `wss://` URL for the game-server. Production has no localhost fallback. |
| `VITE_MULTIPLAYER`              | Web build                       | Leave `on` for multiplayer; `off` disables the room client.                    |
| `ALLOWED_ORIGINS`               | API and game-server Worker vars | Comma-separated hosted browser origins; remove localhost from production.      |
| `VITE_SUPABASE_URL`             | Web build                       | Supabase project URL. Locally written by `pnpm supabase:env`.                  |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Web build                       | Publishable/anon key only, with RLS. Never a service-role key.                 |
| `SUPABASE_URL`                  | Game-server Worker var          | Supabase project URL; issuer and JWKS URL are derived from it.                 |
| `SUPABASE_SERVICE_ROLE_KEY`     | Server-side secret store only   | Never in the browser, a `VITE_*` variable, a commit, a log, or a prompt.       |
| Custom domain / DNS             | Provider dashboard              | Future. No domain is configured in the repository.                             |

The browser must receive only `VITE_*` values and the publishable/anon Supabase key. The
service-role key is server-side only. Do not add a production URL or a real key to `.env.example`,
docs, tests, or prompts.

The local-to-production switch is environment values only: the two web `VITE_SUPABASE_*` values and
the game-server `SUPABASE_URL`. No code path branches on environment. The game server verifies
room-join access tokens against `${SUPABASE_URL}/auth/v1/.well-known/jwks.json` with WebCrypto and
does not receive a JWT secret, service-role key, or database credential; when `SUPABASE_URL` is
unset it logs once and keeps the deploy alive. The web client never opens an anonymous socket, so
the login gate stays the only entry even in that degraded server state.

### Origin allowlists

Both Workers default to `http://localhost:5173` and `http://127.0.0.1:5173`. A hosted deployment must
replace those with the real web origin in each `wrangler.jsonc` or environment configuration. The
game-server returns `403` for a present but disallowed origin; the API omits the allow-origin header. A
missing origin header is not blocked by the game-server, so do not treat the allowlist as
authentication.

## Database migration runbook

The production schema is Supabase-native. The local shim is never part of this runbook.

1. Confirm the target project, region, and backup state.
2. Review the migration diff and the RLS policies. Confirm the migration is ordered and has not been
   applied already.
3. Apply the versioned SQL in `supabase/migrations/` through the approved Supabase migration path.
4. Verify the tables, grants, RLS enablement, and all seven policies in the target database.
5. Verify that `anon` has no table access and that an authenticated test user can read/write only its
   own rows.
6. Record the migration version, operator, environment, timestamp, and result without recording
   secrets.
7. If a migration fails, stop, restore from the approved backup path or roll forward with a reviewed
   migration. Do not hand-edit applied migration files or the local ledger.

The local `migrate` service and `supabase/local/**` are not deployment tools. Never copy a shim file
into `supabase/migrations/`.

## Secret boundaries

- The service-role key is server-side only. It must never be sent to the browser, committed, or
  printed in a log.
- The publishable/anon key is the only Supabase key allowed in the browser, and only with RLS.
- CI uses `contents: read` and no deployment secrets today.
- Do not create a deployment workflow, provider configuration, or secret in this phase. That requires
  explicit user approval.
- Local credentials in `.env.example` and Compose are local-only and must never be reused for a
  hosted database.

## Pre-deployment checklist

- [ ] The full host or container gate is green, including `npx pnpm docs:check` and `npx pnpm check`.
- [ ] The web build uses a hosted `wss://` game-server URL and the intended `VITE_MULTIPLAYER` value.
- [ ] `ALLOWED_ORIGINS` contains the hosted origin and no localhost entry.
- [ ] The game-server Worker and Durable Object binding are configured for the target account.
- [ ] Supabase Auth, email confirmation, redirect allowlists, and SMTP are configured (future phase).
- [ ] The production migration is applied and RLS is verified with an authenticated test user.
- [ ] The service-role key is stored only in the approved server-side secret store.
- [ ] The web bundle contains no service-role key, secret, or local-only credential.
- [ ] The asset set is licensed, attributed, and served from the same origin.
- [ ] A two-tab room join, movement, and chat smoke test passes against the hosted environment.
- [ ] Capacity and message-rate assumptions are measured, not guessed.
- [ ] A rollback or redeploy path is written and tested.
- [ ] The current free-tier terms and account requirements have been checked and dated.

## Rollback

- **Web:** redeploy the previous verified build artifact or commit.
- **Workers:** deploy the previous Worker version and confirm the room binding still resolves.
- **Database:** do not attempt an ad-hoc destructive rollback. Use the approved backup/recovery plan
  or a reviewed forward migration. Preserve the data and the audit trail.
- **Secrets:** rotate a leaked key immediately and remove it from the affected environment; assume a
  committed key is compromised.
- **DNS:** keep the previous target available until the new one passes the smoke test.

No rollback has been exercised because no deployment exists. That is a reason to write and test the
procedure before the first real deployment, not evidence that it works.

## CI and deployment boundaries

The current workflow has two jobs:

1. **Quality gates:** checkout, pnpm install with the lockfile, format check, documentation check,
   lint, typecheck, test, and build.
2. **Container build validation:** build the application and migration images.

There is no deployment job, no `continue-on-error`, no paid runner, and no write permission. Do not
add a deployment workflow without explicit approval. A green CI run proves the checks passed; it does
not prove production correctness, capacity, or free-tier safety.

## Verification

Local verification before any future deployment:

```sh
npx pnpm check
node scripts/verify-assets.mjs
podman compose --profile test run --rm check
podman compose --profile test run --rm smoke
```

Inspect the Worker configuration and CI workflow:

- [`apps/api/wrangler.jsonc`](../../apps/api/wrangler.jsonc)
- [`apps/game-server/wrangler.jsonc`](../../apps/game-server/wrangler.jsonc)
- [`.github/workflows/ci.yml`](../../.github/workflows/ci.yml)

There is no hosted smoke test to run today because there is no hosted environment.

## Related sources

- [Architecture handbook](../LIFE_SIMULATOR_AI_ARCHITECTURE.md) — deployment phases, server authority,
  and zero-cost constraints.
- [Architecture](architecture.md) — trust boundaries and runtime topology.
- [Persistence](persistence.md) — schema, RLS, and migration boundary.
- [Networking](networking.md) — origins, room IDs, and protocol limits.
- [Assets and licensing](assets-licensing.md) — same-origin asset policy and attribution.
- [Testing](testing.md) — gates and smoke evidence.
- [TASK-001 task record](../tasks/TASK-001.md) — current local-stack status and accepted deviations.
