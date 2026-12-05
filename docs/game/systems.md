# 04 — Systems

> **Status:** living
> **Owner:** game-design
> **Last reviewed:** 2026-12-05
> **Source of truth:** `packages/game-config/src/gameplay.ts`, `packages/game-config/src/palette.ts`, `apps/web/src/game/settings/GraphicsConfig.ts`
> **Related spec:** `docs/specs/TASK-001-completion.md`, `docs/specs/TASK-003-visual-upgrade.md`, `docs/specs/TASK-003-character-selection.md`, `docs/specs/TASK-004-documentation-system.md`
> **Related code:** `apps/game-server/src/rooms/PlazaRoom.ts`, `apps/web/src/net/roomClient.ts`, `apps/web/src/game/scene/Characters.tsx`

> **Player question:** What can I actually do today, and what is only a mock?

> **In this build:** You can walk, zoom, see the room roster, chat with guests in the same room, and
> reconnect after a dropped socket. You can choose Remy or Kate, tint five color groups, and select
> Low, Medium, High, or Ultra graphics. Missions, shop purchases, home editing, map travel, currency,
> and mission rewards are fixtures.

## The loop you can actually play

1. Open the web app. The plaza renders immediately, even if the room server is offline.
2. Move with WASD or the arrow keys. The camera follows; the wheel and the zoom stack change zoom.
3. Open the avatar panel, choose Remy or Kate, adjust the five color controls, change your name, and
   save. The 3D character, name tag, and room profile update.
4. Open the settings panel and choose a graphics tier. The renderer reconfigure without a page
   reload; the choice persists in local storage.
5. When the room server is available, join `plaza:001`. Other guests appear with their own names,
   presets, colors, and movement.
6. Send a chat message. The room broadcasts it to every joined guest; the sender does not append a
   local copy when the server accepts it.
7. Open the fixture panels to inspect the intended UI. They do not spend, unlock, travel, or persist.

## Limits and cadence

These values are shared by the browser, the validation package, and the Durable Object. The values in
code win if this table drifts.

| Limit or cadence                 | Value                           | Where it is enforced                       |
| -------------------------------- | ------------------------------- | ------------------------------------------ |
| Player speed                     | `3.4` world units per second    | Client prediction and server clamp         |
| Client movement snapshots        | About 10 per second             | `Characters.tsx` network clock             |
| Move-message rate                | `25` per second (token bucket)  | Durable Object                             |
| Movement time budget per message | At most `0.5` seconds           | Durable Object `moveBudgetSeconds`         |
| Room player capacity             | `10` players                    | Durable Object admission                   |
| Pending sockets per room         | `5`                             | Durable Object connection guard            |
| Total sockets per room           | `20`                            | Durable Object connection guard            |
| Wire message cap                 | `8 KiB` of UTF-8 bytes          | Durable Object before JSON parsing         |
| Chat length                      | `200` characters                | Validation schema and composer `maxLength` |
| Chat cooldown                    | `750` milliseconds              | Durable Object                             |
| Display name                     | `2–20` characters               | Validation schema and avatar panel         |
| Ping interval                    | `5` seconds                     | Browser room client                        |
| Reconnect backoff                | `1`, `2`, `4`, then `8` seconds | Browser room client                        |
| Remote avatars rendered          | At most `9`                     | Client (`ROOM_LIMITS.maxPlayers - 1`)      |
| Selectable avatar options        | `33`                            | Palette/character config and Avatar panel  |

The room is event-driven. It does not run a continuous simulation loop; it validates a message when
it arrives. Movement is therefore “time-authoritative”: rapid messages cannot spend more distance
than the time that actually elapsed, and a client returning after a long pause cannot teleport.

## Server authority

The server is the authority for the parts that matter to other players and to fairness. The client
may predict and interpolate visually, but it cannot decide the accepted state.

| Decision                        | Browser role                                      | Server role                                                            |
| ------------------------------- | ------------------------------------------------- | ---------------------------------------------------------------------- |
| Spawn position                  | Displays the welcome state                        | Chooses a point near `PLAYER_START`, spaced around a small circle.     |
| Movement                        | Predicts locally for responsiveness               | Clamps to the elapsed-time budget, then applies world collision.       |
| World bounds and blockers       | Shares the same functions for prediction          | Re-applies `moveWithCollision` before broadcasting.                    |
| Name and appearance             | Sends the draft on join/profile                   | Validates name, the Remy/Kate enum, and the six palette indexes.       |
| Character animation             | Derives Idle/Walk/Run from motion and speed       | No animation message; derives nothing on the server.                   |
| Graphics quality                | Persists a local tier and configures the renderer | No server involvement; the setting never enters a room payload.        |
| Room admission                  | Requests to join                                  | Enforces protocol version, one join per socket, and the 10-player cap. |
| Chat                            | Shows the composer and received messages          | Enforces the 750 ms cooldown and sets the author from server state.    |
| Presence                        | Renders the roster and name tags                  | Emits welcome, joined, left, profile, and movement broadcasts.         |
| Economy, inventory, and rewards | None today                                        | Not implemented. Fixtures never reach the server.                      |

