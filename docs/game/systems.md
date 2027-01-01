# 04 — Systems

> **Status:** living
> **Owner:** game-design
> **Last reviewed:** 2026-12-29
> **Source of truth:** `packages/game-config/src/gameplay.ts`, `packages/game-config/src/palette.ts`, `packages/game-config/src/interactables.ts`, `apps/web/src/game/settings/GraphicsConfig.ts`, `packages/game-config/src/needs.ts`
> **Related spec:** `docs/specs/TASK-001-completion.md`, `docs/specs/TASK-003-visual-upgrade.md`, `docs/specs/TASK-003-character-selection.md`, `docs/specs/TASK-004-documentation-system.md`, `docs/specs/TASK-009-interaction-system.md`, `docs/specs/TASK-011-remote-emotes-and-action-motion.md`, `docs/specs/TASK-041-life-sim-realism.md`, `docs/specs/TASK-055-needs-system.md`
> **Related code:** `apps/game-server/src/rooms/PlazaRoom.ts`, `apps/web/src/net/roomClient.ts`, `apps/web/src/game/interactions/actionExecutor.ts`, `apps/web/src/game/scene/Characters.tsx`

> **Player question:** What can I actually do today, and what is only a mock?

> **In this build:** You can walk, zoom, see the room roster, chat with the players in the same room, and
> reconnect after a dropped socket. You can choose a man or a woman, tint five color groups, and select
> Low, Medium, High, or Ultra graphics. Right-clicking a bench opens an action menu; you can sit on any of
> its three seats, stand up, and talk while sitting. All solid props block movement, and chat messages
> appear as speech bubbles over their authors. Missions, shop purchases, home editing, map travel,
> currency, and mission rewards are fixtures.

## The loop you can actually play

1. Open the web app. The plaza renders immediately, even if the room server is offline.
2. Move with WASD or the arrow keys. The camera follows; the wheel and the zoom stack change zoom.
3. Open the avatar panel, choose Man or Woman, adjust the five color controls, change your name, and
   save. The 3D character, name tag, and room profile update.
4. Open the settings panel and choose a graphics tier. The renderer reconfigure without a page
   reload; the choice persists in local storage.
5. When the room server is available, join `plaza:001`. Other players appear with their own names,
   presets, colors, and movement.
6. Send a chat message. The room broadcasts it to every joined player; the sender does not append a
   local copy when the server accepts it.
7. Open the fixture panels to inspect the intended UI. They do not spend, unlock, travel, or persist.

## Limits and cadence

These values are shared by the browser, the validation package, and the Durable Object. The values in
code win if this table drifts.

| Limit or cadence                 | Value                                           | Where it is enforced                       |
| -------------------------------- | ----------------------------------------------- | ------------------------------------------ |
| Player speed (walk)              | `3.4` world units per second                    | Client prediction and server clamp         |
| Player speed (run)               | `5.8` world units per second                    | Client click-to-move and server clamp      |
| Client movement snapshots        | About 10 per second                             | `Characters.tsx` network clock             |
| Move-message rate                | `25` per second (token bucket)                  | Durable Object                             |
| Movement time budget per message | At most `0.5` seconds                           | Durable Object `moveBudgetSeconds`         |
| Room player capacity             | `10` players                                    | Durable Object admission                   |
| Pending sockets per room         | `5`                                             | Durable Object connection guard            |
| Total sockets per room           | `20`                                            | Durable Object connection guard            |
| Wire message cap                 | `8 KiB` of UTF-8 bytes                          | Durable Object before JSON parsing         |
| Chat length                      | `200` characters                                | Validation schema and composer `maxLength` |
| Chat cooldown                    | `750` milliseconds                              | Durable Object                             |
| Display name                     | `2–20` characters                               | Validation schema and avatar panel         |
| Ping interval                    | `5` seconds                                     | Browser room client                        |
| Reconnect backoff                | `1`, `2`, `4`, then `8` seconds                 | Browser room client                        |
| Remote avatars rendered          | At most `9`                                     | Client (`ROOM_LIMITS.maxPlayers - 1`)      |
| Selectable avatar options        | `33`                                            | Palette/character config and Avatar panel  |
| Bench seats                      | `3` per bench                                   | Shared interactable catalog                |
| Seat contact distance            | `0.34` (bench half-depth + measured shin)       | Catalog; small adjacent contact search     |
| Sit action range (server)        | `2.5` units to seat or contact                  | Durable Object action validation           |
| Talk overlay                     | `3` seconds                                     | Client character overlay                   |
| Action interval                  | `250` ms general, `500` ms sit; stand exempt    | Durable Object `lastActionAt`              |
| Speech bubble                    | `5` s visible + `0.2` s fade                    | Client store and bubble component          |
| Seated blocking                  | body `0.28`; legs `0.56` forward, radius `0.18` | Server move check and client prediction    |

The room is event-driven. It does not run a continuous simulation loop; it validates a message when
it arrives. Movement is therefore “time-authoritative”: rapid messages cannot spend more distance
than the time that actually elapsed, and a client returning after a long pause cannot teleport.

## Server authority

The server is the authority for the parts that matter to other players and to fairness. The client
may predict and interpolate visually, but it cannot decide the accepted state.

