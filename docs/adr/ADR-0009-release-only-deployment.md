# ADR-0009 — Production changes only with a published release

> **Status:** accepted
> **Date:** 2026-12-29
> **Owner:** engineering
> **Last reviewed:** 2026-12-29
> **Source of truth:** `.github/workflows/release.yml`, `docs/technical/deployment.md`
> **Related spec:** `docs/specs/TASK-092-production-delivery.md`
> **Related code:** `scripts/release/`, `.github/workflows/`, `supabase/checks/`
> **Deciders:** User (asked for release-driven deployment, one environment and zero cost in TASK-092)
> **Supersedes:** none
> **Superseded by:** none

## Context

The project had CI and no way to production. The owner wants to publish a GitHub Release and have the whole game deployed: database, Workers
and web. Only production is hosted, the cost is zero and no service may ask for a card. Supabase Free makes no backups, and the repository is
public, so its artifacts and logs are public too.

## Decision

- Only `release: published`, stable, by the owner, deploys. The secrets live in the environment `production`, which accepts only tags `v*`.
- The job that builds has no environment. It reads public values from repository variables. The job that deploys receives the files with their
  checksums and builds nothing.
- Order: database, API, game server, web. Migrations add first and remove later, so going back never touches the database.
- The pipeline writes its own record in the deployments of GitHub, once before it changes anything and once when production is healthy. A
  rollback uses those records and versions that Cloudflare already has.
- Backups are encrypted with a certificate whose private key only the owner has, and stored in a private repository with a deploy key.
- The logic is in Node scripts with tests, not in the YAML.

## Consequences

- The first release is the first real test of the credentials, the uploads and the mail.
- A destructive migration closes the way back until the next release.
- Since TASK-093 a copy is made every day from `main`, with a separate environment that cannot deploy. At most one day of data is without a copy.
- The Supabase CLI, Gitleaks and every action are pinned by hand and must be updated by hand.

## Alternatives considered

- **Automatic deployments of Pages and Workers from Git.** They deploy on a push and do not know about the database.
- **Artifacts of the repository for the backups.** Anybody can download them from a public repository. R2 asks for a card. Supabase Storage would be
  lost with the project.
- **`supabase config push` for the accounts.** It would send the local addresses of `config.jsonc`. The management API sends only what production needs.
- **An approval before each deployment.** Publishing is the approval.
- **A staging project.** The owner does not want one, and the free plan has two projects. A disposable Supabase in CI does its work.

## Related sources

- [Deployment](../technical/deployment.md) and the [specification of TASK-092](../specs/TASK-092-production-delivery.md).
- [ADR-0001](ADR-0001-zero-cost-stack.md) — the free stack without a card.
- Checked by `pnpm test:release`, the CI job "Production bundle, database and accounts" and, once it exists, the first release.
