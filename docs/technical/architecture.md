# Architecture

> **Status:** living
> **Owner:** engineering
> **Last reviewed:** 2026-12-05
> **Source of truth:** `docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md`, `compose.yaml`
> **Related spec:** `docs/specs/TASK-001-completion.md`, `docs/specs/TASK-003-character-selection.md`, `docs/specs/TASK-003-visual-upgrade.md`, `docs/specs/TASK-004-documentation-system.md`
> **Related code:** `apps/web/src/App.tsx`, `apps/web/src/game/GameCanvas.tsx`, `apps/game-server/src/rooms/PlazaRoom.ts`

## Purpose

Describe the current system context, module ownership, trust boundaries, and data flow so a
contributor can place a change in the right package without reading the full handbook. This document
does not restate every architectural decision; the handbook is canonical.

## Monorepo map

| Path                   | Responsibility                                                                                                                 |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `apps/web`             | React + Vite client: R3F scene, rigged character runtime, HUD, Zustand stores, room client, textures, loaders, graphics tiers. |
| `apps/api`             | Cloudflare Worker HTTP API: health, prototype instance list, prototype matchmaking, CORS.                                      |
| `apps/game-server`     | Cloudflare Worker plus the `PlazaRoom` Durable Object: room admission, movement, chat, presence.                               |
| `packages/game-config` | Shared constants, world rules, gameplay limits, palettes, i18n dictionary, translation helper.                                 |
| `packages/game-types`  | Shared protocol and entity interfaces. No runtime validation.                                                                  |
| `packages/validation`  | Zod schemas and safe parsers for client and server messages.                                                                   |
| `supabase/migrations`  | Production Supabase-native schema and RLS. Never references the local shim.                                                    |
| `supabase/local`       | Local-only plain-Postgres auth shim and bootstrap scripts. Never deployable.                                                   |
| `scripts`              | Zero-dependency Node automation: container smoke, documentation validation, and asset verification.                            |
| `docs`                 | Portal, Game Codex, Engineering Manual, ADRs, templates, and historical task/spec/review evidence.                             |
| `.github/workflows`    | Quality and container-build validation. No deployment workflow.                                                                |
| `compose.yaml`         | Podman Compose stack: database, one-shot migration, web, API, game-server, test jobs.                                          |

The workspace is managed by pnpm and Turborepo. `turbo.json` passes `VITE_*` through to tasks and
declares `dev`, `build`, `typecheck`, and `test` pipelines.

## System context

```text
Browser
  ├─ React HUD + Zustand UI state
  ├─ R3F scene + procedural world
  └─ WebSocket client ───────────────┐
                                     v
                              game-server Worker
                                     │
                                     v
                              PlazaRoom Durable Object
                              (per room ID, socket state)

Browser ── HTTP ──> api Worker (health, prototype instances/matchmaking)

Browser ── static assets ──> Vite dev server / built web bundle
                              apps/web/public/assets

Supabase PostgreSQL schema + RLS  <── migration only (not used at runtime yet)
```

The game-server and API are separate Workers. The API does not call the Durable Object today; it
returns a static public-instance list and a random matchmaking suggestion. The web client does not
call the API. Multiplayer is a direct WebSocket connection from the browser to the game-server Worker.

## Trust boundaries

| Boundary                 | Trust level          | What crosses it                                                           | Enforcement                                                                          |
| ------------------------ | -------------------- | ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Browser → game-server    | Untrusted            | Join identity, profile edits, claimed positions, chat text, emote, pings. | Zod validation, origin allowlist, 8 KiB UTF-8 cap, rate limits, collision, room cap. |
| Browser → API            | Untrusted            | Read-only health and prototype instance requests.                         | Method check, CORS origin allowlist, no user data, no mutation.                      |
| Worker → Durable Object  | Trusted              | Room path and upgrade request.                                            | Route grammar, origin check, socket-count guards.                                    |
| Durable Object → browser | Server-authoritative | Authoritative roster, accepted positions, chat, errors.                   | Server-generated IDs, server-stamped author, validated payloads.                     |
| App → Supabase           | Not connected        | No runtime query path exists yet.                                         | Migration applies RLS; no client or Worker uses it today.                            |
| Local shim → migration   | Local only           | A minimal `auth` schema so the production migration can run locally.      | Shim is outside migrations and never deployed.                                       |

