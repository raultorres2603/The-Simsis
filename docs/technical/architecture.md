# Architecture

> **Status:** living
> **Owner:** engineering
> **Last reviewed:** 2026-12-29
> **Source of truth:** `docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md`, `compose.yaml`
> **Related spec:** `docs/specs/TASK-001-completion.md`, `docs/specs/TASK-003-character-selection.md`, `docs/specs/TASK-003-visual-upgrade.md`, `docs/specs/TASK-004-documentation-system.md`, `docs/specs/TASK-009-interaction-system.md`, `docs/specs/TASK-010-smooth-object-animations.md`, `docs/specs/TASK-011-remote-emotes-and-action-motion.md`, `docs/specs/TASK-016-visual-fidelity.md`, `docs/specs/TASK-017-prop-fidelity.md`
> **Related code:** `apps/web/src/App.tsx`, `apps/web/src/boot/bootView.ts`, `apps/web/src/auth/LoginScreen.tsx`, `apps/web/src/game/maps/registry.ts`, `apps/web/src/game/loaders/mapPreload.ts`, `apps/web/src/game/GameCanvas.tsx`, `apps/web/src/game/interactions/actionExecutor.ts`, `apps/web/src/game/scene/actionStateMachine.ts`, `apps/web/src/game/transitions.ts`, `apps/game-server/src/rooms/PlazaRoom.ts`, `apps/web/src/game/loaders/assetManifest.ts`, `apps/web/src/game/scene/propMaterials.ts`, `scripts/prepare-prop-fidelity-assets.py`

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
| `.github/workflows`    | Quality gates, and the deployment of a published release ([Deployment](deployment.md)).                                        |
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

| Boundary                 | Trust level          | What crosses it                                                               | Enforcement                                                                          |
| ------------------------ | -------------------- | ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Browser → game-server    | Untrusted            | Join identity, profile edits, claimed positions, chat text, emote, pings.     | Zod validation, origin allowlist, 8 KiB UTF-8 cap, rate limits, collision, room cap. |
| Browser → API            | Untrusted            | Read-only health and prototype instance requests.                             | Method check, CORS origin allowlist, no user data, no mutation.                      |
| Worker → Durable Object  | Trusted              | Room path and upgrade request.                                                | Route grammar, origin check, socket-count guards.                                    |
| Durable Object → browser | Server-authoritative | Authoritative roster, accepted positions, chat, errors.                       | Server-generated IDs, server-stamped author, validated payloads.                     |
| App → Supabase           | Untrusted            | Email/password session, profile/character reads and writes, read-only wallet. | Supabase Auth + RLS; the browser never writes a wallet balance.                      |
| Local shim → migration   | Local only           | A minimal `auth` schema so the production migration can run locally.          | Shim is outside migrations and never deployed.                                       |

The browser is never authoritative for positions, currency, inventory, ownership, rewards, or user
IDs. Every gameplay socket now carries a Supabase access token; the server verifies it and records
the account id on the socket attachment, while the in-room identity stays a random per-socket
`playerId` and the name and appearance remain untrusted input. A missing, expired, or rejected
session returns the browser to the login gate: the web client never opens an anonymous socket and
there is no guest entry path in the UI. The server fails closed as well (TASK-080): it refuses a socket
without a valid token, also when it has nothing to verify it with. The local containers are the
exception, with `ALLOW_GUESTS=1`, because their smoke job has no accounts.

The entry screen is a session gate in front of the live plaza. On boot the app reads the stored
Supabase session: a valid session mounts the plaza after the loading screen only, while a missing,
expired, or revoked session shows the login panel over the same three.js backdrop. The plaza canvas
starts once and is blurred with CSS on the login view, so there is no second renderer and no login
flash for a stored session. Preloading is map-generic: `App.tsx` resolves a map descriptor from
`game/maps/registry.ts`, streams it through `game/loaders/mapPreload.ts`, and the loading screen binds
its label to that descriptor. The session gate does not depend on which map is configured.

## Data flow

### Join

1. The web client opens `ws://<game-server>/rooms/plaza:001`.
2. The game-server Worker validates the path grammar, origin, and upgrade header, then forwards the
   request to the `PlazaRoom` Durable Object by room name.
