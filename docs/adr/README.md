# Architecture Decision Records

> **Status:** living
> **Owner:** docs
> **Last reviewed:** 2026-12-13
> **Source of truth:** `docs/adr/README.md`, `docs/templates/adr.md`
> **Related spec:** `docs/specs/TASK-004-documentation-system.md`
> **Related code:** `docs/adr/`
> **Deciders:** Docs owner, Engineering owner
> **Supersedes:** none
> **Superseded by:** none

## Purpose

Architecture Decision Records (ADRs) preserve durable decisions that a future agent or developer
could otherwise reverse by accident. An ADR records the context, the decision, its consequences, and
the alternatives that were rejected. It does not replace the canonical handbook
[`docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md`](../LIFE_SIMULATOR_AI_ARCHITECTURE.md); an accepted ADR
must remain consistent with it, and a conflict requires explicit user approval.

The canonical template is [`docs/templates/adr.md`](../templates/adr.md). The
[`template.md`](template.md) file in this directory is only a pointer to it.

## Status legend

| Status       | Meaning                                                            |
| ------------ | ------------------------------------------------------------------ |
| `proposed`   | Drafted, not binding, and still under review.                      |
| `accepted`   | Binding; indexed and linked from the relevant docs.                |
| `rejected`   | Considered and declined; keep the reasoning.                       |
| `superseded` | Replaced by a newer ADR; keep the record and link both directions. |
| `deprecated` | No longer relevant; keep the record and explain why.               |

## Decision records

| ADR                                                       | Decision                                                                        | Status     | Date       | Owner       |
| --------------------------------------------------------- | ------------------------------------------------------------------------------- | ---------- | ---------- | ----------- |
| [ADR-0001](ADR-0001-zero-cost-stack.md)                   | Zero-cost, no-card stack and provider boundary.                                 | accepted   | 2026-12-05 | product     |
| [ADR-0002](ADR-0002-durable-objects-over-colyseus.md)     | Durable Objects for rooms instead of Colyseus/Oracle.                           | accepted   | 2026-12-05 | engineering |
| [ADR-0003](ADR-0003-local-postgres-auth-shim.md)          | Supabase-native production migration plus a local-only plain-Postgres shim.     | accepted   | 2026-12-05 | engineering |
| [ADR-0004](ADR-0004-debian-slim-workerd.md)               | Debian slim app image because Cloudflare `workerd` is glibc-only.               | accepted   | 2026-12-05 | engineering |
| [ADR-0005](ADR-0005-sharetextures-manual-intake.md)       | ShareTextures manual named-page intake with transformation-only distribution.   | accepted   | 2026-12-08 | product     |
| [ADR-0006](ADR-0006-asset-source-registry.md)             | Approved asset-source registry, zero-cost per-asset intake, and agent hook.     | accepted   | 2026-12-08 | product     |
| [ADR-0007](ADR-0007-agent-model-lineup.md)                | OpenCode Go agent model lineup and monitored MiniMax M4 trial (retired).        | superseded | 2026-12-09 | engineering |
| [ADR-0008](ADR-0008-generated-motion-and-one-skeleton.md) | Motion generated offline, and one skeleton for both bodies                      | accepted   | 2026-12-28 | product     |
| [ADR-0009](ADR-0009-release-only-deployment.md)           | Production changes only with a published stable release.                        | accepted   | 2026-12-29 | engineering |
| [ADR-0010](ADR-0010-webgpu-first.md)                      | WebGPU first, the WebGL 2 renderer as the way back (not active: see its status) | proposed   | 2027-01-01 | engineering |

## Creating an ADR

Write an ADR when a change affects the approved stack or a provider, cost or payment-card assumptions,
server authority or authentication, persistence or data ownership, deployment topology, the
multiplayer/room model, the documentation system's tooling or source-of-truth rules, or any durable
decision a future agent could otherwise reverse.

Do not write an ADR for routine bug fixes, copy tweaks, local refactors, or reversible implementation
details.

1. Copy [`docs/templates/adr.md`](../templates/adr.md) to `docs/adr/ADR-<number>-<slug>.md`.
2. Fill every metadata field, including `Date`, `Deciders`, `Supersedes`, and `Superseded by`.
3. State the context and constraints, the decision, what it rules out, positive and negative
   consequences, rejected alternatives, and links to the handbook, spec, code, and related ADRs.
4. Set the status to `proposed` until the decision is accepted.
5. Add the record to the table above and link it from the affected docs in the same change.
6. Run `npx pnpm docs:check` and `npx pnpm format:check`.

Accepted ADRs are immutable except for status, typo fixes, and cross-links. A new decision gets a
new ADR and supersedes the old one.

## Superseding an ADR

1. Create a new ADR with the replacement decision.
2. Set the new ADR's `Supersedes` field to the old ADR's file or ID.
3. Set the old ADR's `Superseded by` field to the new ADR and change its status to `superseded`.
4. Update this index and every affected document in the same change.
5. Keep both records. Do not delete or rewrite the old decision.

A `deprecated` ADR is no longer relevant but has no direct replacement; explain why in the record.
The ADR process and triggers are also summarized in
[`docs/technical/documentation.md`](../technical/documentation.md).

## Related sources

- [Documentation portal](../README.md)
- [Canonical ADR template](../templates/adr.md)
- [Documentation governance](../technical/documentation.md)
- [Canonical handbook](../LIFE_SIMULATOR_AI_ARCHITECTURE.md)
- [TASK-004 documentation-system specification](../specs/TASK-004-documentation-system.md)