| Decision                        | Browser role                                               | Server role                                                                                     |
| ------------------------------- | ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Spawn position                  | Displays the welcome state                                 | Chooses a point near `PLAYER_START`, spaced around a small circle.                              |
| Movement                        | Predicts locally for responsiveness                        | Clamps to the elapsed-time budget at `PLAYER_SPEED` or `RUN_SPEED`, then applies collision.     |
| Pathfinding (click-to-move)     | Computes an A* path around static colliders                | Does not compute or store paths; validates each step with collision and speed checks.           |
| World bounds and blockers       | Shares the same functions for prediction                   | Re-applies `moveWithCollision` before broadcasting.                                             |
| Name and appearance             | Sends the draft on join/profile                            | Validates name, the `remy`/`kate` enum, and the eight palette indexes.                          |
| Character animation             | Derives Idle/Walk/Run from motion and speed                | No locomotion message; derives nothing on the server.                                           |
| Wave emote                      | Sends `emote` on button press; plays the server echo       | Validates enum, enforces 2 s cooldown, stamps author/time, broadcasts.                          |
| Object actions                  | Sends `action` after the approach walk; predicts the pose  | Validates action, object, seat, occupancy, and distance; owns seat occupancy and movement lock. |
| Graphics quality                | Persists a local tier and adapter; configures the renderer | No server involvement; neither setting enters a room payload.                                   |
| Control mode                    | Persists click vs. keyboard; drives canvas click handling  | No server involvement; the `running` flag is validated only as a speed hint.                    |
| Room admission                  | Requests to join                                           | Enforces protocol version, one join per socket, and the 10-player cap.                          |
| Chat                            | Shows the composer and received messages                   | Enforces the 750 ms cooldown and sets the author from server state.                             |
| Presence                        | Renders the roster and name tags                           | Emits welcome, joined, left, profile, and movement broadcasts.                                  |
| Economy, inventory, and rewards | None today                                                 | Not implemented. Fixtures never reach the server.                                               |

The server stamps the chat author from the joined player state, so a client cannot spoof another
player's name in a message. It drops movement messages above the token-bucket rate without closing
the socket.

`characterModel` is a closed enum. It travels inside the existing appearance object on join,
profile, welcome, player-joined, and player-profile. Legacy payloads that omit it default to `remy` (the man) in
the shared schema. There is no new message type, no protocol version bump, and no server source
change; the existing Durable Object stores and broadcasts the parsed appearance.

## Pathfinding

When click-to-move is active, the client computes a path around static colliders using a static 2D
nav-grid and A\* search. The grid is built once at module load from the canonical collider list and
`PLAYER_RADIUS` at 0.5 m resolution (54 × 54 = 2,916 cells covering the 27 × 27 unit plaza).

The pathfinder is a pure module in
[`pathfinding.ts`](../../packages/game-config/src/pathfinding.ts) with no React, Three.js, or DOM
imports. It is unit-testable in Node and runs in well under 5 ms worst-case (p95 ≈ 0.4 ms on the
development host).

**How it works:**

1. The click target is converted to a grid cell. If the target is inside a collider,
   `snapToNearestReachable` finds the nearest walkable cell within a 5-unit radius.
2. A\* search with an octile heuristic and 8-directional neighbors (corner cutting disabled) finds
   the optimal grid path. A single-pass line-of-sight simplification reduces waypoints to corners.
3. The follower advances along waypoints each frame, using `moveWithCollision` as a safety net.
4. Re-pathing is triggered when the target changes, when the avatar is pushed off course
   (displacement > 0.1 units or path deviation > 0.5 units), or when a new click arrives. Re-pathing
   is capped at once per 250 ms to prevent thrashing.

The server does not compute or store paths. It validates each movement step with `clampMoveStep` and
`moveWithCollision` exactly as before. If the server rejects a step, the client logs a warning and
stops the follower.

> **In this build:** The pathfinder handles static colliders only. A seated player is a dynamic
> obstacle handled outside A\*, so the follower can stall behind a seated character instead of routing
> around one. Walking players still pass through each other.

## Interaction system

The interaction system has four layers:

| Layer            | Implementation                                                                                                                                                                                                                  |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Object catalog   | [`interactables.ts`](../../packages/game-config/src/interactables.ts) declares object ids, positions, rotations, actions, seats, click radius, and contact points. It is pure and shared by the browser and the Durable Object. |
| Click detection  | `SceneInput` sends the left click to the walk and the right one, or a held finger, to `sceneTarget.ts`, which says what is under the pointer (TASK-087).                                                                        |
| Action menu      | [`ActionMenu.tsx`](../../apps/web/src/ui/hud/ActionMenu.tsx) renders a radial glass popover with lucide icons, hover/focus tooltips, backdrop/Escape dismissal, and focus on the first action.                                  |
| Action execution | [`actionExecutor.ts`](../../apps/web/src/game/interactions/actionExecutor.ts) picks a free seat, walks to the approach, locks the character, sends `action`, and recovers from server rejections.                               |

