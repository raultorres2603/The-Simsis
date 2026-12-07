# ADR-0001 — Zero-cost, no-card stack and provider boundary

> **Status:** accepted
> **Date:** 2026-12-05
> **Owner:** product
> **Last reviewed:** 2026-12-05
> **Source of truth:** `docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md`
> **Related spec:** `docs/specs/TASK-001-completion.md`
> **Related code:** `package.json`, `compose.yaml`
> **Deciders:** Product owner, Engineering owner
> **Supersedes:** none
> **Superseded by:** none

## Context

The project must run at a target cost of €0/month without requiring a payment card. That constraint
rules out paid plans, card-required trials, and services that can create unexpected charges. Free
tiers are quotas, not guarantees, and provider terms can change.

The canonical handbook records the selected provider boundary: Cloudflare Workers, Durable Objects,
Pages and optional R2 on the compute and asset side; Supabase PostgreSQL and Supabase Auth on the
persistence and identity side; and Brevo SMTP for transactional email. Oracle Cloud Always Free and
Colyseus were considered for a traditional game server but rejected under the no-card requirement.

## Decision

Use only the approved zero-cost stack: React, TypeScript, Vite, Three.js, React Three Fiber,
Cloudflare Workers, Durable Objects, and Supabase. Develop locally with Podman and the repository's
pinned images. Add no paid service, paid runner, paid dependency, card-required trial, or hidden
billing path.

This decision explicitly rules out:

- Oracle Cloud or any provider whose verification requires a payment card.
- A paid always-on Node game server, managed Redis, or a paid docs/search service.
- Free trials that convert into billed subscriptions.
- Stating a free-tier quota as a permanent guarantee.

## Consequences

### Positive

- The repository remains reproducible without a billing account or card.
- The stack stays aligned with the canonical handbook and the existing local container path.
- Cost review is a routine part of task acceptance rather than a late deployment surprise.

### Negative

- Free-tier limits, cold starts, and capacity ceilings shape the architecture.
- Some otherwise convenient managed services are unavailable.
- Provider limits must be rechecked before deployment instead of being treated as fixed facts.

### Neutral

- A future provider or cost change requires a new ADR and explicit user approval; it does not edit
  this record.

## Alternatives considered

| Alternative                                                    | Why rejected                                                                                                                |
| -------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Oracle Cloud Always Free with an Ampere A1 VM and Colyseus     | Account verification normally requires a payment card and the always-on server model conflicts with the no-card constraint. |
| Paid managed game-server or database provider                  | Adds a recurring bill and a card requirement.                                                                               |
| Self-managed PostgreSQL on a VM                                | Adds operational burden and requires a continuously available server.                                                       |
| Render or Koyeb free tiers for a persistent multiplayer server | Sleeping, resource, and availability limits make them unsuitable for the current room model.                                |
| A paid documentation or search service                         | The docs system is plain Markdown and must stay zero-cost.                                                                  |

## Links

- [Canonical handbook](../LIFE_SIMULATOR_AI_ARCHITECTURE.md), sections 2.2, 2.3, 3, 4, and 11.
- [TASK-001 completion specification](../specs/TASK-001-completion.md).
- [`package.json`](../../package.json) and [`compose.yaml`](../../compose.yaml).
- [ADR-0002](ADR-0002-durable-objects-over-colyseus.md) for the room model.
- [ADR-0004](ADR-0004-debian-slim-workerd.md) for the container base image.
