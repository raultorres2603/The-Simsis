# Architecture

> **Status:** living
> **Owner:** engineering
> **Last reviewed:** 2026-12-07
> **Source of truth:** `docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md`, `compose.yaml`
> **Related spec:** `docs/specs/TASK-001-completion.md`, `docs/specs/TASK-003-character-selection.md`, `docs/specs/TASK-003-visual-upgrade.md`, `docs/specs/TASK-004-documentation-system.md`, `docs/specs/TASK-009-interaction-system.md`, `docs/specs/TASK-010-smooth-object-animations.md`
> **Related code:** `apps/web/src/App.tsx`, `apps/web/src/game/GameCanvas.tsx`, `apps/web/src/game/interactions/actionExecutor.ts`, `apps/web/src/game/scene/actionStateMachine.ts`, `apps/web/src/game/transitions.ts`, `apps/game-server/src/rooms/PlazaRoom.ts`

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
4. Every client also derives a three-second talk overlay and a speech bubble from the same broadcast.
   Nothing extra is sent for cosmetic talk.

### Interaction and seating

1. The canvas click is converted to a ground point. The shared interactable catalog is checked first;
   a hit opens the action menu and stops movement instead of setting a walk target.
2. Choosing Sit selects the nearest free seat, sets a temporary click target to the catalog's
   walkable approach point, and lets the existing A\* follower run.
3. On arrival, the client starts a `sitDown` transition, sends
   `{ type: 'action', actionId: 'sit', objectId, seatIndex }`, and eases position and rotation from
   the approach to the seat over `2.9 s`. The local seat flag is set at the start because the server
   holds the seat from the accepted action.
4. The room validates the action id, object, seat index, occupancy (derived from socket attachments),
   and distance to the seat or approach (2.5 units). It stores the seat on the attachment, updates the
   authoritative player position to the seat, and broadcasts `player-action` to every joined socket.
   The local visual interpolation does not change the authoritative position.
5. `stand` clears the seat, moves the authoritative player to the catalog approach point, and
   broadcasts the stand action. The client eases from its current seat position to the same approach
   over `2.4 s`. Moving while seated is ignored; a disconnected seated player frees the seat because
   the occupancy list is rebuilt from live attachments.
6. On every accepted move, the room checks the step segment against every other seated player's
   `0.68`-unit circle. An entering step keeps the previous position and is not broadcast. The client
   applies the same check so prediction does not slide through a seated character.

#### Smooth object transitions

`actionStateMachine.ts` adds `sitDown` and `standUp` positional states to the existing
`none`/`sitting`/`talking` reducer. The trigger carries a `CharacterActionTransition` with
`startPosition`, `endPosition`, the start/end rotations, and `durationMs`; the reducer stores the
transition with a `startedAt` animation-clock timestamp and 0..1 `progress`, and never reads a wall
clock itself. `CharacterActionOverlay` advances an animation clock with the same clamped delta that
drives the mixer, samples progress, and calls `onActionFrame` with the eased world position, rotation,
seated visual offset, and a one-shot completion. Using the animation clock keeps the positional
interpolation in step with the clip at low frame rates.

Sit-down uses ease-in-out cubic over `2.9 s` because the source Hip translation reaches its seated
height at that point; the remaining `1.5 s` of the 4.43 s clip is settle. Stand-up uses `2.4 s`
because the source Hip translation reaches standing height there; the rest of the 4.83 s clip is
idle tail. The durations live in `@the-simsis/game-config`.

The clips are rotation-only, so their source Hip translation cannot lower the model. `CharacterModel`
finds the `Hips` bone, compares its standing world Y with `BENCH_SEAT_HEIGHT` plus
`SEATED_HIP_CLEARANCE`, and applies the resulting negative Y offset through the transition. The same
offset is applied while the character sits and removed during stand-up.