3. The Durable Object accepts the socket with the WebSocket hibernation API and stores an attachment
   with a random player ID and per-socket rate-limit state.
4. The client sends `join` with the current protocol version, a validated name, and appearance:
   the `remy`/`kate` preset plus eight indexes.
5. The room rejects a wrong protocol, a second join, or a full room; otherwise it creates the player
   state, sends `welcome` with the roster, and broadcasts `player-joined` to the others.

### Movement

1. The client predicts movement locally and sends an absolute position at about 10 Hz while moving.
2. The room consumes a move token, computes the elapsed-time budget (capped at 0.5 s), clamps the
   requested step to 1.6 units/s, or 3.4 for who jogs, then applies the shared world collision.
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

1. A left click on the canvas is only a walk. A right click, or a held finger (`sceneAction.ts`), asks `sceneTarget.ts` what is under
   the pointer: food and plates, the furniture of the home, doors and counters, and then the shared interactable catalog. A seat
   opens the action menu and stops movement.
2. Choosing an anchored action selects the nearest free seat through its catalog profile, sets a
   temporary click target to the catalog's **contact point** (object front face + measured shin
   depth, about `0.34` from the seat centre), and lets the existing A\* follower run. The clip starts
   only after the follower has stopped within `0.05` units of that contact.
3. On arrival the client starts the anchored enter, sends
   `{ type: 'action', actionId, objectId, seatIndex }`, and holds XZ on the contact until the source
   settle window. The local seat flag is set at the start because the server holds the seat from the
   accepted action.
4. The room validates the action profile, object, seat index, occupancy (derived from socket
   attachments), and distance to the seat or contact (`maxServerDistance`, 2.5 units). It stores the
   seat plus the original anchored action id on the attachment, updates the authoritative player
   position to the seat, and broadcasts `player-action` to every joined socket. The local visual
   sampling does not change the authoritative position.
5. A release action (`stand`) clears the seat, moves the authoritative player to the catalog contact
   point, and broadcasts the release immediately. The client finishes the exit clip visually and
   applies queued movement only after its visible end. Moving while seated is ignored; a disconnected
   seated player frees the seat because the occupancy list is rebuilt from live attachments.
6. On every accepted move, the room checks the step segment against every other seated player's
   body circle (`0.28`) and a forward leg circle (`0.56` ahead, radius `0.18`). An entering step keeps
   the previous position and is not broadcast. The client applies the same check so prediction does
   not slide through a seated character or their shins.

#### Declarative profiles and phase sampling

Behaviour is data in `packages/game-config/src/actions.ts`. Each definition has an execution mode:
`anchored` (approach → enter → occupied loop → exit), `release` (leave the anchor), or `overlay`
(cosmetic talk/Wave). An anchored definition owns its release id, occupancy, movement lock,
scripted-segment collision exemption, server distance, rate limit, Wave guard, enter/occupied/exit
clip roles, and measured enter/exit phase profiles. The interactable catalog owns per-object/action
contact metadata and per-seat surface geometry. Neither `Characters.tsx`, `CharacterActionOverlay`,
nor `PlazaRoom` branches on a furniture id; a new chair reuses the pattern through catalog and clip
registration.

The actor body is measured once with a `THREE.Box3` for both fitted presets. `world.ts` exports the
resulting constants: a `0.22` half-width, `0.08` walking radius, `0.09` shin contact depth, `0.28`
seated body radius, and `0.56` seated leg reach. Standing collision is two facing-aware circles.
Rotated benches use an oriented footprint in `isWalkable`; seated blocking uses the body circle plus
the forward leg circle. The nav grid, client prediction, and the room all consume the same values.

`actionStateMachine.ts` keeps `sitDown`/`sitting`/`standUp`/`talking` as generic overlay states. A
trigger carries `actionId`, `phase`, `revision`, `receivedAt`, an optional resolved
`CharacterActionTransition` (`startPosition`, `endPosition`, rotations, source clip phase, anchor),
and an optional occupied anchor. The reducer stores the transition with a `startedAt`
animation-clock timestamp and never reads a wall clock; Talk freshness uses an injected wall clock.
`CharacterActionOverlay` advances one animation clock with the same clamped delta as the mixer and
samples XZ only inside the source settle window and vertical offset only inside its independent
window. Missing clips use the measured source duration (scale 1) so the positional fallback still
completes.

