# TASK-048 — World-Travel Resource Lifecycle and Memory Growth

## Status

Planned. Blocked on a signed-in session harness: travel between maps needs a session, and the
benchmark only runs sessionless.

## Goal

Prove that travelling plaza → mall → plaza many times does not grow GPU textures, geometries or the
JS heap, and fix any leak found.

## Scope

- DevOps: a local session harness (local Supabase stack) for the benchmark script, with heap and
  `renderer.info.memory` sampling after each trip.
- Principal Engineer: dispose paths for map-scoped textures, geometries and materials; a budget test.

## Documentation impact

- Required: yes
- Docs updated/verified: `docs/technical/rendering-performance.md`, `docs/technical/testing.md`.
- Reviewer result: pending.
