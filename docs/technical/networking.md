# Networking

> **Status:** living
> **Owner:** engineering
> **Last reviewed:** 2026-12-29
> **Source of truth:** `packages/game-types/src/index.ts`, `packages/validation/src/index.ts`
> **Related spec:** `docs/specs/TASK-001-completion.md`, `docs/specs/TASK-003-character-selection.md`, `docs/specs/TASK-004-documentation-system.md`, `docs/specs/TASK-009-interaction-system.md`, `docs/specs/TASK-011-remote-emotes-and-action-motion.md`, `docs/specs/TASK-041-life-sim-realism.md`, `docs/specs/TASK-055-needs-system.md`
> **Related code:** `apps/game-server/src/rooms/PlazaRoom.ts`, `apps/web/src/net/roomClient.ts`, `packages/game-config/src/interactables.ts`, `apps/web/src/game/scene/Characters.tsx`, `apps/game-server/src/needs/needsSession.ts`

## Purpose

Describe the HTTP and WebSocket boundary between the browser, the API Worker, the game-server Worker,
and the `PlazaRoom` Durable Object. Record the protocol version, room grammar, admission rules,
limits, close codes, and the current client room so a change can be reviewed against the contract.

## HTTP endpoints

### API Worker

| Endpoint                 | Method    | Response                                                                |
| ------------------------ | --------- | ----------------------------------------------------------------------- |
| `/health`                | `GET`     | `{ ok, service, version, commit }`: which release runs.                 |
| `/api/instances`         | `GET`     | Static public instance list: `plaza:001`, `plaza:002`, max 10, WS path. |
| `/api/matchmaking/plaza` | `GET`     | Random `plaza:001` or `plaza:002` suggestion with a prototype note.     |
| Any other path           | `GET`     | `404` with a JSON error.                                                |
| Any path                 | `OPTIONS` | `204` with CORS headers if the origin is allowed.                       |
| Any path                 | Non-`GET` | `405` with a JSON error.                                                |

The API sets `cache-control: no-store`, `x-content-type-options: nosniff`, and JSON content type. If
the request `Origin` is in the allowlist, it returns `access-control-allow-origin`, allowed methods,
allowed headers, and `vary: origin`. The endpoint list is prototype data; it does not check room
capacity and is not called by the current web client.

### Game-server Worker

| Endpoint                      | Method     | Response                                                |
| ----------------------------- | ---------- | ------------------------------------------------------- |
| `/health`                     | `GET`      | `{ ok, service, version, commit }`: which release runs. |
| `/rooms/:roomId`              | WS upgrade | Forwards to the matching `PlazaRoom` Durable Object.    |
| Invalid room path             | Any        | `404`.                                                  |
| Disallowed `Origin`           | Room path  | `403`; checked after the room path matches.             |
| Valid room path, no upgrade   | Room path  | `426`.                                                  |
| No access token, or a bad one | Room path  | `401` before any WebSocket is accepted.                 |

The origin check applies when an `Origin` header is present. Browsers always send one; a non-browser
client without the header is not blocked by this check: the access token is what lets it in. Admission and authentication are orthogonal:
a disallowed origin is `403` even with a valid token, and a token is never an origin pass.

A session token is required (TASK-080) and travels as a WebSocket subprotocol because browsers cannot set
headers on `WebSocket`. The client offers `['access-token', <jwt>]`; the server selects and echoes
only the `access-token` marker on the `101`, reads the second entry, and verifies it against
`${SUPABASE_URL}/auth/v1/.well-known/jwks.json` before the upgrade reaches the Durable Object. It fails
closed: without a token, or without `SUPABASE_URL` to verify it, the answer is `401`. Only `ALLOW_GUESTS=1`, which the local
containers set for the smoke job, lets sockets in without one. A token that names an unknown key makes the server ask for the keys
again at most every 30 seconds. With a valid token the socket attachment records
`authUid`, while `playerId` stays the server-minted per-socket UUID; the wire messages and join
fields are unchanged. The router sets the internal identity header only from the verified `sub` and
strips any client-supplied value on the guest path, because non-browser clients can set arbitrary
headers.

## Room ID grammar

```text
/rooms/(plaza|mall|mall1|cafe|park):[0-9]{3}
/rooms/street:[0-9]{3,6}
/rooms/house:<account uuid>
```

Examples: `plaza:001`, `plaza:002`, `mall:001`, `mall1:001`, `cafe:001`, `park:001`,
`street:001`, `house:11111111-2222-3333-4444-555555555555`.

The grammar rejects unknown names, missing numeric suffixes, and malformed UUIDs with `404`. The same
`PlazaRoom` class handles every valid ID; the room name is the Durable Object name. The shipped web
client connects to the room of the map the player is in: `plaza:001`, `mall:001` (TASK-040 slice
40B) or `mall1:001`, the mall's first floor (TASK-041). The room-id prefix selects the world server-side through `worldForRoom` (`@the-simsis/game-config`):
`mall`, `mall1`, `street` and `house` select their own geometry, and `plaza`, `cafe`, `park` and anything unknown select the
plaza. Café and park rooms are routable but have no scene or travel UI (the
shopping-center cafés are shops inside `mall` and `mall1`, not `cafe` rooms). Seat and interactable
requests are validated against the room's own map (`found?.map === world.id`): a seat id from another
map is ignored. TASK-041 changes no message shape; protocol v2 is unchanged.

