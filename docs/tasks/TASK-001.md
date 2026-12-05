# TASK-001 — Project foundation and playable plaza prototype

## Status

approved

## Goal

Initialize The Simsis monorepo and deliver a browser-playable isometric plaza prototype that matches
the approved art direction, with a working HUD shell, local avatar movement, guest room
infrastructure, shared contracts, tests, and the four-role agent workflow.

## Scope

- pnpm + Turborepo workspace with `apps/web`, `apps/api`, `apps/game-server`, and shared packages.
- React + TypeScript + Vite + Three.js + React Three Fiber client.
- Procedural isometric plaza: fountain, café, residence, house, playground, vegetation, street
  furniture, distant neighborhood, NPCs, local player avatar.
- HUD shell and interactive panels.
- Cloudflare Worker API scaffold and Durable Object room with guest WebSocket movement/chat.
- Shared types, validation, world rules, and i18n.
- Supabase initial migration with RLS.
- CI, Podman developer path, documentation, `AGENTS.md`, and OpenCode agents.

## Out of scope

- Real Supabase authentication and account screens.
- Economy, purchases, inventory mutations, homes, furniture placement, missions with real rewards.
- Production deployment, load testing, and paid services.
- Asset pipeline for authored GLB characters or environments.

## Constraints

- Zero cost, no payment card.
- The complete bundle (web, API, game-server, database) must run locally through a Podman Compose
  stack; every runtime service is containerized. No Docker Desktop or host Node/Postgres required.
- Server authority for positions and all economy data.
- No per-frame React state for world positions.
- English project artifacts; localizable Spanish-first game copy.
- Art direction reference only; no protected assets.

## Dependencies

None. Uses free-tier-compatible local tooling.

## Spec

- `docs/specs/TASK-001-completion.md` — READY, 38 acceptance criteria (AC-01–AC-38).

## Implementation

Delegated to Implementer subagents in three non-overlapping slices:

- A: web integration and 3D scene assembly — complete; pre-existing scene type defects fixed.
- B: HUD shell, panels, illustrations, and CSS — complete; web typecheck, build, and Node data
  test passed.
- C: repository completion and Podman full stack — complete.
- Integration Implementer: full gate and container stack greened; complete.
- Round-1 fix Implementers: backend/security/smoke and web/a11y/visual; complete.
- Final verifier: clean-volume cold start, full gate, container check/smoke, WS security probes, and
  visual spot check; complete.

Accepted technical deviation: the app image uses `node:24.23.0-bookworm-slim` instead of Alpine
because Cloudflare `workerd` is glibc-only and fails with musl/gcompat. The Podman stack was verified
with a host-level crun 1.30.1 workaround in an earlier run; the final clean-volume run used plain
`podman compose` with no override. The workaround is not part of the repository.

The dependency bootstrap is complete: pnpm 12.26.0 install is green with `esbuild` and `workerd`
build scripts approved, and `pnpm-lock.yaml` exists.

## Review

Round 1: `CHANGES_REQUESTED` — see `docs/reviews/TASK-001-review-round-1.md`.
No Critical findings. High: smoke script hang, movement-authority gap. Medium: unjoined broadcast
isolation, room-full observability, UTF-8 wire cap, WCAG contrast. Low: spec test expectation, ESLint
exception breadth, App subscription, stale task evidence, wire-limit wording, visual viewport
evidence.

Fixes were delegated to two Implementers: backend/security/smoke and web/a11y/visual.

Backend/security fixes: READY — movement is time-bounded with a 25/s move token bucket, broadcasts
skip unjoined sockets, pending/total socket bounds added, the normal 11th player receives close
4004, the wire cap measures UTF-8 bytes, smoke exits deterministically, and room ids require
`plaza|cafe|park:NNN` or `house:<uuid>`. Focused WS tests and shared movement tests passed.

Web/a11y fixes: READY — accent controls now use `#bf4a42` with cream text (4.73:1 measured), the
immutability lint exception is scoped to `CameraRig.tsx`, the room connection moved to a
`RoomConnection` child so `App` subscribes only to locale, and visual evidence covers 1440×900,
1280px, 820px, 600px, and 390×844 with all eight panels and focus restoration. Evidence:
`docs/reviews/TASK-001/`.

Final verifier: READY — see `docs/reviews/TASK-001/final-verification.md`.

Round 2 independent review: **APPROVED** — see `docs/reviews/TASK-001-review-round-2.md`. No
Critical, High, or Medium findings remain. Non-blocking follow-ups: pending-socket idle-timeout
hardening, optional recapture of the final container screenshots, and optional host-dev/game-server-
stop runtime replay when the stack can be stopped.

## Verification

Host gate: green — `format:check`, `lint`, `typecheck` (6/6 packages), `test` (14 tests across 4 test
files), and `build` (3/3 tasks) all passed.

Container gate: green from a clean volume. `podman compose down -v` and
`podman compose up --build -d` exited 0 with no host workaround; `db`, `web`, `api`, `game-server`
healthy and `migrate` exited 0. Container `check` exited 0 with no cache hits. Deterministic smoke
exited 0 in 2 seconds. API/game health, web root, room join, database RLS/migration, and 15/15
container-network security probes passed (close 4004, bounded rapid movement, unjoined isolation,
UTF-8 cap, room grammar).

Visual evidence: fresh Chrome headless screenshots at 1440×900 and 390×844 show the live scene/HUD;
the full viewport/panel/focus evidence is in `docs/reviews/TASK-001/`.

The stack is left running and healthy for inspection. An external browser holds one `plaza:001`
slot; the 10-client capacity test used the same room code path in `park:001`.

## Open questions / blockers

None blocking. The prototype is guest-only and not a production deployment.

- Production hosting account details are deliberately not configured yet.
- Supabase project creation is deferred to roadmap phase 4; the migration is local-only until then.
- App image base is Debian slim, not Alpine, because Cloudflare `workerd` is glibc-only. Accepted
  technical deviation.
- The host's rootless crun 1.31 can fail container healthchecks with an `oom_score_adj` permission
  error; the final clean-volume run used plain Podman Compose without the workaround. The limitation
  is documented in README.
- Future hardening: pending/unjoined sockets have a count cap but no idle timeout; add eviction if
  abuse becomes a concern.
