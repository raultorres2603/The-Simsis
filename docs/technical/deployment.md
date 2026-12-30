# Deployment

> **Status:** living
> **Owner:** engineering
> **Last reviewed:** 2026-12-29
> **Source of truth:** `.github/workflows/release.yml`, `.github/workflows/rollback.yml`, `scripts/release/`
> **Related spec:** `docs/specs/TASK-092-production-delivery.md`
> **Related code:** `apps/api/wrangler.jsonc`, `apps/game-server/wrangler.jsonc`, `supabase/migrations/`, `.github/workflows/ci.yml`

## Purpose

How The Simsis reaches production, what the owner sets up once, how to release, and what to do when something fails.

## Current status

**Deployed.** Version `v0.1.0`, commit `092c62b`, since 2026-12-29
([run](https://github.com/raultorres2603/The-Simsis/actions/runs/52586893853)). The version that runs now is in `version.json` and in the deployments of
GitHub, not in this page.

| Part                  | Where                                                                                                |
| --------------------- | ---------------------------------------------------------------------------------------------------- |
| Web client            | <https://the-simsis.pages.dev>                                                                       |
| API                   | <https://the-simsis-api.raultorres2603.workers.dev/health>                                           |
| Game server           | <https://the-simsis-game-server.raultorres2603.workers.dev/health>                                   |
| Database and accounts | Supabase project `the-simsis`, in Paris (`eu-west-3`), free plan                                     |
| Mail                  | The free Brevo account of CubeClicker. Both projects share its 300 mails a day. No domain of our own |
| Backups               | Private repository `The-Simsis-backups`                                                              |

The first daily copy, of 2026-12-29, was restored in a local stack with the same counts as production. Not tried yet: a rollback, restoring a release after a
failure, and a restoration in a hosted project.

## The rule

Production changes only when the owner **publishes a stable GitHub Release** (`v1.2.3`). A pull request, a push, a merge, a tag, a draft or a
prerelease deploys nothing. There is no staging, preview or development environment: only production is hosted. Nobody runs
`wrangler deploy` or `supabase db push` by hand, and the packages have no such script. Why: [ADR-0009](../adr/ADR-0009-release-only-deployment.md).

## Topology

```text
Browser
  ├─ web client and assets ──> Cloudflare Pages    the-simsis
  ├─ HTTPS ──────────────────> Cloudflare Worker   the-simsis-api
  ├─ WSS ────────────────────> Cloudflare Worker   the-simsis-game-server ──> PlazaRoom (Durable Object, SQLite)
  └─ accounts and data ──────> Supabase Free       Auth + PostgreSQL with RLS ──> Brevo (mail)
```

R2 is not used: it asks for a card, and every file of the client fits in Pages.

## Workflows

| Workflow           | Starts with                                 | What it does                                                                              | Secrets                   |
| ------------------ | ------------------------------------------- | ----------------------------------------------------------------------------------------- | ------------------------- |
| `ci.yml`           | Pull request to `main`, push to `main`      | Every quality and security gate, and a rehearsal of production with a disposable database | None                      |
| `release.yml`      | A published release                         | Validates, builds, migrates, deploys, checks and, if it fails, restores                   | Only the last job         |
| `rollback.yml`     | The owner, on the tag of an earlier release | Puts back versions that Cloudflare already has                                            | Only the last job         |
| `daily-backup.yml` | Every day at 03:17 UTC, or by hand          | Copies the database, encrypted, and changes nothing                                       | An environment of its own |

`release.yml`, in order. Each step stops the next ones when it fails:

1. **Validate.** The version is stable and higher than any deployed one, the owner published it, the tag did not move, its commit is in `main`
   and contains the release that is in production.
2. **Verify.** If the CI of `main` passed for that commit, it counts. If not, every job of `ci.yml` runs again on it.
3. **Build.** Web client and Workers from that commit, with public values only. `manifest.json` lists the SHA-256 of each file.
4. **Verify the bundle.** Same commit, same checksums, made for production.
5. **Preflight.** Accounts, keys, plan, addresses, account settings, migration history, order and the access to the backups. It changes nothing in
   production; at the end it writes in GitHub that an attempt begins.
6. **Database.** An encrypted backup when there is something to migrate, the migrations, and the
   [permission check](../../supabase/checks/security_posture.sql).
7. **API, then game server**, and their checks.
8. **Web client**, and all the checks: files, cache, origins, accounts, persistence, RLS, movement and chat.
9. **Restore** the last healthy release if something failed after step 6. The run stays failed and an issue tells the owner.
10. **Record** what was deployed in the deployments of GitHub, the summary of the run and an artifact with the state.

Only one release or rollback runs at a time. The others wait in order; none is cancelled. A run can be repeated: migrations that are applied are
skipped and the same version deploys again.

A release is not free of interruption. Between steps 6 and 8 the parts have different versions for a while, and a new game server closes
the connections that are open; the client connects again.

## First-time setup

The owner does this once. Items 1 to 5 need decisions, an identity or a public name, so they cannot be automated.

1. **Cloudflare.** In [Workers & Pages](https://dash.cloudflare.com/?to=/:account/workers-and-pages) choose the `workers.dev` subdomain. It is
   part of the public addresses and hard to change. Stay on the free plan and add no payment method: without one nothing can be charged.
   Create an [API token](https://dash.cloudflare.com/profile/api-tokens) for this account alone with **Workers Scripts: Edit**, **Cloudflare
   Pages: Edit** and **Account Settings: Read**.
2. **Supabase.** Create a project in the free organization, close to the players, with a long random database password. Create a
   [scoped access token](https://supabase.com/dashboard/account/tokens) for that project alone (list below). Copy the publishable key and
   the secret key.
3. **Brevo.** Create a free account, verify the sender and copy the SMTP login and key. For mail that arrives, authenticate a domain with the
   DKIM and DMARC records that Brevo shows. **A domain of your own is needed for that**; with only a verified address many mails end in spam.
4. **Private key of the backups.** Choose a file outside the repository and keep a copy in a password manager. Without it no backup can be opened.
5. Merge the pull request of TASK-092.
6. In a terminal with `gh` signed in as the owner, run each step without `--apply` first, to read what it will do. Give the secrets in the
   environment, not as arguments; `read -rs NAME && export NAME` keeps them out of the history.

   ```sh
   pnpm release:bootstrap environment --apply   # environment `production`, only for tags v*
   pnpm release:bootstrap checks --apply        # required checks of main
   pnpm release:bootstrap tags --apply          # only the owner creates or moves v* tags
   # CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID
   pnpm release:bootstrap cloudflare --apply
   # SUPABASE_ACCESS_TOKEN, SUPABASE_PROJECT_REF, SUPABASE_DB_PASSWORD, SUPABASE_PUBLISHABLE_KEY,
   # SUPABASE_SERVICE_ROLE_KEY, BREVO_SMTP_LOGIN, BREVO_SMTP_KEY, BREVO_SENDER
   pnpm release:bootstrap supabase --apply
   # SUPABASE_SERVICE_ROLE_KEY
   pnpm release:bootstrap accounts --apply
   # BACKUP_KEY_FILE: where to write the private key
   pnpm release:bootstrap backups --apply
   # SUPABASE_POOLER_HOST: in the dashboard, Connect, Session pooler
   pnpm release:bootstrap daily --apply
   gh secret set SUPABASE_DB_PASSWORD --env backups
   pnpm release:bootstrap status                # must say: Everything is set
   ```

7. Publish the first release. Then **register by hand** with a real address in the production page: confirm the mail, sign in, recover the
   password. Do it again whenever the account settings or the mail templates change. The pipeline checks the settings, but it cannot read a mailbox.

Every step can run again, also one that stopped halfway. `supabase` and `cloudflare` are also how a rotated key gets into GitHub.

The Supabase token needs these permissions, with the names of the dashboard. It must reach the project **and its organization**:

| Permission            | Access         | For                                         |
| --------------------- | -------------- | ------------------------------------------- |
| Project settings      | Read and write | State of the project; changing the accounts |
| Organization settings | Read only      | Checking that the plan is free              |
| Auth config           | Read and write | Checking and changing the accounts          |
| Database              | Read and write | Migrations and permission check             |
| Migrations            | Read only      | History of migrations                       |
| Connection pooling    | Read only      | Reaching the database with IPv4             |
| API keys              | Read only      | `supabase link`                             |
| API key secrets       | Read only      | `supabase link`                             |

Only the bootstrap writes in **Project settings** and **Auth config**. A release reads them, so a token with **Read only** in both can replace the first
one afterwards. The list comes from [the documentation of Supabase](https://supabase.com/docs/guides/platform/personal-access-tokens).

## Variables and secrets

None of them is in the repository. The browser only gets the first five.

| Name                                  | Where                 | What it is                                                                     |
| ------------------------------------- | --------------------- | ------------------------------------------------------------------------------ |
| `PRODUCTION_WEB_ORIGIN`               | Repository variable   | `https://` address of the client. Also the only origin that the Workers accept |
| `PRODUCTION_API_URL`                  | Repository variable   | `https://` address of the API                                                  |
| `PRODUCTION_GAME_SERVER_URL`          | Repository variable   | `wss://` address of the game server (`VITE_GAME_SERVER_URL`)                   |
| `PRODUCTION_SUPABASE_URL`             | Repository variable   | Project URL (`VITE_SUPABASE_URL` and `SUPABASE_URL` of the game server)        |
| `PRODUCTION_SUPABASE_PUBLISHABLE_KEY` | Repository variable   | `sb_publishable_…` (`VITE_SUPABASE_PUBLISHABLE_KEY`)                           |
| `CLOUDFLARE_ACCOUNT_ID`               | `production` variable | Account that is deployed to                                                    |
| `CLOUDFLARE_PAGES_PROJECT`            | `production` variable | Pages project                                                                  |
| `SUPABASE_PROJECT_REF`                | `production` variable | Project that is migrated                                                       |
| `BACKUP_REPOSITORY`                   | `production` variable | Private repository of the backups                                              |
| `BACKUP_CERTIFICATE`                  | `production` variable | Public certificate that encrypts them                                          |
| `CLOUDFLARE_API_TOKEN`                | `production` secret   | Token of item 1                                                                |
| `SUPABASE_ACCESS_TOKEN`               | `production` secret   | Token of item 2                                                                |
| `SUPABASE_DB_PASSWORD`                | `production` secret   | Password of the database, for the CLI                                          |
| `SUPABASE_SERVICE_ROLE_KEY`           | `production` secret   | Secret key. Goes to the game server as an encrypted secret of its version      |
| `BACKUP_DEPLOY_KEY`                   | `production` secret   | SSH key that writes in the repository of the backups and nowhere else          |
| `SMOKE_EMAIL_A`, `SMOKE_EMAIL_B`      | `production` secret   | Test accounts, confirmed by the bootstrap                                      |
| `SMOKE_PASSWORD`                      | `production` secret   | Their password                                                                 |

The environment `backups` repeats `SUPABASE_PROJECT_REF`, `BACKUP_REPOSITORY`, `BACKUP_CERTIFICATE` and `SUPABASE_DB_PASSWORD`, adds
`SUPABASE_POOLER_HOST` and has a `BACKUP_DEPLOY_KEY` of its own. **When the password of the database changes, change it in both.**

The SMTP key of Brevo is only in Supabase. `VITE_MULTIPLAYER` is always `on` in production. `ALLOW_GUESTS` does not exist there. Repository
variables are used for the public values so that the job that builds has no access to the environment.

**A leaked key:** revoke it at its provider first, then run the bootstrap step again and publish a release, because the key of the game server
travels with its version. After that, a rollback to an older release brings back the revoked key: prefer a new release.

## Release

1. `main` has what you want and its CI is green.
2. Choose the version: [semantic versioning](https://semver.org/), always higher than the last one.
3. Publish it, with the page of GitHub or with your own session of `gh`:

   ```sh
   gh release create v0.1.0 --target "$(git rev-parse origin/main)" --generate-notes
   ```

4. Follow **Actions → Production release**. The summary has versions, migrations, checks and addresses.

A prerelease that is edited later into a stable release does not deploy: GitHub sends no `published` for that. Publish a new version. A release created
by a workflow with `GITHUB_TOKEN` would not start the pipeline either, so no workflow creates releases.

What runs: `https://<web>/version.json`, `/health` of both Workers, and the deployments of the environment `production` in GitHub.

### Pi release flow

1. In a trusted Pi session in the canonical checkout, run `/simsis-release` or ask in chat whether to release. The `simsis_release` tool reads the remote `main`, its push CI, the stable version, and a bounded comparison. The model recommends release or hold and explains its SemVer choice. Review the underlying changes when the comparison is incomplete.
2. If you choose to publish, ask for the exact tag and full SHA. Use a clean, up-to-date `main` and the owner's GitHub CLI session. Pi asks you to type the exact `tag SHA` in the approval dialog. Declining or not having an interactive session writes nothing. The tool rechecks the release conditions after approval, creates the new tag at the approved SHA without moving any tag, and publishes it to start `release.yml`.
3. Read the resulting report even if the workflow fails. It identifies the run, its status, job and step durations, and warning annotation counts (not all warnings in logs). The public checks give the observed version, whether both version and SHA match, and three response times and their median per endpoint. These are measurements from your network, not an FPS benchmark or a replacement for the workflow smoke. A run that has not finished or evidence that cannot be read is marked as such.

If watching is interrupted or inconclusive, ask Pi to **audit** the exact tag and SHA. This reads the existing run and public endpoints only. If tag creation or publication returns an uncertain result, inspect GitHub before doing anything else; the tag or release may already exist. The tool does not retry publication, delete a tag, run rollback, or push fixes. The workflow retains its own [automatic restore](#rollback); manual recovery is a separate owner decision.

## Database migrations

- Only `supabase/migrations/`, in order, with the CLI pinned in `.github/actions/supabase-cli`. The shim of `supabase/local/` and the seeds never go.
- **Add first, remove later.** The database changes before the applications and does not go back, so the version that is running must work with
  the new schema. Removing or renaming waits for a later release, when nothing uses it.
- A destructive migration fails CI until it has a line with its reason in
  [`destructive-migrations.json`](../../supabase/destructive-migrations.json), which the owner approves in the pull request. It also makes it
  impossible to go back automatically past that release. The check reads the text of the SQL: it helps a review and does not replace it.
- A version in the database that is not in Git, or an older one that appears late, stops the release.
- If a migration fails, its own transaction is undone and the ones before it stay. The applications have not changed yet. Fix it with a
  new migration in a new release.

## Rollback

**Automatic.** When a deployment fails, the parts that changed go back to the last healthy release: web, game server, API. Parts that an earlier run left
changed go back too. If that is not safe, nothing moves and the summary says why.

**By hand.** Actions → **Production rollback** → _Run workflow_ → in _Use workflow from_ choose the **tag** to go back to. Or:

```sh
gh workflow run rollback.yml --ref v0.1.0
```

It accepts only a release that passed its checks in production. It refuses when a later release has destructive migrations or changed the
Durable Object classes, which Cloudflare cannot undo. Then the way out is a new release with the fix. The database is never touched.

Cloudflare keeps the last 100 versions; older ones can disappear after 30 days, and then a rollback to them fails without changing the web.

## Recovery of the database

Supabase Free makes no backups. There are two kinds, both encrypted branches of the private repository, and the private key is only with
the owner:

- `daily-<date>`, every day. The last 14 stay. **What players did since the last one is lost** if the database is lost.
- `backup-<date>-<version>`, before each migration. The last ten stay, whatever the daily ones do.

A copy without accounts, profiles, wallets or the history of migrations is refused, and a failure opens one issue. The daily one uses the GitHub
environment `backups`: only `main` can use it, and it holds the password of the database and a key that writes in the repository of the backups, but
nothing that deploys. That password can also write in the database, so it deserves the same care as those of production.

To make one now: `gh workflow run daily-backup.yml`. GitHub can start a scheduled run late, and **turns the schedule off after 60 days without
activity in the repository**. Turn it on again in Actions.

To restore, in a **new** project (the script refuses one that has tables):

```sh
git clone --branch <name of the backup> git@github.com:<owner>/The-Simsis-backups.git backup
BACKUP_KEY_FILE=<private key> DATABASE_URL=<session pooler URL of the new project> \
  bash scripts/release/restore-backup.sh backup/backup.tar.gz.cms
```

To try a copy in a local stack, use another folder and turn on `storage` in its `config.jsonc`: the hosted project has that service, and without
it the restoration stops at `storage.buckets` and changes nothing.

It needs `psql` 17 and checks the permissions at the end: a new project opens every new table to everybody, and the script closes that first. Then run
the bootstrap steps `supabase` and `accounts` for the new project (delete the secret `SMOKE_PASSWORD` first) and publish a release. Never reset or
delete the damaged project until the new one works.

## Free plans

Checked on 2026-12-29. Limits change: look at the links before relying on a number. When one is reached the service stops until it resets or it is
paused; without a payment method there is no charge.

| Service         | What matters here                                                                                                                    | Source                                                                                                             |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| Pages           | 20,000 files and 25 MiB for each one. The client has about 1,630 files, 107 MB in total and 3.4 MB the largest. CI checks both       | [Limits](https://developers.cloudflare.com/pages/platform/limits/)                                                 |
| Workers         | 100,000 requests a day and 10 ms of CPU for each one                                                                                 | [Limits](https://developers.cloudflare.com/workers/platform/limits/)                                               |
| Durable Objects | 100,000 requests and 13,000 GB-s a day. Only classes with SQLite. Rooms hibernate and have no timers, so an empty room costs nothing | [Pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/)                                     |
| Supabase        | 500 MB of database, two projects, no backups. **A week without activity pauses the project** and the owner has to wake it up         | [Pricing](https://supabase.com/pricing), [pausing](https://supabase.com/docs/guides/platform/free-project-pausing) |
| Brevo           | 300 mails a day, no card. Supabase sends up to 30 an hour (`supabase/config.jsonc`)                                                  | [Pricing](https://www.brevo.com/pricing/)                                                                          |
| GitHub Actions  | Free on public repositories                                                                                                          | [Billing](https://docs.github.com/en/billing/concepts/product-billing/github-actions)                              |

GitHub reaches the database through the pooler of Supabase, which has IPv4; the add-on of a fixed IPv4 address is not needed. The preflight stops
if the Supabase organization leaves the free plan. How many players fit in a day has not been measured.

Every deployment of Pages also keeps an address of its own (`<id>.the-simsis.pages.dev`). It is a copy of a production release and not an
environment: the Workers do not accept its origin, so nobody can play there.

## Troubleshooting

The issue and the summary say in which step it stopped.

| Message                                           | What to do                                                                                                                          |
| ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `Production is not configured` / `Not configured` | `pnpm release:bootstrap status` lists what is missing                                                                               |
| `cannot be deployed`                              | It gives the reasons. Almost always, publish a new version from `main`                                                              |
| `the Supabase project is INACTIVE`                | Restore it in the dashboard and run the failed jobs again                                                                           |
| `Supabase Auth differs from the repository`       | Somebody changed the dashboard, or the templates changed in Git. Run the bootstrap step `supabase`                                  |
| Issue `Daily backup failed`                       | Read the run. If the password was changed: `gh secret set SUPABASE_DB_PASSWORD --env backups`. If the project is paused, restore it |
| `Drift`                                           | Somebody changed the hosted database by hand. Find out what, and bring it to Git as a migration                                     |
| `Security posture`                                | A table or function is open. The applications were not deployed. Close it with a new migration at once                              |
| `The deployment is not recorded`                  | Production is healthy but GitHub does not know. Run the failed jobs again                                                           |
| `Not everything went back`                        | Production has parts of two versions. Run the rollback workflow on the last healthy tag                                             |
| `Production was not restored`                     | Read the reason. Try the rollback workflow; if it refuses, publish a fix                                                            |
| `is refused` for a key                            | The key was revoked or belongs to another project                                                                                   |
| A check of `Check production` fails once          | Look at whether it was restored, then run the failed jobs again                                                                     |

## Verification

What proves the pipeline without touching a hosted service:

```sh
pnpm test:release                                                  # rules, phases, failures and workflows, with providers in memory
node scripts/release/migrations.mjs                                # destructive migrations are approved
supabase start --eager --runtime podman
node scripts/release/bundle.mjs --out /tmp/bundle --validation     # the files of a release, with addresses that lead nowhere
node scripts/release/rehearsal.mjs --bundle /tmp/bundle            # the checks of production, against this computer
```

A rehearsal is not a deployment: it does not try the credentials, `supabase link`, the uploads of Wrangler or the mail. The first release does.

## Related sources

- [Architecture handbook](../LIFE_SIMULATOR_AI_ARCHITECTURE.md) and [architecture](architecture.md) — trust boundaries and topology.
- [Persistence](persistence.md) — schema, RLS and who may move value.
- [Networking](networking.md) — origins, rooms and protocol versions.
- [Testing](testing.md) — every gate. [Development](development.md) — the local stack.
- [Evidence of TASK-092](../reviews/TASK-092/evidence.md) — what was run and what was not.