The clips are rotation-only, so their source Hip translation cannot lower the model. `CharacterModel`
finds the `Hips` bone and resolves its standing world height once; the overlay asks the model for the
negative offset to `anchor.surfaceHeight + anchor.hipClearance`. The target therefore comes from the
occupied seat profile, not a global bench constant, and never enters network state. The contact
plane is the object front face plus the measured shin depth (`0.09`); the settle travels at most
`0.35` units.

#### Remote trigger lifecycle

Remote emote/action state is client-only observation metadata: the store stamps `receivedAt` when it
accepts an event, while the server `at` timestamp stays the ordering key. `remoteActionTriggers.ts`
builds an enter trigger from a live runtime transition, an occupied resume from the stored anchor, an
exit trigger only while the runtime exit transition is active, and a Talk overlay with its observation
time. A stale stand with no transition returns null, so it cannot replay on remount. Talk received
during an object transition is deferred by the reducer and starts with only its remaining fresh
lifetime afterwards.

Wave arbitration is a pure per-frame function over refs: a trigger is eligible for `500 ms` after
`receivedAt`, stays pending through a temporary overlay/clip/LOD block, and is consumed without
starting on movement or expiry. The consumed revision starts at zero, so an emote present at first
mount is not swallowed. NPCs never receive the emote/action props.

Interruptions are owned by the local runtime: movement during the enter cancels at the current XZ.
When that point is inside the object footprint, the client follows the catalog current-point →
contact recovery segment at Walk speed before applying the latest destination; otherwise it walks
there directly. A click during the exit updates `pendingStandMovement` and is applied only after the
visible end. Remote avatars derive the same resolved transition and anchor from the shared catalog
and run the same window sampling from the `player-action` broadcast. The server remains authoritative
for the seat, the contact position, and movement rejection.

### Travel between maps (TASK-040 slice 40B)

```text
click portal -> walk to approach -> fade to black -> useWorldStore.setMap(map, entry)
  -> boot store reset (loading view, map preload) -> RoomConnection remounts
  -> join { entry } to /rooms/<map>:001 -> welcome (server-chosen spawn) -> placeLocalPlayer
  -> finishTravel (uncover)
```

The server selects the world from the room-id prefix (`worldForRoom`) and validates `shop-exit`; the
client never sends a coordinate for travel. World geometry lives in `packages/game-config/src/worlds/`
and is read by both the server (collision, spawns, shop checks) and the client (scenes, nav grids).

### Persistence gap

No runtime path reads or writes Supabase. The client persists locale, name, appearance, and the
graphics tier in local storage for convenience. The room keeps positions and roster in Durable Object
socket attachments and loses them when the room empties. The database schema and RLS are ready for a
future accounts phase, but they are not the current source of player state.

## Visual pipeline

The client renderer is split into a scene shell, a settings layer, and a character runtime:

