# TASK-093 — Daily backup of the database

## 1. Title and task ID

- **Title:** TASK-093 — Daily backup of the database
- **Task ID:** TASK-093
- **Spec path:** `docs/specs/TASK-093-daily-backup.md`
- **Status:** implemented on branch `feature/task-093-daily-backup`.
- **Inspected state:** `main` at `fca60be`, `v0.1.0` in production, 2026-12-29.
- **Dependencies:** TASK-092.
- **Readiness:** the owner gives the password of the database to the new environment.

## 2. Context

Supabase Free makes no backups, and the pipeline only made one before a migration. The game is public now.

## 3. Goal

At most one day of data without a copy, at no cost and without giving `main` a way to deploy.

## 4. Functional requirements

- Every day, and by hand, the same encrypted copy as before a migration goes to the same private repository.
- The last 14 daily copies stay. They never push out those of the releases.
- A copy without accounts, profiles, wallets or the history of migrations is refused.
- A failure opens one issue, and no other while it is open.

## 5. Non-functional requirements

- **Zero cost.** Actions are free in public repositories, and the copies are small.
- **Security.** A separate environment, only for `main`, without tokens of Cloudflare or Supabase. The password is never in an error or a log.
- **Reliability.** It waits while a release runs, and a release waits for it.

## 6. Out of scope

- Copies within the day, a role of the database that only reads, and restoring by itself.

## 7. Affected modules and files

- **New:** `.github/workflows/daily-backup.yml`, `scripts/release/daily-backup.mjs`, `scripts/release/databaseUrl.mjs`, `scripts/release/database.test.mjs`.
- **Changed:** `database.mjs`, `phases.mjs`, `bootstrap.mjs`, `requirements.mjs`, `workflows.test.mjs`.

## 8. Data and API contracts

None change. The copies have the same files, so `restore-backup.sh` opens both kinds.

## 9. Security considerations

- The secrets of `production` still accept only tags `v*`: a schedule runs on `main`, so it has another environment instead of a wider rule.
- The password can write in the database. A role that only reads would be safer and needs a migration: a later decision.

## 10. Free-tier and deployment impact

One read of the whole database a day, which counts for the 5 GB of traffic a month of Supabase. Look again when the copy passes 100 MB.

## 11. Acceptance criteria (testable)

- [x] **AC-01.** The kinds are kept apart and the old ones expire (`database.test.mjs`).
- [x] **AC-02.** The workflow cannot see `production` or a key that deploys (`workflows.test.mjs`).
- [x] **AC-03.** A wrong password is not shown.
- [ ] **AC-04.** A real copy is made and opens with the private key. It needs the password and the workflow in `main`.

## 12. Test scenarios

`pnpm test:release`, and the [evidence](../reviews/TASK-093/evidence.md).

## 13. Open questions and assumptions

- 14 days are enough. One number in `database.mjs` changes it.

## 14. Documentation impact

- **Documentation required:** yes
- **Game Codex:** none — nothing changes for players
- **Engineering Manual:** `docs/technical/deployment.md` — update
- **ADRs:** `docs/adr/ADR-0009-release-only-deployment.md` — update its consequences
- **Templates/governance:** `AGENTS.md` — update
- **Root/project docs:** none
- **Historical records:** `docs/tasks/TASK-093.md`, `docs/reviews/TASK-093/evidence.md` — create
- **Validation:** `npx pnpm docs:check`