The server stamps the chat author from the joined player state, so a client cannot spoof another
player's name in a message. It drops movement messages above the token-bucket rate without closing
the socket.

`characterModel` is a closed enum. It travels inside the existing appearance object on join,
profile, welcome, player-joined, and player-profile. Legacy payloads that omit it default to Remy in
the shared schema. There is no new message type, no protocol version bump, and no server source
change; the existing Durable Object stores and broadcasts the parsed appearance.

## Local / demo mode

The client defines local/demo mode as room status `offline`, `connecting`, or `reconnecting`. This is
not a separate game mode; it is what the HUD shows while there is no usable room connection.

- With no stored messages, the chat dock shows a three-line demo transcript from Laura, Carlos, and
  Marta, plus a banner explaining that starting the room server enables shared play.
- If you submit chat while the socket is unavailable, the client appends a local self entry so the
  composer still feels usable. That entry is not stored or broadcast.
- When connected, the server broadcast is the only source of chat entries. A failed send while
  online shows a toast instead of a fake local message.
- The status chip, the chat header, and the settings panel all use the same status mapping.

> **Prototype note:** Local/demo mode is a presentation fallback. It is not a single-player
> simulation, an offline save, or a guaranteed gameplay path.

## Prototype fixtures

The following screens look like systems but are deliberately inert. They are built from
[`data.ts`](../../apps/web/src/ui/data.ts) and the HUD copy dictionary.

| Fixture            | What it shows                                                               | What it does not do                                         |
| ------------------ | --------------------------------------------------------------------------- | ----------------------------------------------------------- |
| Missions           | Three cards with progress, reward chips, and a disabled claim button.       | No progress tracking, no claim, no currency or XP change.   |
| Shop               | Six items in three tabs, with owned badges.                                 | No prices, no purchase button, no inventory mutation.       |
| Home               | Three illustrated rooms, a warm-light badge, and a disabled edit button.    | No furniture, no placement, no saved layout.                |
| Map                | A schematic neighborhood map, a live player dot, and disabled destinations. | No instance travel, no matchmaking, no permissions.         |
| Notifications      | Three read-only update cards.                                               | No read state, no reward, no real event schedule.           |
| Friends            | Demo neighbors merged with connected guests.                                | Invite is local-only; no friendship is stored or sent.      |
| Profile / currency | Level, XP bar, coins, gems, and a prototype badge.                          | Values are constants; there is no wallet, ledger, or spend. |

The fixture copy may mention a later phase (for example, buying in phase 7 or travel in phase 5).
That is explanatory UI text inside a prototype, not a launch date or a commitment.

> **Future season:** Missions with rewards, a shop, an inventory, a currency ledger, home
> decoration, home visits, and instance travel are later roadmap work. They require server-side
> validation and persistence before they can become real systems.

## Economy and progression status

There is no economy in the current build. Coins, gems, XP, and level are hard-coded display values in
[`gameplay.ts`](../../packages/game-config/src/gameplay.ts). Mission rewards are display-only. The
shop has no prices. The database schema contains no economy tables yet. Nothing in the HUD can
create, transfer, or spend value, and nothing in the room protocol carries economy data.

When an economy is introduced, the handbook requires server-side validation, database transactions
where appropriate, and RLS. The browser must never be authoritative for currency, inventory,
ownership, rewards, or purchases.

## Character animation, LOD, and graphics

The live characters use the rigged Remy/Kate runtime. Animation is derived on the client from the
existing `MotionState` and speed:

| Condition                                                  | Clip              |
| ---------------------------------------------------------- | ----------------- |
| Not moving                                                 | Idle              |
| Moving, speed below `4.2` units/s                          | Walk              |
| Moving, speed at or above `4.2` units/s for `0.25` seconds | Run               |
| Requested clip unavailable                                 | Run → Walk → Idle |

Crossfades last `0.2` seconds. Current movement speed is `3.4`, so normal play plays Walk; Run is
wired and tested at the pure-function level but has no sprint input. No animation or emote message is
sent, and the movement cadence stays near 10 Hz.

Non-local characters use distance LOD and a tier cap:

