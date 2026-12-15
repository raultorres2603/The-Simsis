# TASK-054 — Signed-In JS Heap Growth Across World Travel

## Status

Planned. Follow-up from TASK-048.

## Goal

Find why the JS heap of a signed-in development-mode build rises by about 0.3–0.9 MiB per
plaza → mall → plaza round trip (noisy, not monotonic), and fix it if it is a leak. GPU textures and
geometries are already flat (TASK-048).

## Scope

- Signed in against the local Supabase stack, 10 round trips with `window.__simsisTravel`.
- Heap snapshots (they force a full GC) at trips 2 and 8; diff retained objects by constructor.
- Check signed-in-only sources first: realtime presence channels, remote-player state, chat
  history, and query caches.
- If the growth plateaus over 20 trips, record it as bounded caching, not a leak.

## Documentation impact

- Required: yes
- Docs updated/verified: `docs/reviews/TASK-048/evidence.md` (new section), this record.
- Reviewer result: pending.