The browser is never authoritative for positions, currency, inventory, ownership, rewards, or user
IDs. The current room has no authenticated user; the server assigns a random player ID per socket and
treats the name and appearance as untrusted input.

## Data flow

### Join

1. The web client opens `ws://<game-server>/rooms/plaza:001`.
2. The game-server Worker validates the path grammar, origin, and upgrade header, then forwards the
   request to the `PlazaRoom` Durable Object by room name.
3. The Durable Object accepts the socket with the WebSocket hibernation API and stores an attachment
   with a random player ID and per-socket rate-limit state.
4. The client sends `join` with protocol version 1, a validated name, and appearance: the Remy/Kate
   preset plus six palette indexes.
5. The room rejects a wrong protocol, a second join, or a full room; otherwise it creates the player
   state, sends `welcome` with the roster, and broadcasts `player-joined` to the others.

### Movement

1. The client predicts movement locally and sends an absolute position at about 10 Hz while moving.
2. The room consumes a move token, computes the elapsed-time budget (capped at 0.5 s), clamps the
   requested step to 3.4 units/s, then applies the shared world collision.
3. The room stores the accepted state in the socket attachment and broadcasts `player-moved` to
   every other joined socket.
4. The sender does not receive its own movement broadcast; the client interpolation path handles
   remote players.

### Chat

1. The client sends `chat` with text only.
2. The room validates the 200-character limit and the 750 ms cooldown, then stamps the author from
   the server-side player state and broadcasts the message to all joined sockets.
3. The client renders the broadcast; it does not append a second local copy for an accepted send.

### Persistence gap

No runtime path reads or writes Supabase. The client persists locale, name, appearance, and the
graphics tier in local storage for convenience. The room keeps positions and roster in Durable Object
socket attachments and loses them when the room empties. The database schema and RLS are ready for a
future accounts phase, but they are not the current source of player state.

## Visual pipeline

The client renderer is split into a scene shell, a settings layer, and a character runtime:

| Module                         | Responsibility                                                                                                                           |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `GameCanvas.tsx`               | Canvas, orthographic camera, DPR, shadows, fog, effect composer, and the dev-only FPS overlay.                                           |
| `settings/GraphicsConfig.ts`   | Frozen Low/Medium/High/Ultra table; no React or Three imports, so it is safe to consume at a boundary.                                   |
| `settings/GraphicsEffects.tsx` | Bloom, SSAO, Vignette, and ACES tone mapping driven by the tier.                                                                         |
| `scene/Lighting.tsx`           | 1K HDRI, ambient/hemisphere fill, warm sun, cool fill, and tiered shadow map.                                                            |
| `scene/Ground.tsx`             | 1K grass PBR set with a palette tint, procedural pavement maps, paths, and fallback.                                                     |
| `scene/Characters.tsx`         | Local, NPC, and remote character integration; distance LOD; nearest-first tier cap; network cadence; A* path follower for click-to-move. |
| `scene/CharacterModel.tsx`     | GLB loading, fit, mixer, tinting, LOD rendering, Wave emote one-shot, and procedural fallback.                                           |
| `scene/characterAnimation.ts`  | Pure clip selection, rotation-only retargeting, clip role lookup, and preset cache.                                                      |
| `scene/characterTint.ts`       | Deterministic mesh classification, material cloning, palette tinting, and shadow/culling setup.                                          |
| `loaders/assetManifest.ts`     | Asset paths, attribution, clip roles, and the closed `characterModel` → fixed-path map.                                                  |

The environment remains procedural: the café, residence, house, playground, fountain, vegetation,
and distant scene are built from Three.js geometry with procedural PBR-style materials. Authored
GLBs are limited to the Remy/Kate characters, their idle/walk/run clips, the bench, and the
Phase 3.1 humanoid probe. The 1K HDRI is the only environment map.

The appearance contract lives in `@the-simsis/game-types`; the Zod enum and legacy default live in
`@the-simsis/validation`; the palette, preset labels, and default live in `@the-simsis/game-config`.
The browser and the Durable Object share those schemas. The renderer maps the closed preset union to
`CHARACTER_MODEL_ASSETS`; it never interpolates the browser-supplied value into a URL or file path.
The server source does not change through the emote message; the Wave emote is cosmetic and does not
alter movement authority, LOD, tint, or graphics values. The emote is a closed enum that does not
enter the room protocol as a URL or path.