| Tier   | Full GLB up to | Capsule silhouette up to | Cap including local |
| ------ | -------------- | ------------------------ | ------------------- |
| Low    | Never          | Always                   | 5                   |
| Medium | 20 units       | 35 units                 | 10                  |
| High   | 20 units       | 35 units                 | 15                  |
| Ultra  | 25 units       | 45 units                 | 20                  |

The tier cap is applied nearest-first: the local player occupies one slot, and only the nearest
`cap - 1` NPC/remote candidates are drawn. Cap-excluded and distance-hidden characters do not render
guest name tags or neighbor speech bubbles. A missing character, idle, walk, or run GLB falls back to
the procedural avatar.

The Settings panel exposes Low/Medium/High/Ultra. The tier is persisted in
`the-simsis-preferences` and drives DPR, shadow-map size, fog, anisotropy, point lights, character
LOD/cap, and post-processing. The first-load default is Low when
`navigator.hardwareConcurrency <= 4`, otherwise Medium; you can override it. The 1K HDRI is the only
environment map shipped, including on High/Ultra.

The planned extra animations from the Mixamo review are not delivered:

| Priority  | Animation need                                                                  | Status                                  |
| --------- | ------------------------------------------------------------------------------- | --------------------------------------- |
| Delivered | Idle, Walk, Run                                                                 | Live on the player, NPCs, and remotes   |
| Essential | Sitting Down, Standing Up, Waving                                               | Planned, not delivered                  |
| Optional  | Talking and idle variants; social emotes such as dancing, clapping, or laughing | Planned, not delivered                  |
| Deferred  | Swimming                                                                        | Deferred until water interaction exists |

> **In this build:** The graphics tier is a client-side quality choice. It does not change server
> authority, room capacity, movement, or the protocol. A dev-only `?debugFps=1` overlay shows frame
> rate and draw calls in development; it is not part of the production bundle.

## Presence, latency, and reconnection

- Joining produces a `welcome` with the current roster; joining also broadcasts `player-joined` to
  the other guests.
- Leaving or closing the socket broadcasts `player-left` for joined players only.
- Profile edits are debounced by 350 ms on the client and broadcast as `player-profile`.
- The client pings every 5 seconds while joined; the server replies with `pong`, and the client
  displays a rounded latency when online.
- Unexpected closes trigger reconnect attempts with exponential backoff. Protocol-mismatch and
  room-full closes stop the reconnect loop and surface a status instead.
- The client sends movement only while joined, and skips the send if the socket's buffered amount is
  already above 64 KiB.

> **In this build:** Guest identity is a random server-generated ID per socket. There is no login,
> account recovery, moderation, ban system, or persistent social graph. The room is intended for local
> prototype use, not as a public service.

## Related sources

- [`gameplay.ts`](../../packages/game-config/src/gameplay.ts) — speeds, room limits, name limits,
  chat limits, and movement budgets. Code wins.
- [`palette.ts`](../../packages/game-config/src/palette.ts) and
  [`characters.ts`](../../packages/game-config/src/characters.ts) — appearance fields, palettes, and
  the Remy/Kate preset union.
- [`GraphicsConfig.ts`](../../apps/web/src/game/settings/GraphicsConfig.ts) — the four tier table.
- [`world.ts`](../../packages/game-config/src/world.ts) — bounds and collision rules.
- [`PlazaRoom.ts`](../../apps/game-server/src/rooms/PlazaRoom.ts) — admission, rate limits, movement
  authority, chat, presence, and socket lifecycle.
- [`roomClient.ts`](../../apps/web/src/net/roomClient.ts) — join, profile, movement, chat, ping, and
  reconnect behavior.
- [`Characters.tsx`](../../apps/web/src/game/scene/Characters.tsx) and
  [`CharacterModel.tsx`](../../apps/web/src/game/scene/CharacterModel.tsx) — character animation, LOD,
  count cap, and fallback.
- [`useGameStore.ts`](../../apps/web/src/state/useGameStore.ts) — persisted appearance and graphics.
- [`data.ts`](../../apps/web/src/ui/data.ts) — mission, shop, friend, and count fixtures.
- [`ChatDock.tsx`](../../apps/web/src/ui/hud/ChatDock.tsx) — local/demo transcript and send fallback.
- [Networking reference](../technical/networking.md) — endpoint, protocol, and close-code detail.
- [Rendering and performance](../technical/rendering-performance.md) — current renderer and tier
  evidence.
- [TASK-003 character-selection spec](../specs/TASK-003-character-selection.md) — appearance and
  runtime contract.
- [TASK-001 completion spec](../specs/TASK-001-completion.md) — approved systems scope.