**Homes (TASK-073).** Street `N` holds buildings `2N - 1` and `2N`, so its ten flats fit the room's ten players; anyone
signed in may walk there. A `house` room is named after the account that lives there and is private: `mayEnterRoom`
compares the name with the verified `sub` before the upgrade reaches the Durable Object, and answers `403` to everyone
else, guests included. Visits are a later phase.

## Protocol v2

`PROTOCOL_VERSION` is `17` (TASK-098: `bed`, which a v16 browser refuses, and `sleep` is no longer answered with `player-action`).
TASK-091 bumped it to `16` (`bathroom` both ways, and the needs `bladder` and `hygiene`, which a v15 browser refuses).
TASK-087 bumped it to `15` (the seven messages of the kitchen, and recipes as `player-action.itemId`, which a v14 browser
refuses). TASK-086 bumped it to `14` (pieces on the terrace, with a negative `x`). TASK-084
bumped it to `13` (`home-assembly` both ways, `home-assembly-call`, and `assembly` in `home-save` and in the pieces). TASK-082
bumped it to `12` (`home-delivery-open`, `home-delivery` and `delivery` in `home-saved`). TASK-078
bumped it to `11` (`HomeStructure` has no `ceiling`, so a v10 browser would refuse every home). TASK-077
bumped it to `10` (`structure` in `home-save` and `home-saved`; a v9 browser would walk through walls it does not draw). TASK-076 bumped it to `9` (the four `home-` messages). TASK-072 and TASK-073 bumped it to `8` (`payslip` loses `newLevel` and gains `rentCoins`; `street` and `house` rooms). TASK-071 bumped it to `7` (`payslip`, and coins are euro cents). TASK-040 slice 40B bumped it to `2` for the additive `join.entry` field
and the `shop-exit` message; TASK-055 bumps it to `3` for the needs message, the `action.orderId`
field and the `sleep`/`eat`/`drink` actions, so an older client cannot send an Eat/Drink without an
order id or miss the owner snapshot. TASK-060 bumps it to `4` for equipment sync and
`appearance.facialHair`. TASK-062 bumps it to `5` for `appearance.eyeColor`, the `neck`, `ears` and
`hands` equipment slots and the longer hairstyle and facial hair lists; all of them fail validation in
an older build. TASK-070 bumps it to `6` for the `dine` action and `player-action.itemId`; it has no
migration: deploy the game server, then the web client. For the others, deploy in this order:
migration, game server, web client. A web client from before TASK-062 also refuses the three new
equipment keys that the migrated database returns, so keep the three steps close together: until the
new client is live, signed-in players of the old one can see shopping and equipping fail. An old client on the new server is closed with
`protocol-mismatch`; a new client on the old server would stay connecting. The heading keeps its old name for existing links. A join with any other version
receives an `error` with code `protocol-mismatch` and the socket closes with code `4001`. The sections
below that still say "v1" describe fields that are unchanged in v2.

### Client messages

| Type                 | Fields                                               | Validation notes                                                                                                               |
| -------------------- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `join`               | `protocolVersion`, `name`, `appearance`, `entry?`    | Positive integer version; name 2–20; appearance valid; `entry` matches `^[a-z0-9-]+$`, at most 32 characters.                  |
| `move`               | `position {x,z}`, `rotation`, `moving`, `running?`   | Finite coordinates in `[-1000, 1000]`; finite rotation; booleans; `running` optional.                                          |
| `profile`            | `name`, `appearance`                                 | Same name and appearance schemas as join.                                                                                      |
| `chat`               | `text`                                               | Trimmed, 1–200 characters.                                                                                                     |
| `ping`               | `timestamp`                                          | Finite number.                                                                                                                 |
| `emote`              | `emote`                                              | Closed enum: `'wave'`. Strict object, no extra keys.                                                                           |
| `action`             | `actionId`, `objectId?`, `seatIndex?`, `orderId?`    | Action id enum; object id 1–64 chars; seat index integer 0–15; `orderId` a UUID (TASK-055 Eat/Drink only).                     |
| `shop-exit`          | `shopId`                                             | Closed enum `SHOP_IDS` (shared with the catalog); anything else is `invalid-message`.                                          |
| `equipment-changed`  | none                                                 | Strict object with no fields. Asks the server to re-read the sender's stored equipment.                                        |
| `home-save`          | `requestId`, `revision`, `expectedTotal`, `changes`  | UUID; integers; `changes` has `moves`, `sells` and `buys`, at most 75 each, with cells inside the home grid or on the terrace. |
| `home-delivery-open` | none                                                 | Strict object with no fields. Lets the workers in (TASK-082).                                                                  |
| `home-assembly`      | `action`, `itemId`                                   | `start` or `stop`, and a UUID (TASK-084).                                                                                      |
| `home-assembly-call` | `requestId`, `itemId`, `expectedCoins`               | UUIDs and a non-negative integer (TASK-084).                                                                                   |
| `home-cook-start`    | `requestId`, `recipeId`, `servings`, `expectedCoins` | UUID; closed enum `RECIPE_IDS`; one of the servings on offer; an integer (TASK-087).                                           |
| `home-cook`          | `action`                                             | `resume`, `stop` or `discard` (TASK-087).                                                                                      |
| `home-food`          | `action`, `dishId`                                   | `serve`, `store` or `discard`, and a UUID (TASK-087).                                                                          |
| `home-plate`         | `plateId`, `how`                                     | UUID; `sink` or `dishwasher` (TASK-087).                                                                                       |
| `bathroom`           | `action`, `itemId?`                                  | `start` with the id of the piece, or `finish` or `cancel` alone (TASK-091).                                                    |