## Shared-package rules

- **Contracts belong in `@the-simsis/game-types`.** `ClientMessage`, `ServerMessage`, `PlayerState`,
  `ChatMessage`, `AvatarAppearance`, `ConnectionStatus`, and `PROTOCOL_VERSION` live there.
- **Validation belongs in `@the-simsis/validation`.** The browser and Worker use the same Zod
  schemas. Do not duplicate a message shape or a limit in a component.
- **Gameplay constants and world rules belong in `@the-simsis/game-config`.** This includes movement,
  room limits, palettes, character presets, world bounds, the i18n dictionary, and the pure
  pathfinding module (static nav-grid + A\*, no R3F imports). Graphics tier values live in the
  browser app because they are renderer-only and never cross the Worker boundary.
- **Keep shared packages platform-neutral.** Do not import React, browser globals, `window`, or
  Worker-only APIs into a shared package. Workers must not pull in browser-only code.
- **The store contract is stable.** `useGameStore` owns UI/preferences; `useRoomStore` owns room
  status/roster. Do not add a third UI store for a panel.

## Current prototype boundaries

| Boundary                  | Current reality                                                                                                                                                                 |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Authentication            | None. Guest-only room; the server generates a random socket player ID.                                                                                                          |
| Authorization / ownership | RLS exists in the migration, but no runtime user or Supabase query path exists.                                                                                                 |
| Persistence               | No positions, characters, inventory, or economy are persisted.                                                                                                                  |
| Multiplayer capacity      | 10 players per room by configuration; not load-tested or guaranteed.                                                                                                            |
| Instance travel           | No client travel; the client hardcodes `plaza:001`.                                                                                                                             |
| API matchmaking           | Static prototype data; capacity is not checked.                                                                                                                                 |
| Visual pipeline           | Rigged Remy/Kate GLBs, tiered PBR/HDRI scene, and graphics settings are implemented and approved by independent review (2026-12-05). The environment remains partly procedural. |
| Deployment                | Local containers only; no production environment or secret is configured.                                                                                                       |
| Observability             | Console errors and local health endpoints; no production logs, metrics, or alerts.                                                                                              |

## Verification

Inspect the module boundaries and confirm the shared packages stay platform-neutral:

```sh
npx pnpm typecheck
npx pnpm lint
npx pnpm build
```

Then inspect:

- [`packages/game-types/src/index.ts`](../../packages/game-types/src/index.ts)
- [`packages/validation/src/index.ts`](../../packages/validation/src/index.ts)
- [`packages/game-config/src/index.ts`](../../packages/game-config/src/index.ts)
- [`apps/game-server/src/rooms/PlazaRoom.ts`](../../apps/game-server/src/rooms/PlazaRoom.ts)
- [`apps/web/src/App.tsx`](../../apps/web/src/App.tsx)

The typecheck and build prove the imports resolve in each runtime. A Worker failing to bundle is the
practical signal that a browser-only import leaked into shared code.

## Related sources

- [Architecture handbook](../LIFE_SIMULATOR_AI_ARCHITECTURE.md) — canonical stack, instances, server
  authority, persistence, and roadmap.
- [AGENTS.md](../../AGENTS.md) — repository rules and module ownership.
- [`pnpm-workspace.yaml`](../../pnpm-workspace.yaml), [`turbo.json`](../../turbo.json), and
  [`package.json`](../../package.json) — workspace and scripts.
- [`compose.yaml`](../../compose.yaml) — local service topology and dependency ordering.
- [`game-types`](../../packages/game-types/src/index.ts),
  [`validation`](../../packages/validation/src/index.ts), and
  [`game-config`](../../packages/game-config/src/index.ts) — shared contracts and rules.
- [`Characters.tsx`](../../apps/web/src/game/scene/Characters.tsx) and
  [`GraphicsConfig.ts`](../../apps/web/src/game/settings/GraphicsConfig.ts) — character runtime and
  graphics-tier boundary.
- [Networking](networking.md), [Persistence](persistence.md),
  [Rendering and performance](rendering-performance.md), and [Deployment](deployment.md) — detailed
  boundaries.