The three benches at `(0.2, 7.7)`, `(7.6, 1.9)`, and `(-4.9, 6.5)` each have three seats with local
offsets `[-0.4, 0, 0]`, `[0, 0, 0]`, and `[0.4, 0, 0]`. A seated character faces the bench's local
`+Z`. The catalog resolves each seat into a world seat point, character rotation, and walkable
contact point. Each seat also declares its surface height and Hip clearance, and each
object/action pair declares the approach rule, contact distance, and maximum settle distance. Bench-2
sits beside a flower bed, so its contact search is a small adjacent set; a fully blocked front fails
the action instead of searching outward. The client and server use the same result.

**Declarative action profiles:** `packages/game-config/src/actions.ts` describes each action as data.
`anchored` (sit) declares its release action, occupancy, movement lock, scripted-segment collision
exemption, server distance, rate limit, Wave guard, clip roles, and measured enter/exit phase
windows. `release` (stand) declares its self-limiting rate and guard. `overlay` (talk, Wave, reserved
gestures) declares its idle/occupied clips, duration, rate, and guard. The renderer and the room read
these modes instead of branching on a furniture id, so a new chair reuses the pattern through catalog
and clip registration only.

**Seat lifecycle:**

1. The client picks the nearest free seat using the latest `player-action` broadcasts. The server
   revalidates occupancy from the socket attachments.
2. The avatar walks to the catalog contact point (object front face + measured shin depth, about
   `0.34` from the seat centre) with the existing A\* follower. The clip starts only after the
   follower has stopped within `0.05` of the contact; the client sets the local seat flag, plays
   SitDown, and sends `{ type: 'action', actionId: 'sit' }`. XZ holds through source `1.8 s`, moves at
   most the tiny contact-to-seat distance during `1.8–2.9 s`, and holds the seat afterwards.
3. The server checks the action profile, object, seat index, occupancy, distance (`2.5` units to the
   seat or contact), and the per-socket action interval (250 ms general, 500 ms sit; stand is
   exempt), stores the seat and its anchored action id on the socket attachment, moves the
   authoritative player state to the seat, and broadcasts `player-action`. Too-fast non-stand actions
   get `action-rate-limited` and are not applied.
4. While seated, movement messages are ignored. Any movement input or click sends `stand`; the server
   clears the seat, moves the player to the catalog contact point, and broadcasts the stand action
   immediately. The client finishes StandUp visually, taking the small contact step only during
   source `1.2–2.4 s`, and applies queued walking or running after the visible end.
5. Disconnecting while seated removes the attachment, which frees the seat and the dynamic obstacle.

**Animation state:** Idle/Walk/Run remain locomotion. SitDown is a one-shot enter, Sitting is a loop,
StandUp is a one-shot exit, and Talking/SittingTalking are three-second chat overlays. The seated talk
variant implements the upper-body talk-plus-sit requirement without a bone mask. Wave is a separate
one-shot: a trigger stays eligible for `500 ms` after the client observes it, waits through a brief
overlay/clip/LOD block, expires rather than replaying on a later mount, and stops when an object or
talk overlay takes the body. Chat received during a remote object transition shows its bubble and
waits, then plays only the remaining fresh Talk time. Remote seated players resume their configured
loop on remount instead of replaying an enter or exit clip.

**Speech bubbles:** Chat is already networked, so every client derives both the talk overlay and the
speech bubble from the same `chat` broadcast. Bubbles are stored per player, capped at two, fade in
over 200 ms, hold for five seconds, fade out over 200 ms, and render through drei `Html` above the
character. The bubble is `aria-hidden` because the chat log is the accessible transcript.

## Collision system for solid props

`isWalkable` is still the single collision predicate. The shared `COLLIDERS` list now covers every
solid plaza prop:

| Prop group       | Representation                                                                          |
| ---------------- | --------------------------------------------------------------------------------------- |
| Buildings        | Existing axis-aligned rectangles (café, residence, house, playground) and the fountain. |
| Benches (3)      | 2.0 × 0.5 footprints rotated into axis-aligned boxes.                                   |
| Street lamps (4) | 0.6 × 0.6 bases.                                                                        |
| Flower beds (4)  | 2.48 × 2.48 boxes from the 1.24 radius.                                                 |
| Café furniture   | One box per table plus its three solid chairs.                                          |
| Menu board       | Rotated 0.35 rad and expanded to its axis-aligned box.                                  |
| Bushes (7)       | 0.45–0.65 radius boxes.                                                                 |

Movement, click-to-move, and the A\* grid all read the same list, so a new prop needs its collider in
the same change. Trees are outside the walkable bounds and grass tufts are decorative. A seated
player does not run `moveWithCollision`; standing up uses the catalog's contact point.

**Seated players as dynamic obstacles:** the room derives every seated position from socket
attachments on each move. A walking player's step is rejected when its segment would enter a seated
player's body/leg circles; the previous position is kept and the overlapping step is not
broadcast. The client applies the same check in its prediction. Walking players may still pass
through each other.

## Maps, portals and shops (TASK-040 slice 40B)

- **Map switch.** `useWorldStore` holds the current `mapId`, the entry spawn and a `generation`
  counter. Travelling covers the screen (`travelThroughPortal`), resets the boot store so the loading
  view and preload run for the new map, unmounts and remounts the room connection (a new socket to
  `<map>:001` with the entry), and uncovers the screen once the plaza view is ready (`finishTravel`).