The schemas are strict objects: unknown keys fail validation. The full definitions are in
[`packages/game-types/src/index.ts`](../../packages/game-types/src/index.ts), and the runtime schemas
are in [`packages/validation/src/index.ts`](../../packages/validation/src/index.ts).

### Move extension: optional `running` flag

The `move` client message now carries an optional `running: boolean` field. The change is additive:
old clients omit the field, and the server treats it as `false`. New clients send `running: true`
while the player goes faster than a walk (a double click, Shift, or a hurried step in the kitchen) and omit it otherwise. The
server selects the clamp speed accordingly:

```
maxSpeed = running ? JOG_SPEED : WALK_SPEED  // 3.4 or 1.6 units/s (TASK-090)
target   = clampMoveStep(current, desired, elapsed, maxSpeed)
```

`PROTOCOL_VERSION` stays at `1` (at the time) because the change adds an optional field without altering message
semantics. The `running` flag does not unlock new actions; it only relaxes the per-message distance
budget. A malicious client that always sends `running: true` is still clamped to `3.4` units/s, which
is the fastest speed the server will accept.

### Equipment sync (protocol v4, TASK-060)

`PlayerState.equipment` is optional and filled only by the server:

1. After a join with a verified account, the server reads the stored row with the service role
   (`shop_equipment_json`) and broadcasts `player-equipment` if it differs. Later joiners receive it
   in `welcome`.
2. The web client sends `equipment-changed` one second after its equipment settles. The message
   carries no item ids; the server reads the database again, so a browser cannot claim an item.
3. Each socket has a burst of 5 refreshes, refilled at 1 per second. A read is retried once. A read
   older than the one already shown is dropped, and a failed read keeps the outfit already shown
   until the next change or reconnect.
4. Guests, and a server without `SUPABASE_SERVICE_ROLE_KEY`, send no equipment.
5. Only the room of the socket that reports a change re-reads it. The same account connected to
   another room keeps its previous outfit there until it rejoins.
6. A client shows the default garment for an item id its build does not know.

### Appearance extension

`AvatarAppearance` has nine fields: the closed `characterModel: 'remy' | 'kate'` union, six palette
indexes (`skinTone`, `hairStyle`, `hairColor`, `topColor`, `bottomColor`, `shoeColor`),
`facialHair` (0 to 10, TASK-060; a missing value becomes `0`) and `eyeColor` (0 to 8, TASK-062; a
missing value becomes `0`). `remy` is the man and `kate` the woman; the ids are older than the
MakeHuman bodies and stay because accounts store them. The shared `avatarAppearanceSchema` is still a strict object:

| Input                                    | Result                                                      |
| ---------------------------------------- | ----------------------------------------------------------- |
| Valid `'remy'` or `'kate'`               | Accepted unchanged.                                         |
| Missing `characterModel`                 | Accepted and normalized to `'remy'` (legacy v1 preference). |
| Any other string, number, `null`, object | Rejected before room state changes.                         |
| Unknown appearance key                   | Rejected by `strictObject`.                                 |

`characterModel` travels inside the existing appearance object on `join`, `profile`, `welcome`,
`player-joined`, and `player-profile`. `player-moved` stays unchanged and carries no appearance. No
message variant is added, `PROTOCOL_VERSION` remains `1` (at the time), and `apps/game-server/src/**` has no
change: `PlazaRoom` stores and broadcasts the parsed appearance. The renderer maps the closed union
through `CHARACTER_MODEL_ASSETS`; it never builds an asset URL from the browser-supplied value.

### Entries and shop exit (v2)

Travel between maps is a reconnect, not an in-room message: the client closes its socket, switches the
map, and opens `/rooms/<map>:001`. Two v2 additions make that safe:

- **`join.entry`** names the spawn the player arrives at (`plaza-gate`, `mall-gate`). The server looks it
  up in the world definition of the room (`getWorldEntry`). An unknown or missing entry falls back to the
  world's default spawn (the plaza fountain spawn circle, or the mall gate). The entry never carries a
  coordinate, so a client cannot choose where it appears. Spawns spread over an 8-position circle around
  the entry point exactly like the plaza spawn.
- **`shop-exit {shopId}`** teleports a player standing at a shop counter to that shop's exit anchor on the
  concourse. The server resolves it with `resolveShopExit(world, shopId, position)`: the shop id must belong
  to the room's world (`invalid-shop` otherwise, for example any shop id sent from the plaza) and the player's last accepted position must be inside
  the shop's `interactionRadius` (3.2 units, `shop-too-far` otherwise). At most one `shop-exit` per
  1000 ms per socket, sharing the `lastActionAt` clock with `action` (`action-rate-limited` inside the
  cooldown). On success the server sets the player's
  position and rotation to the anchor and broadcasts `player-moved` to **every** socket, including the
  sender.

A `player-moved` whose `playerId` equals the client's own `selfId` is an authoritative teleport: the
client places the local avatar there (`placeLocalPlayer`: position, rotation, cancelled click target,
path, pending sit) instead of ignoring it as an echo. The wire error codes are `shop-too-far` and
`invalid-shop`, deliberately not the seat code `too-far`, so the client's seat-recovery handler (which
sends `stand`) is not triggered.

