# TASK-056 — Navigation reliability around furniture

## 1. Title and task ID

TASK-056: click-to-move and walk-to-seat must not get stuck on furniture.

## 2. Context

Baseline sweep (deterministic copy of the shipped follower, 60 fps), walks that never finish:
plaza 124/234, mall 3160/9990, mall1 1804/8991. Every café chair failed from every start.

Root causes:

1. The contact point of a café chair lies in a 0.30 gap; the walking body is 0.44 wide, so the
   point cannot be walked to. The path ended with an unchecked segment through the furniture.
2. Re-planning needed a pushback above 0.1 units, but one 60 fps step is 0.057: a blocked walker
   never re-planned and walked in place for ever. There was no stuck detection.
3. The plaza grid was rasterised with radius 0.08 while the body is 0.44 wide, and the plaza did
   not hold turns that overlap a prop.
4. The first segment (real position to second waypoint) and the last (cell to target) were never
   checked; snapping picked the nearest cell even when it was not reachable.
5. A seated remote player blocks movement, but routes ignored seated players.

Found during in-game validation: the room applies one axis-separated step per position message, so
its copy of a walker could stop behind a corner for good and then refuse the next seat request.
The new step-back from a seat made this worse, because the room still held the contact point.

## 3. Goal

Reliable walking to every catalog seat, counter and portal on all three maps.

## 4. Functional requirements

- One shared pure navigator (`packages/game-config`) used by the client and by the tests.
- Body-clearance grid on every map (the plaza included), finer cells (0.25) so gaps from 0.69 up
  stay open. Prop corners are treated as rounded, and a diagonal step between two blocked cells is
  allowed when the body fits at the midpoint.
- Seats expose body-clear staging points (front or side); the last step is a short scripted
  segment, and standing up leaves by the same segment.
- Snap only inside the walker's connected area.
- Progress-based stuck detection: at most 3 re-plans with growing patience, then stop and show a
  localized "can't get there" message.
- Seated players are temporary blockers in route planning.
- Dev-only overlay: blocked cells of the active map, route, goal, retry count.
- The room's copy of a position stays with a walking client: on release the player is placed at the
  seat exit point, and a reported position reached by a clear line is accepted.

## 5. Non-functional requirements

No new dependency, no protocol change, no per-frame React state. The server change is limited to
the movement step and the release position. One route search per
click or re-plan.

## 6. Out of scope

Movable furniture and NPC walking: the game has neither (furniture is static per map, NPCs stand
still). Character-to-character local avoidance.

## 7. Affected modules and files

`packages/game-config/src/{navigation,pathfinding,interactables,i18n}.ts`,
`apps/web/src/game/{scene/Characters.tsx,scene/DebugPathOverlay.tsx,world/activeWorld.ts}`,
`apps/web/src/game/interactions/{actionExecutor,localActions}.ts`,
`apps/game-server/src/rooms/PlazaRoom.ts`, `packages/game-config/src/world.ts`.

## 8. Data and API contracts

New `getSeatStaging(object, seatIndex): readonly Vec2[]`, `getSeatExit(object, seatIndex)` and
`moveBodyToReported(current, target, rotation, world)`; `SeatPose` is unchanged. Wire protocol
unchanged.

## 9. Security considerations

The server keeps validating every move and seat request, with the same speed limits. A reported
position is taken directly only when the body fits there and the line to it enters no prop.

## 10. Free-tier and deployment impact

None.

## 11. Acceptance criteria (testable)

- A1: from a deterministic spread of starts on each map, every seat, counter and portal that has a
  staging point is reached, at 60 and 20 fps.
  A walk to a seat also ends close enough to take the last step and sit.
- A2: no walked position puts the body centre inside a collider outside the scripted segment.
- A3: a permanently blocked walker ends as `failed` within 5 simulated seconds.
- A4: a route goes around a seated blocker.
- A5: a gap of 0.75 is passable, a gap of 0.3 is not.
- A6: full quality gate passes.
- A7: the room's copy ends within 0.5 units of the walker on the way to and from every seat.

## 12. Test scenarios

Unit and sweep tests in `packages/game-config`; a manual run in the local stack.

## 13. Open questions and assumptions

A side step into a chair-table gap overlaps the table visually by about 1 cm; accepted.

## 14. Documentation impact

- **Documentation required:** yes
- **Reason:** new navigation behaviour.
- **Game Codex:** `docs/game/controls.md` — update.
- **Engineering Manual:** `docs/technical/navigation.md` — create; `architecture.md` index — update.
- **ADRs:** none — same stack and algorithm.
- **Templates/governance:** none.
- **Root/project docs:** none.
- **Historical records:** `docs/tasks/TASK-056.md`, this spec.