- **Per-map rules.** Movement bounds, colliders, the nav grid (`createNavGrid(world, { bodyAware })` per world; the mall's is body-aware, see
  `rendering-performance.md`) and
  NPCs come from the active world definition; each map owns its seats and interactables (the plaza benches and the mall seating); the server only accepts a seat on the map that owns it.
- **Place targets.** Portals and shop counters are "world targets" (`getWorldTargetAt`). A right click stores a
  pending place; the avatar walks the nearest reachable approach point and `completePendingPlace`
  fires the travel or opens the dialog when it arrives. Any other click, key press or mode switch
  cancels the pending place.
- **Shop dialog.** While it is open (or a travel is running) world input is blocked. Leave sends
  `shop-exit`; the server validates distance and teleports (see [networking](../technical/networking.md)).
  If no answer comes within 2.5 s the client falls back to placing the avatar at the exit anchor
  locally, and the next move message reconciles.
- **Maps.** `MAP_IDS` is `plaza`, `mall` (ground floor), `mall1` (first floor), `street` and `house` (TASK-073); the escalator
  portals switch between the floors the same way the gate switches between the plaza and the mall.

## Cafés and drinks (TASK-041)

- Two cafés, **Mercat** (ground floor) and **Terraza** (first floor), sell eight drinks: espresso 1.60 €,
  cortado 1.80 €, latte 2.60 €, cappuccino 2.80 €, iced coffee 2.90 €, matcha 4.50 €, hot chocolate 3.20 € and
  orange juice 3.80 €. The database seed is the price authority; the client list is display copy (a test fails on
  drift).
- Right-click a café counter, walk there, pick a drink and pay. The server debits the wallet with the
  `order_drink` RPC (idempotency key per attempt, price guard); a refusal changes nothing and shows a
  localized message.
- A bought drink is held in the avatar's hand for up to ten minutes (a cup, a glass or a paper cup by
  drink, with the forearm level so nothing spills; a salad bowl takes both hands), including while seated at a terrace table, then it is gone. TASK-055 made it drinkable:
  see "Needs" below. A drink is a consumable receipt, not an owned item.
- The café dialog also has a Food tab (TASK-055): sandwich 5.90 €, croissant 1.80 € and salad 9.50 €,
  bought through `order_food` with the same guards. You can hold one item at a time.
- Signing out clears the held item.

## Needs (TASK-055)

> **In this build:** signed-in players have five private needs: Hunger, Thirst, Energy, Bladder and Hygiene. Each
> runs from 100 (full) to 0 and starts at 100. There is no penalty for an empty bar yet.