### Server messages

| Type                    | Fields                                                                                                                      |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `welcome`               | `selfId`, `roomId`, `players[]`                                                                                             |
| `player-joined`         | `player` (`id`, `name`, `appearance`, `position`, `rotation`, `moving`)                                                     |
| `player-left`           | `playerId`                                                                                                                  |
| `player-moved`          | `playerId`, `position`, `rotation`, `moving`                                                                                |
| `player-profile`        | `playerId`, `name`, `appearance`                                                                                            |
| `player-equipment`      | `playerId`, `equipment` (eleven slots, catalog item ids or `null`)                                                          |
| `player-emote`          | `playerId`, `emote` (`'wave'`), `at` (server `Date.now()`)                                                                  |
| `player-action`         | `playerId`, `actionId`, `objectId?`, `seatIndex?`, `itemId?`, `at` (server time)                                            |
| `chat`                  | `message` (`id`, `playerId`, `author`, `text`, `sentAt`)                                                                    |
| `needs`                 | `needs` (one number for each need) or `null`, `activity`, `at`                                                              |
| `home-layout`           | `revision` of the furniture the room walks by                                                                               |
| `home-saved`            | `requestId`, `revision`, `coinsAfter`, `items[]`                                                                            |
| `home-save-rejected`    | `requestId`, `code`                                                                                                         |
| `home-kitchen`          | `kitchen` (`cooking`, `dishes[]`, `plates[]`), `paid?`                                                                      |
| `home-serving`          | `orderId`, `recipeId`                                                                                                       |
| `home-kitchen-rejected` | `requestId?`, `code`                                                                                                        |
| `bathroom`              | `playerId`, `visit` (`itemId`, `act`, `from`, `heading`, `elapsedMs`) or `null`                                             |
| `bed`                   | `playerId`, `visit` (`objectId`, `seatIndex`, `from`, `heading`, `clothes`, `elapsedMs`, `leavesAtMs`) or `null` (TASK-098) |
| `pong`                  | `timestamp`                                                                                                                 |
| `error`                 | `code`, `message`                                                                                                           |

The client parses each server message with the shared schema before trusting it. Unknown types and
malformed payloads are ignored.

## Admission and limits

| Rule                       | Value                                                          | Behaviour                                                          |
| -------------------------- | -------------------------------------------------------------- | ------------------------------------------------------------------ |
| Joined players per room    | 10                                                             | The 11th join receives `room-full`, then close `4004`.             |
| Pending (unjoined) sockets | 5                                                              | A new connection is rejected at the HTTP boundary with `429`.      |
| Sockets of one account     | 3 per room                                                     | A new one is rejected with `429`; the browser tries again.         |
| Messages of any kind       | 120 at once, then 60 per second                                | The connection is closed with `4008`.                              |
| Profile changes            | 10 at once, then 1 per second                                  | Kept, but not repeated to the room.                                |
| Silence                    | 75 s                                                           | Gives way to a new connection when there is no place left.         |
| Total sockets per room     | 20                                                             | A new connection is rejected with `503`.                           |
| Wire message size          | 8 KiB UTF-8 bytes                                              | Larger messages receive `invalid-message`; the socket stays open.  |
| Binary frames              | Not accepted                                                   | Text JSON only; a binary frame receives `invalid-message`.         |
| Join requirement           | Required before move/profile/chat                              | Other message types receive `join-required`.                       |
| One join per socket        | Yes                                                            | A second join receives `already-joined`.                           |
| Move rate                  | 25 messages/s token bucket                                     | Excess movement is dropped without broadcast or disconnect.        |
| Movement time budget       | At most 0.5 s per accepted message                             | Rapid messages cannot teleport; a long pause is capped.            |
| Chat cooldown              | 750 ms                                                         | A too-fast message receives `rate-limited`; the socket stays open. |
| Chat length                | 200 characters                                                 | Longer text fails validation before any room state changes.        |
| Display name               | 2–20 characters, Unicode letters/numbers, space, `.`, `_`, `-` | Invalid names fail validation.                                     |

The room stores per-socket state in a serialized WebSocket attachment, so the counts and cooldown
survive Durable Object hibernation. It does not use Durable Object storage for player state.

A previously built client whose strict appearance schema predates `characterModel` may reject new
server payloads that contain it. There is no deployed old client in this prototype; client and server
ship together, and this addition kept protocol v1 (at the time) because message types and semantics
did not change.

## Movement authority

1. The client predicts movement locally with the shared world rules and sends absolute positions at
   about 10 Hz while moving.
2. The room consumes one move token. If the bucket is empty, it drops the message silently.
3. The room computes `moveBudgetSeconds(lastAcceptedAt, now)`, capped at 0.5 s.
4. It selects the clamp speed: `JOG_SPEED` (3.4 units/s) when the client reports `running: true`,
   otherwise `WALK_SPEED` (1.6 units/s).
5. It clamps the requested position to a circular distance budget around the current position at the
   selected speed, then applies `moveWithCollision` for bounds, the fountain, every solid prop, and
   the four buildings.
6. It rejects a step whose segment enters a seated player's body or leg circle: the previous position
   is kept, the movement time budget advances, and no `player-moved` is broadcast.
7. It normalizes rotation, stores the accepted player state, and broadcasts `player-moved` to every
   joined socket except the sender.

