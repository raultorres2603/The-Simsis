# TASK-092 — Production delivery from GitHub Releases

## 1. Title and task ID

- **Title:** TASK-092 — Production delivery from GitHub Releases
- **Task ID:** TASK-092
- **Spec path:** `docs/specs/TASK-092-production-delivery.md`
- **Status:** implemented on branch `feature/task-092-production-delivery`. Released as `v0.1.0`.
- **Inspected state:** `main` at `638d41d`, 2026-12-29. Cloudflare account and Supabase organization inspected with read-only calls: both empty.
- **Dependencies:** TASK-028 and TASK-029 (accounts and local Supabase), TASK-081 (vulnerability scan).
- **Readiness:** the code is ready. The first release waits for the owner: section 13.

## 2. Context

CI checks every pull request, but there is no way to production: `wrangler.jsonc` only knows local origins, `/health` does not say which version
runs, the deployment page says that no workflow may exist, and nobody has decided how the database, the Workers and the web change together.
Supabase Free has no backups, and the repository is public, with its logs and artifacts.

## 3. Goal

The owner publishes a stable GitHub Release and the whole game is deployed, checked and, if it fails, restored. The result of this task is not a
deployment: the first release needs accounts and a decision of the owner.

## 4. Functional requirements

### 4.1 Pull requests and `main`

- The existing checks stay, with their names. New: secrets in any file, licences and integrity of assets, the rules of the release, approval of
  destructive migrations, the complete stack with its smoke test, and a rehearsal of production with a disposable Supabase.
- A push to `main` builds the production files with addresses that lead nowhere, and keeps the Workers and the checksums for 14 days. It deploys nothing.
- No check has a secret. All of them are required to merge.

### 4.2 Release

- Only `release: published`. Drafts, prereleases, tags that are not `vX.Y.Z`, older or reused versions, moved tags, commits out of `main` and
  releases of somebody else are refused before any credential is available.
- What is deployed is built from the released commit, listed with SHA-256, and compared again before it is used.
- Preflight with reads only: accounts, plan, addresses, keys, account settings, history of migrations and order.
- Order: backup, migrations, permissions, API, game server, their checks, web, all the checks.
- One change at a time; those that wait are neither cancelled nor replaced.

### 4.3 Failure and rollback

- The parts that changed go back to the last healthy release and are checked. The run stays failed and opens an issue.
- It does not go back, and says so, when there is no earlier release, or when a destructive migration or a change of the Durable Object classes is in between.
- The database never goes back by itself.
- A manual rollback accepts only a release that was healthy in production, with the same limits.

### 4.4 One-time setup

- A script with steps that can run again and that only say what they would do until `--apply`.

## 5. Non-functional requirements

- **Zero cost and no new dependencies.** The Supabase CLI is downloaded with its checksum; Gitleaks runs in a container, like the other scanners.
- **Security.** Actions pinned to commits, permissions per job, secrets only in the last job and only in the steps that use them, no text of a
  person inside a command, no secret in arguments, state or logs.
- **Maintainability.** The logic is in small Node modules; the YAML only calls them.
- **Determinism.** Two builds of one commit have the same manifest.

## 6. Out of scope

- Creating accounts, projects, tokens, DNS records or the first release.
- A domain of our own, R2, monitoring, scheduled backups, and keeping awake a project that Supabase pauses.

## 7. Affected modules and files

- **New:** `.github/workflows/release.yml`, `.github/workflows/rollback.yml`, `.github/actions/**`, `scripts/release/**`, `supabase/checks/`,
  `supabase/destructive-migrations.json`, `apps/web/public/_headers`, `.gitleaks.toml`, `.gitleaksignore`, `.node-version`.
- **Changed:** `ci.yml`, `/health` of both Workers, `scripts/security-scan.mjs`, `.agents/pi/commandRisk.ts`, `package.json`.
- **Removed:** the `deploy` scripts, which would have uploaded the local configuration.
- **Untouched:** migrations, protocol, rooms, local stack, `config.jsonc`, the handbook.

## 8. Data and API contracts

- `/health` adds `version` and `commit`. Without a release they are `development` and `null`. The API said `0.1.0` before and nobody read it.
- `version.json` in the web client: `version` and `commit`.
- Records in the deployments of GitHub: `scripts/release/github.mjs`. Database, protocol and messages do not change.

## 9. Security considerations

- The environment `production` accepts only tags `v*`, and a ruleset leaves those tags to the owner. Without the ruleset, whoever can write to the
  repository could reach the secrets with a tag of their own.
- The backups have personal data: encrypted for a key that GitHub does not have, in a private repository, with a key that only writes there.
- The logs are public. Errors of providers give the method, the path, the status and the message, never headers or bodies.

## 10. Free-tier and deployment impact

Limits with their date and source: [Deployment](../technical/deployment.md#free-plans). Each release makes two uploads of Workers, one of Pages, two
connections to a room nobody visits and a few requests to Supabase.

## 11. Acceptance criteria (testable)

- [x] **AC-01.** Only a published stable release can reach the secrets (`workflows.test.mjs`).
- [x] **AC-02.** Order, retries, partial failures and rollback behave as in 4.2 and 4.3 (`phases.test.mjs`, `releasePolicy.test.mjs`).
- [x] **AC-03.** The production files pass every check of production against a local stack (`rehearsal.mjs`).
- [x] **AC-04.** Two builds of one commit are identical.
- [x] **AC-05.** A backup can be decrypted and restored, with its permissions.
- [x] **AC-06.** A real release works: `v0.1.0`, on its second attempt.

## 12. Test scenarios

`pnpm test:release` has them by name. Commands and results: [evidence](../reviews/TASK-092/evidence.md).

## 13. Open questions and assumptions

### Needed from the owner

1. The name of the `workers.dev` subdomain, which is public and lasting.
2. A Supabase project in the free organization: region and password.
3. A Brevo account and a sender. A domain, if the mail has to arrive reliably. A domain usually costs money, so it is not assumed.
4. A place for the private key of the backups.
5. The permission to publish the first release.

### Assumptions

- The free plans allow this use. If one asks for a card, stop.
- The migrations that are destructive today are approved because they run before any player exists. If the hosted database had data, review them.

### Risks and mitigations

| Risk                                           | Mitigation                                                                            |
| ---------------------------------------------- | ------------------------------------------------------------------------------------- |
| Something only fails with hosted accounts      | The preflight reads first; the first release is watched; there are no players to lose |
| A migration breaks the version that is running | Add first and remove later; destructive ones need approval                            |
| Data created between two migrations is lost    | Written in the deployment page; scheduled backups are a later decision                |
| Supabase pauses the project                    | The preflight says so                                                                 |

## 14. Documentation impact

- **Documentation required:** yes
- **Game Codex:** `docs/game/roadmap.md` — update
- **Engineering Manual:** `docs/technical/deployment.md` — rewrite; `docs/technical/architecture.md`, `docs/technical/testing.md`,
  `docs/technical/persistence.md`, `docs/technical/README.md`, `docs/technical/agents-workflow.md` — update
- **ADRs:** `docs/adr/ADR-0009-release-only-deployment.md` — new
- **Templates/governance:** `AGENTS.md` — update
- **Root/project docs:** none — the README links the deployment page
- **Historical records:** `docs/tasks/TASK-092.md`, `docs/reviews/TASK-092/evidence.md` — create
- **Validation:** `npx pnpm docs:check`