Interruptions are owned by the local runtime: movement during `sitDown` cancels the transition at its
current interpolated position and sends `stand`; a click during `standUp` updates
`pendingStandMovement` and is applied only on completion; clicking another object while seated stands
up and ignores that object action. Remote avatars derive the same start/end poses from their current
runtime position and the shared catalog and run the same overlay interpolation from the
`player-action` broadcast. The server remains authoritative for the seat, the approach position, and
movement rejection.

### Persistence gap

No runtime path reads or writes Supabase. The client persists locale, name, appearance, and the
graphics tier in local storage for convenience. The room keeps positions and roster in Durable Object
socket attachments and loses them when the room empties. The database schema and RLS are ready for a
future accounts phase, but they are not the current source of player state.

## Visual pipeline

The client renderer is split into a scene shell, a settings layer, and a character runtime:

| Module                             | Responsibility                                                                                                                                 |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `GameCanvas.tsx`                   | Canvas, orthographic camera, DPR, shadows, fog, effect composer, and the dev-only FPS overlay.                                                 |
| `settings/GraphicsConfig.ts`       | Frozen Low/Medium/High/Ultra table; no React or Three imports, so it is safe to consume at a boundary.                                         |
| `settings/GraphicsEffects.tsx`     | Bloom, SSAO, Vignette, and ACES tone mapping driven by the tier.                                                                               |
| `scene/Lighting.tsx`               | 1K HDRI, ambient/hemisphere fill, warm sun, cool fill, and tiered shadow map.                                                                  |
| `scene/Ground.tsx`                 | 1K grass PBR set with a palette tint, procedural pavement maps, paths, and fallback.                                                           |
| `scene/Characters.tsx`             | Local, NPC, and remote character integration; distance LOD; nearest-first tier cap; network cadence; A* follower; seated collision prediction. |
| `scene/CharacterModel.tsx`         | GLB loading, fit, mixer, tinting, LOD rendering, Wave emote one-shot, seated hip offset, and procedural fallback.                              |
| `scene/CharacterActionOverlay.tsx` | Per-clip sit/stand/talk loading, one-shot/loop setup, position/rotation interpolation, overlay transitions, and talk timer.                    |
| `scene/SpeechBubbles.tsx`          | Per-player chat bubble rendering, fade timing, and stack cap.                                                                                  |
| `scene/characterAnimation.ts`      | Pure clip selection, action mapping, rotation-only retargeting, clip role lookup, and preset cache.                                            |
| `scene/characterTint.ts`           | Deterministic mesh classification, material cloning, palette tinting, and shadow/culling setup.                                                |
| `game/interactions/*`              | Click-to-action executor, local seat/overlay state, chat reactions, server-error recovery, and the shared catalog consumer.                    |
| `ui/hud/ActionMenu.tsx`            | Radial DOM menu, icons, tooltips, focus, and dismissal.                                                                                        |
| `loaders/assetManifest.ts`         | Asset paths, attribution, clip roles, and the closed `characterModel` → fixed-path map.                                                        |

The environment remains procedural: the café, residence, house, playground, fountain, vegetation,
and distant scene are built from Three.js geometry with procedural PBR-style materials. Authored
GLBs are limited to the Remy/Kate characters, their locomotion and interaction clips, the bench, and
the Phase 3.1 humanoid probe. The 1K HDRI is the only environment map.

The appearance contract lives in `@the-simsis/game-types`; the Zod enum and legacy default live in
`@the-simsis/validation`; the palette, preset labels, and default live in `@the-simsis/game-config`.
The browser and the Durable Object share those schemas. The renderer maps the closed preset union to
`CHARACTER_MODEL_ASSETS`; it never interpolates the browser-supplied value into a URL or file path.
The server source does not change through the emote message; the Wave emote is cosmetic and does not
alter movement authority, LOD, tint, or graphics values. The emote is a closed enum that does not
enter the room protocol as a URL or path.

### Interaction system