| Module                             | Responsibility                                                                                                                                             |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GameCanvas.tsx`                   | Canvas, orthographic camera, DPR, shadows, fog, effect composer, and the dev-only FPS overlay.                                                             |
| `settings/GraphicsConfig.ts`       | Frozen Low/Medium/High/Ultra table; no React or Three imports, so it is safe to consume at a boundary.                                                     |
| `settings/GraphicsEffects.tsx`     | Bloom, contact shadows, vignette, ACES and SMAA, driven by the tier.                                                                                       |
| `scene/Lighting.tsx`               | 1K HDRI, ambient/hemisphere fill, warm sun, cool fill, and tiered shadow map.                                                                              |
| `scene/Ground.tsx`                 | Grass/pavement photographic sets, geometry-tiled curbs/paths, the painted marker, and local procedural fallbacks.                                          |
| `scene/propMaterials.ts`           | Canonical TASK-017 preset registry and the §2.3 visible-element coverage table; tint clones share staged textures.                                         |
| `scene/geometryUV.ts`              | Deterministic box-projected UVs for geometry without a `uv` attribute (the bench GLB); idempotent across clones.                                           |
| `loaders/ParkedPBRMaterial.tsx`    | Renderless staged loading: preload, upload, swap after readiness, keep the previous material on failure; no draw call.                                     |
| `scene/Characters.tsx`             | Local, NPC, and remote character integration; distance LOD; nearest-first tier cap; network cadence; A* follower; seated collision prediction.             |
| `scene/CharacterModel.tsx`         | GLB loading, fit, mixer, tinting, LOD rendering, fresh Wave arbitration, keyed DEV debug registry, profile-based seated hip offset, and fallback.          |
| `scene/CharacterActionOverlay.tsx` | Per-clip action loading through the keyed clip map, one-shot/loop setup, source-clock XZ/vertical window sampling, overlay transitions, and talk lifetime. |
| `scene/SpeechBubbles.tsx`          | Per-player chat bubble rendering, fade timing, and stack cap.                                                                                              |
| `scene/characterAnimation.ts`      | Pure clip selection, action clip mapping, rotation-only retargeting, clip role lookup, preset cache, and pending/start/expiry Wave arbitration.            |
| `scene/characterTint.ts`           | Deterministic mesh classification, material cloning, palette tinting, and shadow/culling setup.                                                            |
| `game/interactions/*`              | Click-to-action executor, local seat/overlay state, chat reactions, server-error recovery, and the shared catalog consumer.                                |
| `world/homeActivity.ts`            | What the character is asked to do with the furniture (TASK-087): walk there, do it, tell the room, stop.                                                   |
| `scene/home/activity/*`            | Furniture that opens, food, and where the body and hands are at each moment of it.                                                                         |
| `world/bathroom.ts`                | Toilets, showers and bathtubs (TASK-091): what is asked for, the visits the room tells of, the way out and the closed door.                                |
| `scene/home/bathroom/*`            | The body, the clothes and the water of a visit. `visitTimeline.ts` is pure and says where the body is and what is on.                                      |
| `world/bed.ts`                     | Going to bed and getting up (TASK-098): the visits the room tells of, and what the player asks for.                                                        |
| `scene/home/bed/*`                 | The body, the clothes and the blanket of a night. `bedTimeline.ts` and `bedPoses.ts` are pure.                                                             |
| `scene/bedding/*`                  | The shape and the cloth of blankets, pillows, and which beds are drawn apart.                                                                              |
| `cloth/*`                          | Loose clothes, carried clothes and curtains as cloth (TASK-096): solver, colliders, and the way to the visible mesh.                                       |
| `scene/home/curtainCloth.ts`       | The curtains of the flat, and what the player does to them.                                                                                                |
| `scene/modesty/*`                  | What a character has off, and the veil over it.                                                                                                            |
| `ui/hud/ActionMenu.tsx`            | Radial DOM menu, icons, tooltips, focus, and dismissal.                                                                                                    |
| `loaders/assetManifest.ts`         | Asset paths, attribution, clip roles, and the closed `characterModel` → fixed-path map.                                                                    |

The environment uses authored Three.js geometry with photographic surfaces: the café, residence,
house, playground, fountain, street furniture, vegetation, and distant scene consume the canonical
presets for roofs, wood, mineral masonry, brushed metal, fabric, soil, sand, and the opaque leaf
surface, while the TASK-016 road/pavement/facade/bark/car-paint/foliage maps stay in place. No new
model was added; authored GLBs are limited to the characters (MakeHuman bodies and wardrobe since TASK-062), their locomotion and
interaction clips, the bench, and the Phase 3.1 humanoid probe. The 1K HDRI is the only environment
map. Every photographic subsystem keeps a local procedural/flat fallback and stages behind
`ParkedPBRMaterial`, so a missing map never removes a building, the vegetation, or the whole scene.

### Asset-intake boundary

Asset intake is a **build-time, host-side** boundary, not a runtime service. ShareTextures contact is
an operator's manual interactive browser download from named asset pages; Poly Haven/ambientCG use
the scripted fetcher with literal URLs; the offline converter has no network capability and writes
only same-origin WebP derivatives. Raw archives and direct ShareTextures file URLs never enter Git,
the container, the browser, or the manifest. The decision is recorded in
[ADR-0005](../adr/ADR-0005-sharetextures-manual-intake.md); the provenance and cap rules are enforced
by [`scripts/verify-assets.mjs`](../../scripts/verify-assets.mjs). No HTTP, WebSocket, Durable
Object, Supabase, or runtime architecture changes with this boundary.

The appearance contract lives in `@the-simsis/game-types`; the Zod enum and legacy default live in
`@the-simsis/validation`; the palette, preset labels, and default live in `@the-simsis/game-config`.
The browser and the Durable Object share those schemas. The renderer maps the closed preset union to
`CHARACTER_MODEL_ASSETS`; it never interpolates the browser-supplied value into a URL or file path.
The server source does not change through the emote message; the Wave emote is cosmetic and does not
alter movement authority, LOD, tint, or graphics values. The emote is a closed enum that does not
enter the room protocol as a URL or path.

### Interaction system

The shared catalog in `packages/game-config/src/interactables.ts` is the single source for object
hit testing, per-action contact metadata, per-seat surface geometry, resolved anchors, and the
server's seat validation. `world.ts` exports the measured two-circle standing collider and the
seated body/leg blocker; rotated benches use an oriented footprint in `isWalkable` so the contact
plane is not over-blocked by the AABB. It is pure: no React, Three, or DOM imports. `ACTIONS` in
`packages/game-config/src/actions.ts` maps each action id to its i18n label, icon, execution mode,
clip roles, rate/guard metadata, source phase profiles, and networking flag. `ACTION_IDS` lives in
`@the-simsis/game-types` so the Zod schema and the Worker share the closed union.

The browser flow is right click → `sceneTarget` hit test → DOM radial menu → `actionExecutor` → precise approach
walk → local seat lock and `action` message. The Durable Object flow is schema → action-profile,
object, and seat checks → catalog rate limit (`stand` exempt) → attachment-derived occupancy →
distance check → attachment `seat` plus anchored action id → `player-action` broadcast. Local action
state (seat, pending walk, trigger revision, transition, Wave-blocked window) is a low-frequency
external snapshot read with `useSyncExternalStore`; the per-frame position and seated visual offset
stay in `localPlayerRuntime` and out of React. A pure reducer in `actionStateMachine.ts` owns the
generic enter/occupied/exit and Talk states, and the Wave arbitration keeps a fresh revision pending
through a temporary block, expires stale triggers, and stops an already-playing Wave when an overlay
starts.

### Collision system for interactable objects

All solid props are added to the existing `COLLIDERS` list, so `isWalkable`, `moveWithCollision`, and
the A\* grid builder share one predicate. Rotated props use their axis-aligned bounding box. The
catalog's contact search is a small adjacent set (direct, small lateral, tiny depth); if none is
walkable the action fails with the existing typed error instead of searching a distant ring. Bench-2
seat 2 is marked unsittable where the flower bed fully blocks the front. Seated players are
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

| Boundary                  | Current reality                                                                                                                                                                                                                                                                                                          |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Authentication            | Required. Supabase email/password session; the game server verifies the access token against JWKS. The server refuses a socket without a valid token.                                                                                                                                                                    |
| Authorization / ownership | Supabase RLS on `profiles`, `characters`, and `wallets`; the browser uses the publishable key and can only read the account's own wallet.                                                                                                                                                                                |
| Persistence               | Account profile, character appearance, locale, and wallet balance persist in Supabase; room positions and chat stay transient.                                                                                                                                                                                           |
| Multiplayer capacity      | 10 players per room by configuration; not load-tested or guaranteed.                                                                                                                                                                                                                                                     |
| Instance travel           | No client travel; the client hardcodes `plaza:001`.                                                                                                                                                                                                                                                                      |
| API matchmaking           | Static prototype data; capacity is not checked.                                                                                                                                                                                                                                                                          |
| Visual pipeline           | Rigged MakeHuman characters (TASK-062), tiered PBR/HDRI scene with photographic surfaces on every visible non-character prop, graphics settings, and the TASK-009 interaction overlays are implemented; TASK-003, TASK-005, and TASK-016 are approved. Animated water is the only intentionally procedural surface path. |
| Deployment                | Local containers only; no production environment or secret is configured.                                                                                                                                                                                                                                                |
| Observability             | Console errors and local health endpoints; no production logs, metrics, or alerts.                                                                                                                                                                                                                                       |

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
  [Rendering and performance](rendering-performance.md), [Navigation](navigation.md), and
  [Deployment](deployment.md) — detailed
  boundaries.