A seated socket ignores `move` entirely until it sends `stand`.

The client never sends a trusted economy, ownership, or reward value. The server's accepted position
is the one other players see.

## Chat

The client sends text only. The room validates length, enforces the cooldown, stamps a UUID and
`sentAt`, and uses the server-side player name as `author`. It broadcasts the `chat` message to every
joined socket, including the sender. The client does not append a second local copy when `sendChat`
returns `true`; the broadcast is the source of truth.

## Presence and ping

- On join, the room sends `welcome` with the existing players and the new player, then broadcasts
  `player-joined` to the others.
- `profile` updates the socket attachment and broadcasts `player-profile` to all joined sockets,
  including the sender.
- On close, a joined socket broadcasts `player-left`; unjoined sockets receive no broadcasts.
- The client pings every 5 seconds after the socket opens and a join succeeds. The server replies with
  `pong`; the client clamps the computed latency to `0–9999` ms.

## Emote messages

An `emote` client message carries the closed enum `emote: 'wave'`. The server validates the enum,
enforces a per-socket 2000 ms cooldown (`ROOM_LIMITS.emoteCooldownMs`), stamps the author from the
socket attachment and the timestamp from `Date.now()`, and broadcasts `player-emote` to all joined
sockets including the sender. An emote inside the cooldown returns `{ type: 'error', code:
'emote-rate-limited' }` without broadcasting; the socket stays open. An unjoined socket receives
the existing `join-required` error; an invalid emote or extra key receives `invalid-message`. The
protocol version stays at `1` — old clients ignore unknown `player-emote` types. Deploy the server
first, then the web client.

## Action messages

An `action` client message requests an interaction. `sit`, `sleep` (beds) and `dine` (café chairs with a
table) are the anchored object actions; `stand` releases them. The message is additive and `PROTOCOL_VERSION` stays at `1` (at the time):

```json
{ "type": "action", "actionId": "sit", "objectId": "bench-0", "seatIndex": 1 }
{ "type": "action", "actionId": "stand" }
```

The strict schema validates the action id against the shared `ACTION_IDS` enum; an unknown id fails
as `invalid-message` before the room sees it. The room then checks `ACTIONS` defensively
(`invalid-action`), the anchored execution profile, the object and seat against
`packages/game-config/src/interactables.ts`, seat occupancy against every live socket attachment, and
the distance from the server position to the seat or contact (`maxServerDistance`, 2.5 units). On
success it stores `seat: { actionId, objectId, seatIndex, position, rotation }` on the socket
attachment, updates the authoritative player position to the seat, and broadcasts:

```json
{
  "type": "player-action",
  "playerId": "…",
  "actionId": "sit",
  "objectId": "bench-0",
  "seatIndex": 1,
  "at": 1765000000000
}
```

`stand` clears the attachment seat, moves the player to the catalog's contact point (object front
face + measured shin depth) immediately, and broadcasts `player-action` with actionId `stand`. A missing seat returns
`not-seated`; a second anchored entry returns `already-seated`; an occupied seat returns
`seat-occupied`; an unknown object/seat returns `invalid-object`; a distant request returns
`too-far`. Occupancy is derived from attachments on every move, so hibernation does not lose seats and
a disconnect frees the seat. Movement while seated is ignored. Seat occupancy is not included in
`welcome`; a joining client recognises a seated position against the shared catalog and resumes the
Sitting loop.

Actions are throttled per socket from the catalog profile. `talk`, `wave`, `cheer`, and `clap` use
the 250 ms overlay interval; `sit` uses the longer 500 ms anchored interval. `stand` has a zero
release interval because it is self-limiting (a stand without a seat is rejected as `not-seated`) and
must be able to release a seat immediately after a sit. `lastActionAt` lives in the socket
attachment, so the interval survives hibernation. A too-fast action receives a non-fatal
`action-rate-limited` error and is not broadcast or applied.

Server timing is unchanged by the client-side animation work: an accepted anchored entry owns the
seat, seat-centre position, movement lock, and dynamic obstacle immediately; an accepted release
clears them and places the authoritative position at the contact point immediately. The client's contact-aligned visual settle after that never becomes a claimed server position. The `receivedAt`
observation timestamp, resolved anchor, clip phase, and visual offset are client-only and never cross
the WebSocket.

Cosmetic `talk` is not sent by the shipped client. Chat already reaches every client, so each client
starts the author's three-second talk overlay and speech bubble from the `chat` broadcast, using the
local observation time to cap a delayed mount. The Wave emote keeps its separate
`emote`/`player-emote` messages and 2 s cooldown. The committed browser `check:browser` probe asserts
remote Wave/Talk mixer rendering and the NPC exclusion; it is a rendering regression, not a network
broadcast test (the existing smoke covers the broadcast).

## Needs messages (TASK-055)

Needs are private and server-authoritative. The room keeps each player's needs in the socket
attachment (hibernation-safe) and advances them only from server timestamps when an event arrives:
join, an anchored enter or release, a consume, a `ping`, or the close. There is no timer, alarm or
global loop.

- **Owner snapshot.** `{ "type": "needs", "needs": { "hunger": 72.4, "thirst": 55.1, "energy": 90,
"bladder": 61.8, "hygiene": 80 }, "activity": "sitting", "at": 1765000000000 }` goes only to the owning socket: after the saved row
  loads, on an anchored enter, on a release, after a consume or the bathroom, and at most once a minute on `ping`.
  `needs: null` means needs are unavailable (no server key, or the load failed). Remote sockets never
  receive this message. The client interpolates the bars from the local time the snapshot arrived
  (`at` only orders snapshots) with the shared model, freezes them while disconnected, and never
  sends a value back.
