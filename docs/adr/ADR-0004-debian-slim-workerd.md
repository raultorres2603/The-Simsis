# ADR-0004 — Debian slim for the app image because `workerd` is glibc-only

> **Status:** accepted
> **Date:** 2026-12-05
> **Owner:** engineering
> **Last reviewed:** 2026-12-05
> **Source of truth:** `Containerfile`, `supabase/Containerfile`
> **Related spec:** `docs/specs/TASK-001-completion.md`
> **Related code:** `Containerfile`, `supabase/Containerfile`
> **Deciders:** Product owner, Engineering owner
> **Supersedes:** none
> **Superseded by:** none

## Context

The local stack runs the web app, API Worker, game-server Worker, and Durable Object through Wrangler.
Wrangler uses Cloudflare's `workerd` binary, which is built against glibc. An Alpine-based Node image
uses musl; the compatibility layer is not sufficient to run `workerd` reliably. The repository also
requires a non-root application user, pinned public base images, and no host toolchain in the
container path.

The original container plan used `node:24.23.0-alpine`. TASK-001 recorded the accepted deviation to
`node:24.23.0-bookworm-slim` after the Alpine image failed to run `workerd`.

## Decision

Use `node:24.23.0-bookworm-slim` as the application, check, and smoke base image. Keep the migration
image on `postgres:17.6-alpine`. Run application and migration containers as non-root users and bake
source and dependencies into the images.

The app image stays Debian slim. Do not switch it back to Alpine unless Cloudflare ships a supported
musl `workerd` and the container path is verified again.

This decision explicitly rules out:

- An Alpine app image with `workerd` under musl/gcompat.
- A host-installed Node or Wrangler dependency for the container path.
- Privileged containers, host networking, or a Docker/Podman socket mount.
- A paid registry or a deployment workflow added as part of the local container fix.

## Consequences

### Positive

- `workerd` runs on the pinned glibc-based image.
- The container path is reproducible with Podman and the Compose provider.
- The migration image stays on the smaller Alpine Postgres image because it does not run `workerd`.

### Negative

- The app image is larger than an Alpine equivalent.
- The Node and Debian versions must be maintained together.
- A future musl `workerd` release would require a new evaluation rather than a silent base-image swap.

### Neutral

- Rebuilds are required after host source edits because source is baked into the image.
- The image remains public and pinned; no credentials are stored in layers.

## Alternatives considered

| Alternative                             | Why rejected                                                                                             |
| --------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `node:24.23.0-alpine` with musl/gcompat | `workerd` is glibc-only and failed to run reliably.                                                      |
| Full Debian or Ubuntu image             | Larger than necessary and no benefit for the pinned runtime.                                             |
| Distroless image                        | Complicates shell-based healthchecks and the existing entrypoint without removing the glibc requirement. |
| Host Node plus Wrangler                 | Breaks the container-first developer path and the clean-checkout promise.                                |

## Links

- [Canonical handbook](../LIFE_SIMULATOR_AI_ARCHITECTURE.md), sections 3 and 11.
- [TASK-001 task record](../tasks/TASK-001.md) for the accepted deviation.
- [`Containerfile`](../../Containerfile) and [`supabase/Containerfile`](../../supabase/Containerfile).
- [ADR-0001](ADR-0001-zero-cost-stack.md) for the provider and cost boundary.