The shared catalog in `packages/game-config/src/interactables.ts` is the single source for object
hit testing, seat points, approach points, and the server's seat validation. It is pure: no React,
Three, or DOM imports. `ACTIONS` in `packages/game-config/src/actions.ts` maps each action id to its
i18n label, icon, clip roles, duration, and networking flag. `ACTION_IDS` lives in
`@the-simsis/game-types` so the Zod schema and the Worker share the closed union.

The browser flow is click → catalog hit test → DOM radial menu → `actionExecutor` → approach walk →
local seat lock and `action` message. The Durable Object flow is schema → action/object/seat checks →
per-socket action interval (`stand` exempt) → attachment-derived occupancy → distance check →
attachment `seat` update → `player-action` broadcast. Local action state (seat, pending walk, trigger
revision, transition, Wave-blocked window) is a low-frequency external snapshot read with
`useSyncExternalStore`; the per-frame position and seated visual offset stay in `localPlayerRuntime`
and out of React. A pure reducer in `actionStateMachine.ts` owns the sit/stand/talk and positional
transition states, and the Wave overlay consumes but does not start a revision while that overlay
owns the body and stops an already-playing Wave when the overlay starts.

### Collision system for interactable objects

All solid props are added to the existing `COLLIDERS` list, so `isWalkable`, `moveWithCollision`, and
the A\* grid builder share one predicate. Rotated props use their axis-aligned bounding box. The
catalog's approach search only runs when the ideal point in front of a seat is blocked (bench-2 beside
the flower bed); the result is deterministic and identical on both sides. Seated players are
dynamic circles checked separately from static collision so the shared grid stays static.

### Speech bubble system

`useGameStore` holds `speechBubbles`, capped at two per player with a 5.2 s lifetime; the pure helpers
live in `state/speechBubbles.ts`. `SpeechBubbles.tsx` renders each player's bubbles through drei
`Html` at head height, with a 200 ms fade, a five-second hold, and a 200 ms fade-out. Chat is the only
transport: `roomClient` and the local/demo chat fallback call `receiveChatMessage`, which also starts
the author's talk overlay. No bubble position or talk message travels on the wire.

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

| Boundary                  | Current reality                                                                                                                                                                                                      |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Authentication            | None. Guest-only room; the server generates a random socket player ID.                                                                                                                                               |
| Authorization / ownership | RLS exists in the migration, but no runtime user or Supabase query path exists.                                                                                                                                      |
| Persistence               | No positions, characters, inventory, or economy are persisted.                                                                                                                                                       |
| Multiplayer capacity      | 10 players per room by configuration; not load-tested or guaranteed.                                                                                                                                                 |
| Instance travel           | No client travel; the client hardcodes `plaza:001`.                                                                                                                                                                  |
| API matchmaking           | Static prototype data; capacity is not checked.                                                                                                                                                                      |
| Visual pipeline           | Rigged Remy/Kate GLBs, tiered PBR/HDRI scene, graphics settings, and the TASK-009 interaction overlays are implemented on the branch; TASK-003 and TASK-005 are approved. The environment remains partly procedural. |
| Deployment                | Local containers only; no production environment or secret is configured.                                                                                                                                            |
| Observability             | Console errors and local health endpoints; no production logs, metrics, or alerts.                                                                                                                                   |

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
- [`interactables.ts`](../../packages/game-config/src/interactables.ts) and
  [`actionExecutor.ts`](../../apps/web/src/game/interactions/actionExecutor.ts) — shared catalog and
  interaction execution.
- [`CharacterActionOverlay.tsx`](../../apps/web/src/game/scene/CharacterActionOverlay.tsx) and
  [`SpeechBubbles.tsx`](../../apps/web/src/game/scene/SpeechBubbles.tsx) — animation overlays and
  bubble rendering.
- [Networking](networking.md), [Persistence](persistence.md),
  [Rendering and performance](rendering-performance.md), and [Deployment](deployment.md) — detailed
  boundaries.