- **Sleep.** `sleep` is an anchored action on bed seats only (`objectId`, `seatIndex`, like `sit`),
  one sleeper per bed. From the request until they are up and dressed, every action other than the `stand` release, and the wave
  emote, is refused with `action-busy`, and movement is ignored as for any seat. See "The bed" below. Chat stays allowed (talking in
  your sleep is harmless and keeps the room readable).
- **Eat and Drink.** `{ "type": "action", "actionId": "drink", "orderId": "<uuid>" }`. The room claims
  the rate limit, then calls the service-role `consume_order` function, which marks the caller's
  unconsumed, unexpired order of that kind consumed in one statement. Only on success does the room
  apply the catalog restore (`CONSUMABLE_RESTORE`), broadcast `player-action` with the action id, the
  `itemId` read from the receipt (v6, so everyone sees what is eaten) and no order id, send the owner snapshot, and checkpoint the row. The browser never sends an amount,
  an item or a result; the order id is only a lookup key.
- **Dine (v6).** `dine` is an anchored action (`objectId`, `seatIndex`, like `sit`) that only café chairs
  with a table accept. It consumes nothing: the client sends `eat` or `drink` once it is seated and the room
  has confirmed the seat. That broadcast repeats `objectId` and `seatIndex`, so a player who joined after
  the sit-down also puts the meal on the table.
- **Checkpoints.** The database row is written on consume and close, on a release at most once
  every `NEEDS_SYNC.releaseCheckpointMinMs` (10 s), and at most once a minute otherwise.
  `needs_save` ignores an observation older than the stored one, so a stale save that arrives late
  is dropped. It does not merge two live sessions: two tabs of one account in different rooms each
  keep their own copy and the last save wins. Within one room a consume restore is applied to every
  socket of the same account.

## Payslip message (TASK-071)

`{ "type": "payslip", "careerId": "retail", "level": 1, "netCoins": 145000, "rentCoins": 89000, "coinsAfter": 256000 }`
goes only to the socket whose check completed the month. The room calls the service-role `work_settle` when an
authenticated player joins, and then with the first message after each `WORK_CHECK_INTERVAL_MS` (5 minutes; a ping is
enough). It sends only the verified account id, never a time or an amount. A failed call is logged without the account
and made up for by the next one. The close is not reported.

`netCoins` is the salary before the rent, and `rentCoins` the rent taken from it (0 without a rented home). The client
takes `coinsAfter` as the balance, after any account read still in flight, and shows the payslip dialog.
There is no client message for jobs: the browser calls the `take_job` and `promote_job` RPCs
directly. A payday never changes the position (TASK-072).

## Home messages (TASK-076)

A `house:` room reads the furniture and the walls of its owner once with `home_layout`, before it answers the first message, and builds
the colliders and seats from it with the same code as the browser. After each `welcome` it sends `home-layout`; a browser
that shows another revision reads its home again.

`home-save` asks to pay for the changes of the home editor. The room refuses it while anybody is seated, more than once a
second, or when the resulting layout breaks a rule of `packages/game-config/src/homeLayout.ts`. Then `home_commit` decides
the money. On success the sender gets `home-saved`, the other windows `home-layout`, and whoever stands where there is a
piece now is moved with a `player-moved` that includes themselves.

`home-save-rejected` carries one of `HOME_SAVE_ERRORS`: `unavailable`, `invalid-layout`, `stale-layout`, `price-changed`,
`insufficient-funds`, `seated`, `rate-limited` or `delivery-running`. A client without an answer sends the same `requestId` again, by itself after a reconnection, which never charges
twice.

**Walls and finishes (TASK-077).** `changes.structure` of `home-save` has the layers of `HomeStructure` that change, whole and
run-length encoded (`a12b3`), so a retry says the same whatever the room has by then. The room decodes them, refuses what is not
well formed (`isHomeStructure`) or breaks a rule (`structureIssue`), and then runs the furniture rules with the new walls.
`home-saved` carries the five layers as stored. A request that would not fit in the 8 KiB of a room message is refused by the
browser, which asks to save in parts.

**Delivery (TASK-082).** `home-delivery-open` opens the front door to the workers. The room answers `delivery-refused` unless it comes
from the owner, within 1.5 m of the place beside the door, at most once a second and while nothing is being saved. A second window that asks while the door is being opened, or is open already, is told so and not refused. It works out with
`deliveryPlan` when each piece will be installed, `home_delivery_start` keeps those times, and every window gets `home-delivery`:
`arrivesInMs`, `elapsedMs` since the door was opened and `readyInMs` for each piece, all counted from the moment it is sent, because
the clocks of the browsers cannot be trusted. `home-saved` carries the same as `delivery`, and the browser reads it from the database
when it loads. The browser moves the workers with the same plan. Until a piece is installed the room answers `invalid-object` to
whoever tries to use it; its place is solid from the moment it is paid, so the walkable flat never changes with the clock.

