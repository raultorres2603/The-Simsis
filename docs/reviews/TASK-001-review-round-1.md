# TASK-001 review — round 1

Outcome: **CHANGES_REQUESTED** (no Critical findings).

Spec: `docs/specs/TASK-001-completion.md`
Reviewer: independent Reviewer subagent, 2026-12-04.
Status when reviewed: host gate and container `check` green; container `smoke` reported success but
did not terminate.

## Required fixes

### High

- **H-1 — Smoke script never exits.** `scripts/container-smoke.mjs` prints success and leaves open
  WebSocket/socket handles. `podman compose --profile test run --rm smoke` hangs; a host run exits
  124 under `timeout`. Make success and failure exit deterministically, then re-run the compose smoke
  command and update the task record.
- **H-2 — Movement is not time-authoritative.** `PlazaRoom` adds `+0.35` to every move message and
  has no inbound move-rate limit. Twenty rapid messages moved a player ~10.4 units instead of the
  ~3.4 units/second cap. Remove per-message slack, use elapsed-time stepping, and add a move-message
  rate limit. Re-test rapid traversal and normal client movement.

### Medium

- **M-1 — Unjoined sockets receive broadcasts.** `broadcast()` sends to every accepted socket,
  including sockets that never joined. A socket that skipped `join` received `player-joined` and
  `chat`. Broadcast only to sockets with a joined player, and bound pending/unjoined connections.
- **M-2 — Room-full path is invisible to the client.** The DO rejects the upgrade with HTTP 409 when
  full, so the browser sees close 1006 and reconnects instead of close 4004 / "Plaza llena". Make the
  normal 11th-client path observable as 4004 (or an equivalent client-visible path) and test it.
- **M-3 — Wire cap counts UTF-16 code units, not bytes.** `message.length > 8*1024` can admit up to
  ~24–32 KiB of multibyte content. Measure UTF-8 bytes (e.g. `TextEncoder`), or explicitly document
  a code-unit limit. Align README/AGENTS wording with the actual behavior.
- **M-4 — Coral controls fail WCAG AA contrast.** `#fffaf3` on `#d95f56` is ~3.5:1 for 12–14px text
  (primary buttons, chat send, pressed nav, notification badge, selected segmented control). Use a
  darker foreground/background combination of at least 4.5:1 and verify numerically.

### Low

- **L-1 — Spec test expectation mismatch.** `/rooms/not-a-room` returns 426 because the room regex
  accepts it; the spec scenario expects 404. Either tighten the room-ID grammar or correct the test
  scenario.
- **L-2 — ESLint immutability exception is too broad.** The repo-level override disables
  `react-hooks/immutability` for all `apps/web/src/game/**`; only `CameraRig.tsx` needs it. Narrow it
  to that file or use a justified inline disable.
- **L-3 — `App` indirectly re-renders on name/appearance changes.** `useRoomConnection()` subscribes
  to `playerName` and `appearance` inside `App`. Move the subscription into a child/connection
  component so `App` subscribes only to `locale`.
- **L-4 — Task record stale and smoke claim false.** Update status, evidence, accepted deviations,
  and the corrected smoke result after fixing H-1.
- **L-5 — 8 KiB wording inconsistent** with M-3's actual check. Fix after the server change.
- **L-6 — Visual evidence incomplete.** Required checks at 1440×900, 1280px, 820px, 600px, and
  390×844, all eight panels, Escape/backdrop close, focus restoration, and no horizontal overflow
  were not independently recorded. Capture evidence or document the limitation precisely.

## Explicitly accepted deviations

- `node:24.23.0-bookworm-slim` app image instead of Alpine: `workerd` is glibc-only. Keep.
- A narrowly scoped `react-hooks/immutability` exception for imperative R3F camera mutation, but
  narrow it to `CameraRig.tsx`.

## Re-review gate

No Critical/High findings may remain. Re-run the host gate, container `check`, deterministic
container `smoke`, cold `podman compose down -v` → `up --build -d`, RLS/migration, and the corrected
room-admission/movement checks. Then request a fresh independent review.