| Need    | Drains fully in    | Restored by                                                            |
| ------- | ------------------ | ---------------------------------------------------------------------- |
| Hunger  | 90 active minutes  | Eating café food: +35. What you [cook](#cooking-task-087): +35 to +65. |
| Thirst  | 60 active minutes  | Drinking a café drink: +40.                                            |
| Energy  | 120 active minutes | Sitting: about +6 a minute. Sleeping in a bed: about +24 a minute.     |
| Bladder | 75 active minutes  | [The toilet](#the-bathroom-task-091): all of it.                       |
| Hygiene | 150 active minutes | [A shower or a bath](#the-bathroom-task-091): all of it.               |

- **Active time only.** Bars drain only while you are connected. Logging off, reloading or a
  dropped connection pauses them; you come back to the same values. Travelling between the plaza
  and the mall never resets them.
- **Sit.** Any seat counts. Recovery stops when you stand, leave or disconnect.
- **Sleep.** In any bed of a home and in the three beds of the Casa Lumbre showroom (mall first floor). At home your character takes
  the pyjama from under the pillow, undresses, puts it on, opens the blanket, lies down and covers up. In the showroom, a public
  place, only the shoes come off. Energy comes back while they lie covered, not while they change. **Wake up**, or moving, does it all
  the other way round, and you can walk again once they are dressed. Before they lie down the button is **Stay up**: they
  finish what is in their hands and dress again. One sleeper per bed, also in the double one; a taken bed says so in the menu.
- **The pyjama** is the same for everybody, free, and not an item: it is not in the shop or the inventory and does not change what you
  wear. Hats, glasses and bags come off too. The bedroom is not closed, and the veil covers the body while it is bare.
- **Eat and Drink.** Buy at a café, then press the Eat or Drink button while holding the item. The
  server checks that the order is yours, unused and less than ten minutes old, uses it up exactly
  once, and then restores the need. The item stays in your hands until the last bite.
- **Bites and sips.** Each item takes its own time: croissant 2 bites, sandwich 5, salad 8; espresso 2
  sips, cortado 3, cappuccino and orange juice 4, the other drinks 5. The item gets smaller each time.
  You can walk meanwhile, but not wave.
- **At a café table.** While you hold an item, a chair at a café table also offers **Eat at the table**
  (or **Drink at the table**). Your character puts the dish down, sits, and eats: fork and knife for
  the sandwich, a fork for the salad, hands for the croissant. The order is used up only once you are
  seated. Standing up, travelling to another map or losing the connection ends the meal; the need was
  already restored in full. Other players see an empty plate until you start to eat.
- **Privacy.** Only you see your bars. Other players see you sit, change for bed, sleep, get up, bring the
  food or cup to your mouth and, behind the mosaic, use the bathroom.
- **Server authority.** The room server owns the values. The browser only smooths the bars between
  updates and never sends a value or an amount. If the server cannot reach the database, the bars
  say "unavailable" and the rest of the game keeps working.
- Exact numbers live in [`needs.ts`](../../packages/game-config/src/needs.ts) and
  [`cafe.ts`](../../packages/game-config/src/cafe.ts); this table follows them.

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

| Fixture            | What it shows                                                               | What it does not do                                                         |
| ------------------ | --------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| Missions           | Three cards with progress, reward chips, and a disabled claim button.       | No progress tracking, no claim, no currency or XP change.                   |
| Shop               | Six items in three tabs, with owned badges.                                 | No prices, no purchase button, no inventory mutation.                       |
| Home               | Your address, rent and neighbours, and buttons to go in or to your street.  | Real (TASK-073), with the way into the home editor (TASK-076, TASK-077).    |
| Map                | A schematic neighborhood map, a live player dot, and disabled destinations. | No instance travel, no matchmaking, no permissions.                         |
| Notifications      | Three read-only update cards.                                               | No read state, no reward, no real event schedule.                           |
| Friends            | Demo neighbors merged with connected guests.                                | Invite is local-only; no friendship is stored or sent.                      |
| Profile / currency | Level, XP bar, account money and gems, and a prototype badge.               | Level/XP are constants; money is real game money, gems only pay promotions. |

The fixture copy may mention a later phase (for example, buying in phase 7 or travel in phase 5).
That is explanatory UI text inside a prototype, not a launch date or a commitment.

> **Future season:** Missions with rewards, a shop, an inventory, a currency ledger, home
> decoration, home visits, and instance travel are later roadmap work. They require server-side
> validation and persistence before they can become real systems.

## Economy and progression status

Money is in euros (TASK-071). A fresh account starts with 2,000 € and 0 gems, stored in `public.wallets` and
visible in the HUD. It is earned with a job and spent in the shops, the barber and the cafés, always through
server functions. Inside the code one coin is one euro cent. XP and level are still hard-coded display values in
[`gameplay.ts`](../../packages/game-config/src/gameplay.ts) and missions are display-only.

The shopping centre sells 402 items: most clothes cost between 10 and 100 €, a haircut from about 17 € and two
diamond rings more than 1,000 €.

### Jobs and pay (TASK-071)

- Six careers (hospitality, retail, construction, health, education, technology) with five positions each, from
  1,400 € to 4,200 € net a month. Some start higher and have cheap promotions; others start low, cost more and end higher.
  The numbers live in [`jobs.ts`](../../packages/game-config/src/jobs.ts) and the
  [spec](../specs/TASK-071-euro-economy-and-jobs.md#salaries) explains where they come from.
- A game month lasts 72 real hours. The character works while you play and while you are away, but one absence adds
  at most 24 hours.
- When the month is complete you receive the whole net salary, minus the rent, and a payslip.
- **Promotions are bought with gems** (TASK-072), the premium currency, from the Work panel. There is no other way: no
  amount of work promotes you. Each one moves you up one position at once, and the next payday already pays the new
  salary. A whole career costs 70 gems in hospitality, 80 in retail, 100 in construction, 140 in education, 150 in
  health and 170 in technology.
- **There is no way to get gems yet**, so today every character stays in the first position of its career.
- Switching careers returns you to the lowest position and loses the promotions you paid for. You keep the hours towards the next payslip, paid at the new
  salary.
- A new character has no job: the Work button shows a badge until you accept one.

### Your home and the rent (TASK-073)

- Every character rents a flat of 65 m² from the first day. Buildings fill up in order, five flats each, and a new one
  appears when the others are full. You never move and neither do your neighbours; a flat is only reused when its
  account is deleted.
- The rent is 890 € a game month, taken from each payslip. It is 65 m² at 13.69 €/m², the average of the cheapest
  district of Barcelona in the first half of 2026 ([source](../specs/TASK-073-starter-flats-and-rent.md#the-rent)).
- Without a job there is no payslip and no rent, so nobody comes back from a break in debt.
- See [Your street and your flat](world.md#your-street-and-your-flat-task-073).

### The home editor (TASK-076)

You can furnish the flat you rent. Everything happens on a draft: nothing is bought, sold or moved until you pay the
ticket, and discarding leaves the flat and your money as they were.

- **The grid** has a line every half metre and pieces fit every 25 cm, in quarter turns. A piece shows a green outline
  where it fits and a red one, with the reason, where it does not.
- **Blue cells** are where the character stands to use a piece, such as in front of the fridge. Nothing can stand on them.
  The doors stay free too, and you must be able to walk to every piece you can use.
- **The catalog** has 48 pieces: living room, bedroom, kitchen, appliances, bathroom and decor. Small ones, such as the
  microwave or the television, stand on furniture and move with it. Wall units, the hood and the washbasin need a wall.
- **The terrace** (TASK-086) has its own grid. A piece is whole inside or whole outside, and the arrow keys take it over the wall.
  What needs a wall behind it stays inside, and nothing can stand or hang on either side of the door. The wall is down while you move furniture, and
  up while you hold something that hangs or change the flat itself.
- **Selling** gives back 95 % of what you paid, at once. The landlord's furniture can be moved or stored, not sold.
- **Storage** keeps the pieces you take out without selling. A home holds 75 pieces, stored ones included.
- What you buy is brought by [workers](#home-delivery-task-082). The kitchen and the bathroom still cannot be used.

#### Works and finishes (TASK-077)

**Works** in the same editor changes the flat itself, on the same ticket:

- **Partitions** go up along the grid (110 € a metre) and come down (45 €), and a door costs 240 €. The outer walls and the
  short wall of the bathroom hold the building up and cannot be touched. Walls stay out of the windows, the way in
  and the door to the terrace, leave at least half a metre between them, and every room needs a door. A door goes with the wall that held it.
- **Walls:** flat paint, fine or coarse gotelé and Venetian stucco in ten colours; exposed brick, wallpaper, upholstery, tiles
  and wood.
- **Floors:** parquet, tiles, terrazzo, marble and carpet.
- A finish covers a whole room, one wall, or a rectangle of floor, and is paid by the square metre: walls are
  measured whole, doors and windows included. You see it on the flat before you apply it.
- **No ceilings** (TASK-078): what is above a flat is the floor of the neighbour. In a home with several storeys, the floor of
  each one will be the ceiling of the one below; roofs will come with the houses.
- Works give nothing back. A new wall comes painted white on both sides.

The camera always looks from the same side, so a finish never shows on the walls that face away from it, although a whole room
is painted and paid with all its walls.

### Home delivery (TASK-082)

What you buy for your flat is yours when you pay, and workers bring it. Delivery and unpacking are free.

- **At the door.** They arrive 10 seconds after the last purchase and wait for you without a limit, even if you leave the game.
  A sign over the front door shows a head with a spanner. Press it, or the button on the screen, and your character goes to
  the door, opens it and greets them.
- **On order.** Until a piece is installed its place is marked on the floor with blue tape, nobody walks over it and nobody can
  use it. While they wait you can still edit the flat: move, store or sell what is on order, or buy more for the same visit.
- **The crew** is one worker for up to 2 minutes of work, two for up to 5 and three for more.
- **The boxes.** Appliances and heavy furniture come on a hand truck, small pieces in the arms and rugs rolled on the shoulder.
  Each box is opened where the piece goes: 25 seconds for an appliance and 15 for what comes whole. Wall units go up from their box
  to the wall. You can use each piece as soon as it is ready.
- **The clock never stops.** If you leave, they go on; when you come back the work is where it should be, or finished. The
  editor opens again when they have left.
- Nothing hangs in front of the front door any more, because now it opens.
- Furniture that comes in parts is [assembled](#furniture-assembly-task-084) by them, if you pay for it, or by you.

### Furniture assembly (TASK-084)

Sofas, chairs, tables, beds, wardrobes and cabinets come dismantled, in a flat box. Appliances always come unpacked and working.

- **On the ticket** each of those pieces has a checkbox, **Assembly service**: 15 % of its price, and 10 € at least. The workers put
  together what you tick and leave the box of the rest in its place. The service is not paid back when you sell the piece.
- **Step by step.** The box opens, the parts are laid on the floor, and each one is picked up, taken to its place and fixed, in order:

  | Piece                                                                      | Steps | A worker | You        |
  | -------------------------------------------------------------------------- | ----- | -------- | ---------- |
  | Chair, armchair, desk chair, coat stand                                    | 6     | 18 s     | 45 s       |
  | Sofa, tables, desk, nightstand                                             | 8     | 24 s     | 1 min      |
  | Shelves, chest of drawers, television, kitchen, bathroom and shoe cabinets | 10    | 30 s     | 1 min 15 s |
  | Bed                                                                        | 14    | 42 s     | 1 min 45 s |
  | Wardrobe                                                                   | 20    | 1 min    | 2 min 30 s |

- **You do it** from the list of boxes, or by right-clicking one. Your character walks there and builds. Go anywhere, or press **Stop**, and
  the steps you have finished stay done: go on later from the next one. While the game is closed your work is paused.
- **Send for a worker** at any time for a box, new or half built. You pay the service then, and they do the steps that are left.
- A piece in its box cannot be used, but it can be moved, stored and sold. What you put on it waits on the floor beside it.

### The wardrobe (TASK-087)

The character is changed only at a wardrobe of your own home. Right-click it, or press the avatar card of the HUD while you are at
home: the character walks there, opens both doors and the editor appears. The doors close after it. Anywhere else the
card says to go home. Clothes are still tried on and bought in the shops.

### Cooking (TASK-087)

Right-click the fridge. It shows the recipes and what is inside.

| Recipe            | A serving | Hunger | In the fridge | Needs, besides the fridge, a kitchen cabinet and a free worktop |
| ----------------- | --------- | ------ | ------------- | --------------------------------------------------------------- |
| Ham baguette      | 1.60 €    | +35    | 2 h           |                                                                 |
| Garden salad      | 1.90 €    | +35    | 2 h           |                                                                 |
| Potato omelette   | 1.30 €    | +45    | 4 h           | Hob                                                             |
| Pasta with tomato | 1.20 €    | +50    | 4 h           | Hob                                                             |
| Grilled salmon    | 4.50 €    | +55    | 3 h           | Hob                                                             |
| Roast chicken     | 2.80 €    | +65    | 4 h           | Oven                                                            |
| Vegetable lasagna | 2.40 €    | +60    | 5 h           | Hob and oven                                                    |
| Margherita pizza  | 2.10 €    | +55    | 4 h           | Oven                                                            |

- **Pay once.** You choose 1, 2, 4, 6 or 8 servings and pay for all of them. A recipe says what furniture it misses. Furniture counts
  when it is in its place, delivered and out of its box.
- **Step by step.** The character takes the food out of the fridge and the tools out of the cabinet, cuts it slice by slice, and
  uses the hob or the oven, which light up. It takes from 32 to 67 seconds.
- **Stop whenever you like.** Walk away or press **Stop**: the finished steps stay, also after a reload, and you go on from the fridge or the
  HUD without paying again. There is one dish at a time.
- **The dish** stays on the worktop. Right-click it to have a serving, store it in the fridge, which holds 8 dishes, or throw it away.
- **It goes off** after 30 minutes on the worktop, or the hours of the table in the fridge. Only the time you are connected counts, on any
  map. Then it can only be thrown away.
- **Plates.** There are 8 clean ones. After eating, the dirty one stays where you ate; the baguette leaves none. Nobody sits to eat in front of
  one. Right-click it to **wash up** at the kitchen sink, after which the character puts it back in its cabinet, or to put it **in the
  dishwasher**, if there is one.

Exact numbers live in [`recipes.ts`](../../packages/game-config/src/recipes.ts), and which piece does what in
[`kitchen.ts`](../../packages/game-config/src/kitchen.ts).

### The bathroom (TASK-091)

Right-click a toilet, a shower or a bathtub, or use the buttons of the Home panel.

- **The toilet** is for one thing or the other, and you do not choose: one time in three your character poos. Men pee standing up; women, and
  everybody who poos, sit down. The character lifts the lid, steps around before sitting, and reaches for the flush and lid before leaving.
- **The shower and the bathtub.** Your character takes the shoes, the top and the trousers off and leaves them tidy: hanging from a coat stand
  if there is one in the bathroom, or else on a table, on the lid of the toilet, on the laundry basket or, with nothing better, on the floor. After washing they
  come out and dress again. In the shower they get wet, work up a lather and rinse it off. A bathtub, 599 € in the editor, fills while they undress.
- **The mosaic.** A soft, translucent patch of skin colour covers what is intimate all the time it has no clothes on: the hips of both characters and the
  chest of the woman. It goes with the body, and everybody who sees you sees the same.
- **The bathroom is yours meanwhile.** Whoever is inside walks out by themselves, and cannot help it; then the door closes, and nobody comes in until you
  are dressed. If you do not want to wait for them, press **Cancel**. The toilet does not close the door.
- **Without a door there is no closing it.** In a flat with the shower in the same room as the front door, everybody goes on walking about. A public bathroom with
  many showers will work the same way; the game has none yet.
- **You wait until the end.** Your character takes no orders meanwhile. **Finish** ends the washing early: Hygiene comes back by the share that is
  done, and they still get dressed. A lost connection ends it at once.
- **The editor** opens and saves only when nobody is in the bathroom.

Exact numbers live in [`bathroom.ts`](../../packages/game-config/src/bathroom.ts).

Authenticated clients can select only their own wallet, ownership, receipt and equipment rows and the
shared catalog; there is no INSERT, UPDATE or DELETE grant or policy on any of them. Money is spent
only by `SECURITY DEFINER` functions and earned only through `work_settle`, which the game server calls. `purchase_items` debits conditionally in one
transaction, is idempotent per purchase key, and refuses an expected total that no longer matches the
server prices. The browser is never authoritative for currency, inventory, ownership, rewards, or
purchases. See [Persistence](../technical/persistence.md#shop-tables-and-rpcs).

## Character animation, LOD, and graphics

The live characters use the rigged character runtime. Locomotion is derived on the client from the
existing `MotionState` and speed:

| Condition                                                  | Clip              |
| ---------------------------------------------------------- | ----------------- |
| Not moving                                                 | Idle              |
| Moving, speed below `4.2` units/s                          | Walk              |
| Moving, speed at or above `4.2` units/s for `0.25` seconds | Run               |
| Requested clip unavailable                                 | Run → Walk → Idle |

Crossfades last `0.2` seconds. Normal walk speed is `3.4`; double-click runs at `5.8`, which triggers
Run automatically because `5.8 >= 4.2`. The Wave emote is a separate networked one-shot override;
locomotion messages are unchanged, and the movement cadence stays near 10 Hz.

The sit and talk overlays extend the same mixer:

| Trigger                           | Clip           | Loop   | Exit                                       |
| --------------------------------- | -------------- | ------ | ------------------------------------------ |
| Sit selected and approach reached | SitDown        | Once   | Sitting loop                               |
| Seated idle                       | Sitting        | Repeat | StandUp when movement or click requests it |
| Stand requested                   | StandUp        | Once   | Idle/Walk/Run                              |
| Chat while standing               | Talking        | Repeat | After 3 seconds back to locomotion         |
| Chat while seated                 | SittingTalking | Repeat | After 3 seconds back to Sitting            |

SitDown, Sitting, StandUp, Talking, and SittingTalking come from five animation-only GLBs shared by
both characters. A missing clip disables only that phase; the character still moves and the seat
occupancy logic still runs.

Non-local characters use distance LOD and a tier cap:

| Tier   | Full GLB up to | Capsule silhouette up to | Cap including local |
| ------ | -------------- | ------------------------ | ------------------- |
| Low    | Never          | Always                   | 5                   |
| Medium | 16 units       | 30 units                 | 10                  |
| High   | 18 units       | 32 units                 | 15                  |
| Ultra  | 22 units       | 40 units                 | 20                  |

The tier cap is applied nearest-first: the local player occupies one slot, and only the nearest
`cap - 1` NPC/remote candidates are drawn. Cap-excluded and distance-hidden characters do not render
guest name tags or neighbor speech bubbles. A missing character, idle, walk, or run GLB falls back to
the procedural avatar.

The Settings panel exposes Low/Medium/High/Ultra and an adapter preference (Auto, Dedicated GPU,
Integrated GPU). The tier and adapter are persisted in `the-simsis-preferences` and drive DPR,
shadow-map size, fog, anisotropy, point lights, character LOD/cap, and post-processing. Changing the
adapter recreates the WebGL context with the new `powerPreference` hint; the room, chat, and
appearance survive the remount. The first-load default is Low when
`navigator.hardwareConcurrency <= 4`, otherwise Medium; you can override it. The 1K HDRI is the only
environment map shipped, including on High/Ultra.

The adapter preference maps to `powerPreference`: `auto`/`discrete` → `high-performance`;
`integrated` → `low-power`. With WebGPU, a dedicated card that cannot paint on the page gives way to the integrated one. WebGL2 cannot enumerate or force a physical GPU; the preference is a
hint, and the browser or OS may ignore it. The Settings panel shows the actual detected renderer
string from `WEBGL_debug_renderer_info` when available, or a localized fallback when the extension
is masked or absent. The renderer string is informational, is not persisted, and is never sent to the
server.

The Mixamo animation status is now:

| Priority  | Animation need                     | Status                                  |
| --------- | ---------------------------------- | --------------------------------------- |
| Delivered | Idle, Walk, Run                    | Live on the player, NPCs, and remotes   |
| Delivered | Waving (networked Wave emote)      | Player and remote guests; 2 s cooldown  |
| Delivered | Sitting Down, Sitting, Standing Up | Bench action and stand-up flow          |
| Delivered | Talking; seated talking            | Chat-triggered three-second overlays    |
| Deferred  | Idle variants; cheer, clap, dance  | Catalog placeholders, no clips yet      |
| Deferred  | Swimming                           | Deferred until water interaction exists |

> **In this build:** The graphics tier and adapter are client-side quality choices. They do not
> change server authority, room capacity, movement, or the protocol. Every tier draws at most 30 frames
> per second (TASK-075). A dev-only `?debugFps=1` overlay
> shows frame rate and draw calls in development; it is not part of the production bundle.

## Presence, latency, and reconnection

- Joining produces a `welcome` with the current roster; joining also broadcasts `player-joined` to
  the other players.
- Leaving or closing the socket broadcasts `player-left` for joined players only.
- Profile edits are debounced by 350 ms on the client and broadcast as `player-profile`.
- The client pings every 5 seconds while joined; the server replies with `pong`, and the client
  displays a rounded latency when online.
- Unexpected closes trigger reconnect attempts with exponential backoff. Protocol-mismatch and
  room-full closes stop the reconnect loop and surface a status instead.
- The client sends movement only while joined, and skips the send if the socket's buffered amount is
  already above 64 KiB.

> **In this build:** Every player has a verified account, and a random server-generated ID per connection. There is no
> moderation, ban system, or persistent social graph. The room is intended for local
> prototype use, not as a public service.

## Related sources

- [`gameplay.ts`](../../packages/game-config/src/gameplay.ts) — speeds, room limits, name limits,
  chat limits, and movement budgets. Code wins.
- [`palette.ts`](../../packages/game-config/src/palette.ts) and
  [`characters.ts`](../../packages/game-config/src/characters.ts) — appearance fields, palettes, and
  the `remy`/`kate` preset union.
- [`GraphicsConfig.ts`](../../apps/web/src/game/settings/GraphicsConfig.ts) — the four tier table.
- [`world.ts`](../../packages/game-config/src/world.ts) — bounds, collider list, seated separation,
  and segment checks.
- [`pathfinding.ts`](../../packages/game-config/src/pathfinding.ts) — static nav-grid and A*
  pathfinding for click-to-move.
- [`interactables.ts`](../../packages/game-config/src/interactables.ts) — object catalog, seat poses,
  click hit testing, and the small contact search.
- [`actions.ts`](../../packages/game-config/src/actions.ts) — action definitions, clip roles, and
  labels.
- [`actionExecutor.ts`](../../apps/web/src/game/interactions/actionExecutor.ts) and
  [`localActions.ts`](../../apps/web/src/game/interactions/localActions.ts) — request flow, seat lock,
  stand-up, and error recovery.
- [`SpeechBubbles.tsx`](../../apps/web/src/game/scene/SpeechBubbles.tsx) — chat bubbles above
  characters.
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