**Assembly (TASK-084).** `changes.assembly` of `home-save` lists which of the `buys`, from 0, the workers put together.
`home-assembly` starts or stops the player at a box. The room starts it for the owner, standing up, within 2 m of the place of the piece,
at most once a second and while nothing is being saved; otherwise it answers `assembly-refused`. It counts one step every 7.5 seconds with
its own clock, kept with the socket (`assembling.ts`), saves them as pings arrive, and stops when the player says so, moves, sits, saves
the home, begins in another window or disconnects. Of a connection that was lost it counts until 15 seconds after the last sign. Every
window gets `home-assembly` when something changes, and on joining: `itemId`, `done`, `playerId` (null when nobody is at it) and
`elapsedMs` since the next step began. The browser shows the steps by that and asks to stop when all have had their time.

`home-assembly-call` pays workers to finish a box. It is answered like a `home-save`, with `home-saved` or `home-save-rejected`, and shares
its limit of one a second and its `requestId`.

**The kitchen (TASK-087).** Every kitchen message is for the owner in their own home; the room takes the account from the verified socket, checks with
`missingFor` and `homePieces` that the furniture is there, and shares one limit between them: 6 at once and 1 a second. `home-cook-start` pays; a retry repeats its
`requestId`. `home-cook` starts and stops the work, which the room counts with its own clock, as an assembly, and saves as pings arrive;
sitting, saving the home or leaving stops it. **The room does not check where the player is** for cooking, food or plates: walking away
stops the work only because the browser says so. Every window gets `home-kitchen`, the whole of it, on joining and after each change, with
`paid` (the request and the balance) only for who paid. `home-serving` is the receipt that `eat` or `dine` uses up, and only its owner
gets it; when it is used up the room leaves the plate where the player is. `home-kitchen-rejected` carries one of `KITCHEN_ERRORS`. What the
hands do is only seen in the window of who does it.

**The bed (TASK-098).** `action` with `sleep` asks for a bed and `stand` asks to get up; there is no new client message. The room (`Beds.ts`) keeps
the seat from the request on, chooses where the clothes wait, and works the steps out with `planBedtime`, from where the player stands. Every window gets `bed` with the same
start and works out the same steps. `leavesAtMs` is when they asked to get up: before they lie down, that turns them back after the step they are at. `visit: null` is the
end. Who joins later is told of every visit that goes on. The needs count `sleeping` only between lying covered and beginning to uncover. The visit is kept in the
socket attachment, so it survives hibernation; a lost connection ends it. Nothing of the pyjama is saved or sent: equipment does not change.

**The bathroom (TASK-091).** `bathroom` with `start` asks for a toilet, a shower or a bathtub. The room (`HomeBathroom.ts`) refuses with `bathroom-refused` a
piece that is not there or is on order, from more than 1 m away, from a seat, while the home is being saved or half a second after the last try,
and with `bathroom-in-use` one that somebody is at. It picks the act by chance and works the steps out with `planBathroom`, from where the player stands.
Every window gets `bathroom` with the same start and works out the same steps, so no position is sent during a visit; `move` of who is at it is
ignored. `visit: null` is the end. Who joins later is told of every visit that goes on.

To wash in a room with doors and not the one of the entrance, the room must be empty. While somebody else is in it, `elapsedMs` is `null`: their browser walks
them out without taking orders, and after 10 seconds the room takes out whoever is left with a `player-moved` that includes themselves. From the
request to the end no step into that room is accepted, and `home-save` answers `seated`. `cancel` only works while waiting. `finish` during the
main part goes to what comes after it and gives the need back by the share that was done; at any other moment it is ignored until the end. The room counts the time with its
own clock (`bathing.ts`, kept with the socket) and looks at it with each message of anybody there. The end of the connection ends the visit.

If the furniture cannot be read, the flat is empty for the room: the owner can walk, but not sit down or save. Without a
database key it has the starter furniture.

## Reconnection

The client reconnects after unexpected closes with a delay of 1, 2, 4, then 8 seconds (capped at 8).
It sets status `reconnecting`, clears the roster, and retries. These closes stop the loop and set an
error status:

| Close code | Meaning           | Client behavior                                      |
| ---------- | ----------------- | ---------------------------------------------------- |
| `4001`     | Protocol mismatch | Set `error` / `protocol-mismatch`; do not reconnect. |
| `4004`     | Room full         | Set `error` / `room-full`; do not reconnect.         |

A manual client close sets status `offline`, clears the roster, and clears reconnect timers. An
unexpected close stops the ping timer before the reconnect attempt is scheduled.

## Error and close codes

