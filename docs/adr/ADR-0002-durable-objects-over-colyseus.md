# ADR-0002 — Durable Objects for rooms instead of Colyseus

> **Status:** accepted
> **Date:** 2026-12-05
> **Owner:** engineering
> **Last reviewed:** 2026-12-05
> **Source of truth:** `docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md`, `apps/game-server/src/rooms/PlazaRoom.ts`
> **Related spec:** `docs/specs/TASK-001-completion.md`
> **Related code:** `apps/game-server/src/rooms/PlazaRoom.ts`, `packages/game-types/src/index.ts`
> **Deciders:** Product owner, Engineering owner
> **Supersedes:** none
> **Superseded by:** none

## Context

Multiplayer is organized as independent room instances such as `plaza:001`, with per-instance
presence, movement validation, chat, and admission control. The selected runtime must fit Cloudflare's
free tier, avoid a continuously running simulation loop, and stay within the no-card, zero-cost
constraint.

The handbook evaluates Cloudflare Durable Objects with WebSockets as the room foundation. A
traditional Colyseus server on Oracle Cloud was considered but rejected because it requires a
persistent Node.js server, typically a payment card, and a different operational model.

## Decision

Use Cloudflare Durable Objects and WebSockets for multiplayer rooms. Keep the canonical message
contracts in `packages/game-types` and validation in `packages/validation`. Make the room server
authoritative for admission, movement bounds, chat rate limiting, and wire size.

This decision explicitly rules out:

- Reintroducing Colyseus or Oracle Cloud as the default architecture.
- Adding Redis preemptively for room state.
- Running a separate always-on Node game server outside the approved Workers/Durable Objects model.
- Trusting client-supplied positions, identities, or room membership.

## Consequences

### Positive

- One Durable Object owns each room's state and WebSocket connections.
- The room design stays event-driven and can use WebSocket hibernation.
- The existing protocol, tests, and local Wrangler path remain coherent.

### Negative

- Room code must respect Workers and Durable Objects lifecycle rules; a traditional long-running
  server cannot be lifted in unchanged.
- Durable Object CPU, request, duration, connection, and storage limits require ongoing attention.
- Some Colyseus features and middleware are not available.

### Neutral

- A future room-model change requires a new ADR and explicit approval; this record stays accepted
  until superseded.

## Alternatives considered

| Alternative                               | Why rejected                                                                                                          |
| ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Colyseus on Oracle Cloud Always Free      | Requires an always-on Node server and normally a payment card; conflicts with the selected stack and cost constraint. |
| Custom WebSocket server on a paid VM      | Adds a recurring bill and bypasses the Cloudflare runtime boundary.                                                   |
| Managed realtime service with a free tier | Not selected; free tiers are quotas and the existing room code is already built on Durable Objects.                   |
| No authoritative room server              | Violates server authority for movement, chat, and admission.                                                          |

## Links

- [Canonical handbook](../LIFE_SIMULATOR_AI_ARCHITECTURE.md), sections 2.1, 3.4, 4, and 11.
- [TASK-001 completion specification](../specs/TASK-001-completion.md).
- [`PlazaRoom.ts`](../../apps/game-server/src/rooms/PlazaRoom.ts).
- [`game-types` protocol](../../packages/game-types/src/index.ts) and
  [`validation` schemas](../../packages/validation/src/index.ts).
- [ADR-0001](ADR-0001-zero-cost-stack.md) for the provider boundary.