| Code                  | Channel | Meaning                                                                                                                             |
| --------------------- | ------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `invalid-session`     | Error   | The socket attachment is missing or malformed; close `4000`.                                                                        |
| `invalid-json`        | Error   | The text frame is not valid JSON.                                                                                                   |
| `invalid-message`     | Error   | Schema validation failed, the frame is binary, or it exceeds 8 KiB.                                                                 |
| `join-required`       | Error   | A non-join message arrived before a successful join.                                                                                |
| `already-joined`      | Error   | A second join arrived on the same socket.                                                                                           |
| `protocol-mismatch`   | Error   | Join version does not equal `PROTOCOL_VERSION`; close `4001`.                                                                       |
| `room-full`           | Error   | The room reached 10 joined players; close `4004`.                                                                                   |
| `rate-limited`        | Error   | Chat arrived inside the 750 ms cooldown.                                                                                            |
| `invalid-action`      | Error   | The action id passed the schema but is missing from the action catalog (defensive). Unknown enum values fail as `invalid-message`.  |
| `action-rate-limited` | Error   | A sit or non-stand action arrived inside its 500 ms/250 ms interval; `stand` is exempt.                                             |
| `invalid-object`      | Error   | The object or seat does not exist in the catalog.                                                                                   |
| `seat-occupied`       | Error   | Another seated player already holds that seat.                                                                                      |
| `already-seated`      | Error   | A sit request arrived while the player already holds a seat.                                                                        |
| `not-seated`          | Error   | A stand request arrived without a held seat.                                                                                        |
| `too-far`             | Error   | The player is more than 2.5 units from the seat or contact.                                                                         |
| `action-busy`         | Error   | The player is in a bed, and only the `stand` release and chat are accepted; or in the bathroom (TASK-091).                          |
| `order-not-found`     | Error   | Eat/Drink without an order id, or the order is not the caller's or not of that kind.                                                |
| `order-consumed`      | Error   | The order was already eaten or drunk.                                                                                               |
| `order-expired`       | Error   | The order is older than the ten-minute hold window.                                                                                 |
| `needs-unavailable`   | Error   | The room has no needs store, the saved row did not load, or the consume call failed or timed out (rarely after the order was used). |
| `delivery-refused`    | Error   | `home-delivery-open` from far away, by somebody else, too soon, or with nobody waiting (TASK-082).                                  |
| `assembly-refused`    | Error   | `home-assembly` start from far away, seated, too soon, or for something that is not a box at home (TASK-084).                       |
| `bathroom-refused`    | Error   | `bathroom` start for a piece that cannot be used, from far away, seated or too soon (TASK-091).                                     |
| `bathroom-in-use`     | Error   | Somebody is at that piece, or in the room that would have to be closed (TASK-091).                                                  |
| `shop-too-far`        | Error   | `shop-exit` arrived while the player was farther than the shop counter's interaction radius (3.2 units).                            |
| `invalid-shop`        | Error   | `shop-exit` named a known shop id that is not in the room's world (for example any shop id in the plaza).                           |
| `1011`                | Close   | Unexpected socket error; the room closes with “Socket error”.                                                                       |
| `1000`                | Close   | Normal client close.                                                                                                                |

The room does not send a stack trace or internal detail in a protocol error.

## Current client behavior

- WebSocket base URL: `VITE_GAME_SERVER_URL`, trimmed; in Vite dev, falls back to
  `ws://localhost:8788`. In production there is no fallback, so an unset URL disables multiplayer.
- `VITE_MULTIPLAYER=off` also disables the client even when a URL exists.
- Room ID: `<map>:001` for the current map (`plaza` or `mall`, from `roomIdForMap`). The client sends the destination `entry` on join and adopts the server-chosen spawn from `welcome`.
- Profile edits are debounced by 350 ms; a rejected name is sanitized client-side, then validated
  again by the server.
- The client parses every server payload with `parseServerMessage`; malformed messages are dropped.
- The client sends movement only while joined and skips a send if `bufferedAmount` exceeds 64 KiB.
- The prototype API endpoints are not used by the web client.

## Verification

```sh
npx pnpm --filter @the-simsis/validation test
npx pnpm --filter @the-simsis/game-server typecheck
npx pnpm --filter @the-simsis/game-server build
```

The validation suite covers valid `'remy'`/`'kate'` joins and profiles, the missing-field default to
`'remy'`, invalid values (`'other'`, `null`, `0`, objects), strict unknown-key rejection, and the
server messages that carry appearance. It also covers action/player-action acceptance, action enum and
seat-index bounds, unknown keys, and `at` positivity. The container smoke covers sit/stand
broadcasts, occupied seats, two seats on one bench, disconnect-free seats, seated collision, and the
action rate limit.

Then inspect:

- [`packages/game-types/src/index.ts`](../../packages/game-types/src/index.ts) for the contract.
- [`packages/validation/src/index.ts`](../../packages/validation/src/index.ts) for the schemas.
- [`apps/game-server/src/index.ts`](../../apps/game-server/src/index.ts) for routing and origin policy.
- [`apps/game-server/src/rooms/PlazaRoom.ts`](../../apps/game-server/src/rooms/PlazaRoom.ts) for
  admission, limits, movement, chat, and close codes. The home it simulates is in `homeSession.ts` and the burst limits in
  `tokenBucket.ts`, beside it.
- [`apps/web/src/net/roomClient.ts`](../../apps/web/src/net/roomClient.ts) for the connection of the client, and
  [`serverMessages.ts`](../../apps/web/src/net/serverMessages.ts) for what each message does to the game.

For an end-to-end check, use the container smoke job:

```sh
podman compose --profile test run --rm smoke
```

The smoke probes emote broadcast/cooldown, sit broadcast, seat-occupied rejection, stand broadcast,
and the seated-player collision rejection, in addition to web/API/game-server health and room join.

## Related sources

- [Architecture handbook](../LIFE_SIMULATOR_AI_ARCHITECTURE.md) — server authority, Durable Objects,
  and the instance model.
- [Architecture](architecture.md) — trust boundaries and data flow.
- [Persistence](persistence.md) — why no room state is persisted.
- [Testing](testing.md) — protocol tests, smoke, and manual checks.
- [`game-types`](../../packages/game-types/src/index.ts) and
  [`validation`](../../packages/validation/src/index.ts) — the canonical contract and schemas.
