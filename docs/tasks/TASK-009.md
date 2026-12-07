# Task: TASK-009 — Interaction System and Action Menu

**Status:** approved  
**Priority:** P1  
**Spec:** [TASK-009-interaction-system.md](../specs/TASK-009-interaction-system.md)  
**Dependencies:** TASK-007 (click-to-move), TASK-008 (pathfinding), TASK-006 (networked emotes)

---

## Summary

Implement a complete action system where environment objects advertise available actions through a modern radial menu UI. Players can interact with objects (sit on benches, talk while chatting) with animations that are networked to other players. Additionally, all interactable objects have physical collision so characters can't walk through them, and chat messages display as speech bubbles above character heads.

---

## Goals

1. **Object-action metadata system**: Each interactable object declares what actions are available
2. **Click detection**: Raycasting to detect clicks on/near interactable objects
3. **Action menu UI**: Radial menu with icons and tooltips when clicking objects
4. **Action execution**: Sit and talk animations with proper state transitions
5. **Networking**: Broadcast actions to all players, server tracks seat occupancy
6. **Extensible architecture**: Easy to add new actions and objects in the future
7. **Collision system**: Interactable objects have physical collision so characters can't walk through them
8. **Speech bubbles**: Display chat messages as speech bubbles above character heads

---

## Scope

### In Scope

- **Object-action metadata**: Registry of interactable objects with action lists
- **Click detection**: Extend `screenToWorld` to identify interactable objects
- **Radial menu UI**: Modern glassmorphic menu with icons and tooltips
- **Sit action**: Sit-down → sitting idle → stand-up transitions, seat occupation
- **Talk action**: Triggered by chat, 3-second duration, upper-body overlay
- **Collision system**: All solid props (benches, lamps, flower beds, café tables/chairs, menu board, bushes) have physical collision so characters can't walk through them
- **Speech bubbles**: Chat messages display as speech bubbles above character heads (The Sims style)
- **Networking**: `player-action` protocol, server validation, broadcast to all players
- **Seat capacity**: Multiple players can sit on the same bench (different seats)
- **Animation assets**: Prepare sit-down, sitting, stand-up, talking GLBs from Mixamo
- **Tests**: Unit tests for registry, state machine, seat logic, collision; network tests

### Out of Scope

- Complex physics (character physics, object manipulation)
- Inventory or item interactions
- Dialogue system or quests
- Multiple animation blending layers (advanced mocap)
- Actions that block movement indefinitely (player must be able to cancel)
- Server-side animation validation (trust client for cosmetic animations)
- Complex state machines (keep it simple: Idle ↔ Sit, Talk is a timed overlay)

---

## Technical Approach

### Architecture

1. **InteractableRegistry**: Global registry of all interactable objects in the scene
   - Each object has: id, type, position, rotation, actions[], seats[], bounds
   - Methods: register(), unregister(), getObjectAt(x, z), getAll()

2. **Click Detection**: Extend `ClickToMoveInput` to check for interactable objects
   - Reuse `screenToWorld` to get world-space click position
   - Check if click is within object's interaction radius
   - If yes, show action menu; if no, proceed with movement

3. **Action Menu**: Radial menu component
   - Appears near clicked object (screen-space positioning)
   - Shows action icons (lucide-react) with tooltips on hover
   - Click action → execute, click outside → close

4. **Action Executor**: Handles action logic
   - Transition animations (sit-down, stand-up)
   - Idle animations (sitting, talking)
   - Duration-based cancellation (talk = 3s)
   - Seat occupation (lock character to seat position)
   - Movement cancellation (stand up when player moves)

5. **Collision System**: Physical collision for interactable objects
   - Add collision boxes to INTERACTABLE_COLLIDERS array
   - Integrate with existing collision detection in characterMovement.ts
   - Update pathfinding grid to mark interactable cells as unwalkable
   - Disable collision for sitting characters

6. **Speech Bubbles**: Visual feedback for chat messages
   - Display speech bubble above character head when sending chat
   - Fade in (200ms), hold (5s), fade out (200ms)
   - Max 2 bubbles visible, oldest fades first
   - Networked via existing chat system

7. **Animation State Machine**: Extend `CharacterClipRole`
   - Add: `SitDown`, `Sitting`, `StandUp`, `Talking`
   - Transitions: Idle → SitDown → Sitting → StandUp → Idle
   - Talking is an upper-body overlay (can combine with sitting)

8. **Networking**: Add `player-action` protocol
   - Client sends: `{ type: 'action', actionId, objectId?, seatIndex? }`
   - Server validates: action exists, seat not occupied
   - Server broadcasts: `{ type: 'player-action', playerId, actionId, objectId?, seatIndex?, timestamp }`
   - Server tracks seat occupancy: `Map<seatKey, playerId>`
   - Clear occupancy on disconnect

### Key Design Decisions

- **Menu style**: Radial menu (good for 1-6 actions, modern UI)
- **Seat capacity**: Multiple players per bench (3 seats each)
- **Talk animation**: Upper-body only (can sit + talk)
- **Action cancellation**: Player input (movement) cancels action, duration-based actions auto-cancel
- **Networked**: All actions broadcast to other players
- **Animation assets**: Use Mixamo FBX files, convert to GLB with existing pipeline

---

## Acceptance Criteria

### Object-Action Metadata

- [ ] Each interactable object declares its available actions
- [ ] Registry tracks all interactable objects in the scene
- [ ] Click detection identifies the nearest interactable object within bounds

### Action Menu UI

- [ ] Clicking an object opens a radial menu with action icons
- [ ] Hovering an icon shows a tooltip with the action name
- [ ] Clicking an icon executes the action
- [ ] Clicking outside the menu closes it
- [ ] Menu is positioned in screen space near the object

### Sit Action

- [ ] Clicking a bench shows "Sit" action
- [ ] Performing sit plays sit-down animation, then transitions to sitting idle
- [ ] Character is locked to the seat position
- [ ] Moving (WASD or click) triggers stand-up animation and returns to idle
- [ ] Multiple players can sit on the same bench (different seats)
- [ ] Server prevents two players from sitting in the same seat

### Talk Action

- [ ] Sending a chat message triggers talk animation (upper-body)
- [ ] Animation plays for 3 seconds then auto-cancels
- [ ] Can talk while sitting (animations don't conflict)
- [ ] Other players see the talk animation (networked)

### Networking

- [ ] Actions are broadcast to all players in the room
- [ ] Server validates action exists and seat is not occupied
- [ ] Remote avatars play the correct action animations
- [ ] Seat occupancy is cleared on disconnect

### Tests

- [ ] Unit tests for `InteractableRegistry` (register, unregister, getObjectAt)
- [ ] Unit tests for action state machine (transitions, cancellations)
- [ ] Unit tests for seat occupation logic
- [ ] Integration test: click object → menu appears → perform action → animation plays
- [ ] Network test: two clients, one sits, other sees it

### Collision System

- [ ] Every solid prop has a collider in `COLLIDERS` (benches, lamps, flower beds, café tables/chairs, menu board, bushes; AABB for rotated props)
- [ ] Characters cannot walk through any solid prop (client and server)
- [ ] Pathfinding avoids all solid props
- [ ] A walking player cannot pass through a seated player (server-authoritative)
- [ ] A seated player cannot be pushed by other players
- [ ] Standing up places the player on a walkable approach point, not inside the bench box
- [ ] Disconnecting while seated frees the seat and removes the dynamic obstacle

### Speech Bubbles

- [ ] Sending a chat message displays a speech bubble above the character
- [ ] Speech bubble fades in smoothly (200ms)
- [ ] Speech bubble disappears after 5 seconds
- [ ] Speech bubble fades out smoothly (200ms)
- [ ] Multiple messages stack (max 2 visible, oldest fades first)
- [ ] Other players see speech bubbles (networked via chat)
- [ ] Speech bubbles are hidden when character is off-screen

---

## Implementation Phases

### Phase 1: Infrastructure (no animations yet)

1. Define `ActionDefinition`, `InteractableObject`, registry
2. Extend `ClickToMoveInput` to check for interactable objects
3. Build `ActionMenu` component with radial layout
4. Stub actions (menu appears but actions do nothing)

### Phase 2: Sit Action

1. Prepare assets: Export sit-down, sitting, stand-up GLBs
2. Add `SitDown`, `Sitting`, `StandUp` roles to animation state machine
3. Implement sit/stand logic with transitions
4. Lock character to seat position, prevent overlap
5. Stand up when player moves

### Phase 3: Talk Action

1. Prepare assets: Export talking GLB
2. Add `Talking` role (upper-body overlay)
3. Trigger talk animation when sending a message
4. Auto-cancel after 3 seconds

### Phase 4: Networking

1. Add `action`/`player-action` messages to protocol
2. Server validates action exists, seat not occupied
3. Broadcast action to all players
4. Play action animations for remote avatars

### Phase 5: Polish

1. Seat capacity: Multiple players per bench (different seats)
2. Menu animations: Fade in/out, scale on hover
3. Tooltips: Show action name on hover
4. i18n: Add action labels to `i18n.ts`
5. Tests: Unit tests for registry, hit testing, state machine

---

## Files to Create

### Core System

- `apps/web/src/game/interactions/InteractableRegistry.ts` — Global registry
- `apps/web/src/game/interactions/actions.ts` — Action definitions
- `apps/web/src/game/interactions/actionExecutor.ts` — Action execution logic

### UI Components

- `apps/web/src/ui/hud/ActionMenu.tsx` — Radial menu component
- `apps/web/src/ui/hud/ActionIndicator.tsx` — In-world action icon

### Animation Assets

- `apps/web/public/assets/models/animations/sit-down.glb`
- `apps/web/public/assets/models/animations/sitting.glb`
- `apps/web/public/assets/models/animations/stand-up.glb`
- `apps/web/public/assets/models/animations/talking.glb`

### Tests

- `apps/web/src/game/interactions/InteractableRegistry.test.ts`
- `apps/web/src/game/interactions/actionExecutor.test.ts`
- `apps/web/src/game/interactions/seatOccupancy.test.ts`

### Documentation

- `docs/reviews/TASK-009/evidence.md` — Implementation evidence

## Files to Modify

### Game Logic

- `apps/web/src/game/systems/localPlayer.ts` — Add `currentAction`, `seatedObject` fields
- `apps/web/src/game/systems/characterAnimation.ts` — Add `SitDown`, `Sitting`, `StandUp`, `Talking` roles
- `apps/web/src/game/scene/Characters.tsx` — Extend with action animations, remote action playback
- `apps/web/src/game/scene/StreetFurniture.tsx` — Add `actions` and `seats` metadata to benches

### UI

- `apps/web/src/ui/hud/ChatDock.tsx` — Trigger talk action when sending message
- `apps/web/src/game/GameCanvas.tsx` — Extend `ClickToMoveInput` to check for interactable objects
- `apps/web/src/styles/hud.css` — Add action menu styles

### Networking

- `apps/web/src/net/roomClient.ts` — Add `sendAction()`, handle `player-action` messages
- `apps/web/src/state/useRoomStore.ts` — Add `playerActions` map
- `apps/game-server/src/rooms/PlazaRoom.ts` — Handle `action` messages, track seat occupancy

### Shared Packages

- `packages/game-config/src/actions.ts` — Define `ActionDefinition`, `ACTIONS`
- `packages/game-config/src/i18n.ts` — Add action labels
- `packages/game-types/src/index.ts` — Add `player-action` message types
- `packages/validation/src/index.ts` — Add action message schemas

### Documentation

- `docs/game/controls.md` — Add action menu controls
- `docs/game/systems.md` — Document interaction system
- `docs/game/characters.md` — Document sit/talk animations
- `docs/game/hud.md` — Document action menu UI
- `docs/technical/architecture.md` — Add interaction registry, action executor
- `docs/technical/networking.md` — Document player-action protocol
- `docs/technical/testing.md` — Add test counts

---

## Open Questions

1. **Menu style**: Radial menu (recommended) or linear list?
   - Decision: Radial menu (modern UI, good for 1-6 actions)

2. **Seat capacity**: 3 seats per bench or 1 seat per bench for MVP?
   - Decision: 3 seats per bench (matches physical bench design)

3. **Talk animation scope**: Full-body or upper-body only?
   - Decision: Upper-body only (allows sit + talk)

4. **Action cancellation**: Auto-cancel after N seconds or wait for player input?
   - Decision: Movement cancels, duration-based actions auto-cancel (talk = 3s)

5. **Future actions**: Which gestures to prioritize?
   - Decision: Focus on sit + talk for TASK-009, defer other gestures to future tasks

---

## Technical Debt & Risks

- **Animation quality**: Mixamo animations may need cleanup (retargeting, root motion removal)
- **Seat positioning**: Requires careful tuning of seat offsets for each bench
- **Menu positioning**: Screen-space positioning may need adjustment for different camera angles
- **Network latency**: Action animations may appear delayed on remote clients
- **State synchronization**: Ensuring all clients have consistent seat occupancy state

---

## Success Metrics

- **Functionality**: Players can sit on benches, talk while chatting, see others' actions
- **UX**: Action menu is intuitive, animations are smooth, transitions are natural
- **Performance**: No frame drops during action transitions (< 16ms frame time)
- **Networking**: Actions appear on remote clients within 100ms of local execution
- **Code quality**: All tests pass, no lint errors, type-safe implementation

---

## Future Enhancements

- **More actions**: Cheer, clap, laugh, dance (use existing Mixamo assets)
- **Object interactions**: Drink at café, play on playground, look at fountain
- **Animation blending**: Smooth transitions between actions (e.g., sit → talk → stand)
- **Procedural animations**: Idle variations (looking around, stretching)
- **Emote wheel**: Quick-access menu for common actions (wave, cheer, clap)

---

## Implementation

Implemented on 2026-12-06. Summary:

- **Shared catalog** (`packages/game-config/src/actions.ts`, `interactables.ts`): pure action
  definitions and the bench/seat/approach catalog shared by client hit-testing, seat math, server
  validation, and stand-up placement.
- **Click + menu**: `ClickToMoveInput` hit-tests the click against the catalog before movement;
  a DOM `ActionMenu` renders at the click position with lucide icons and tooltips.
- **Sit/talk state machine**: walk to the seat approach point with the existing A* follower, then
  SitDown → Sitting; stand-up on movement; chat-driven Talking / SittingTalking overlays.
- **Collision**: colliders for every solid prop (3 benches, 4 lamps, 4 flower beds, 2 café tables
  with 6 chairs, menu board, 7 bushes); server-authoritative dynamic blocking against seated
  players using socket attachments; stand-up places the player on a walkable approach point.
- **Speech bubbles**: chat messages render as glassmorphic bubbles above the author's head
  (200 ms fade in, 5 s hold, 200 ms fade out, max 2 per player), local and remote.
- **Assets**: five animation-only GLBs (sit-down, sitting, stand-up, talking, sitting-talking) with
  verified rotation-track mapping for Remy and Kate. Verifier: 20 files, 11.57 MiB.
- **Networking**: additive `action` / `player-action` messages; `PROTOCOL_VERSION` stays 1; seat
  occupancy derived from socket attachments; errors for occupied seats, invalid objects, distance.

## Verification

Round 1 (initial implementation):

- `npx pnpm --filter @the-simsis/game-config test` — 6 files, 59 passed
- `npx pnpm --filter @the-simsis/validation test` — 1 file, 21 passed
- `npx pnpm --filter @the-simsis/web test` — 11 files, 112 passed
- `npx pnpm docs:check` — OK (70 docs, 561 internal links, 0 warnings)
- `npx pnpm check` — exit 0
- `node scripts/verify-assets.mjs` — 20 files, 11.57 MiB, all checks passed
- `podman compose --profile test run --rm smoke` — exit 0
- CDP browser check — action menu, sit, seated state, speech bubble, stand; 0 console errors

Round 2 (fix round):

- `npx pnpm --filter @the-simsis/game-config test` — 6 files, 62 passed
- `npx pnpm --filter @the-simsis/validation test` — 1 file, 21 passed
- `npx pnpm --filter @the-simsis/web test` — 14 files, 128 passed (211 total)
- `npx pnpm typecheck` — 6 packages successful
- `npx pnpm lint` — exit 0
- `npx pnpm format:check` — all files formatted
- `npx pnpm docs:check` — OK (70 docs, 575 internal links, 0 warnings)
- `npx pnpm check` — exit 0
- `node scripts/verify-assets.mjs` — 20 files, 11.57 MiB, all checks passed
- `podman compose --profile test run --rm smoke` — exit 0 with action rate-limit, two-seat and disconnect probes
- `npx pnpm check:browser --out docs/reviews/TASK-009` — desktop/mobile/two-tab interaction check passed

Round 3 (final fix round):

- `npx pnpm check` — exit 0; **212 tests** (game-config 63, validation 21, web 128)
- `npx pnpm docs:check` — OK (70 docs, 576 internal links, 0 warnings)
- `node scripts/verify-assets.mjs` — 20 files, 11.57 MiB, all checks passed
- `podman compose --profile test run --rm smoke` — exit 0, including immediate stand, post-stand move,
  re-sit, two-seat and action rate-limit probes
- `npx pnpm check:browser` — Talking, SitDown (observed), Sitting, StandUp, mobile Sitting, two-tab badge

## Review

**Round 1 — CHANGES_REQUESTED (2026-12-06).** Core system working (menu, sit, talk, bubbles,
networking, smoke) but blocking findings: café table colliders missed the west half (H1);
`docs/game/world.md` still claimed only buildings/fountain were colliders (H2);
`docs/technical/assets-licensing.md` stale at 15 files / 10.46 MiB and missing wave + five clips
(H3). Medium: unthrottled action broadcasts (M1), wave stacking on sit/talk (M2), missing required
state-machine/integration tests (M3), seated-circle escape exception (M4), rendering-performance
docs not updated (M5), duplicated bench transforms (M6).

**Fix round (2026-12-07).** All H/M findings addressed:

- Café table AABBs cover the full tabletop + chairs; rim/chair/west probes added.
- `world.md` and `assets-licensing.md` rewritten/updated to 20 files / 11.57 MiB.
- Action rate limit (250 ms general, 500 ms sit; `stand` exempt) with `action-rate-limited` and smoke probe.
- Wave suppressed while the action overlay owns the body; button disabled with a localized toast.
- Action state-machine reducer (8 tests), action-executor integration (2), local action blocking
  (4), committed `scripts/browser-interaction-check.mjs` + `pnpm check:browser`, smoke two-seat,
  disconnect-free-seat and rate-limit probes.
- Seated-circle rule blocks steps that move closer; outward/tangential escape allowed.
- Rendering-performance and codex cover updated; bench transforms consumed from the shared catalog.
- Low findings (bubble fade, invalid-action docs, unused exports, "no teleport" wording, overlap
  test) addressed.

**Round 2 findings fixed (2026-12-07):**

- N1: `stand` exempted from the action throttle; `sit` stays 500 ms and talk/wave/cheer/clap
  250 ms; accepted stand still updates `lastActionAt` so re-sit is throttled. Committed smoke
  covers sit → immediate stand → move → re-sit; browser probe stands 8 ms after sit with no error.
- N2: `cancelWaveForAction` stops an in-flight Wave when the action overlay takes over; browser
  assertions cover Wave → chat and Wave → sit.
- N3: `BENCH_TRANSFORMS`, `BENCH_FOOTPRINT`, `benchColliderFor`, `BENCH_COLLIDERS` live in
  `world.ts`; `COLLIDERS`, the interactable catalog, and `StreetFurniture` all derive from them;
  parity tests assert the derived boxes.
- N5: dev-only clip hooks; browser probe asserts `Talking`, `SitDown`, `Sitting`, `StandUp` and
  mobile `Sitting`.
- N4: verification block updated by the Orchestrator.

**Round 3 review — APPROVED (2026-12-07).** No Critical, High, or Medium findings remain. Reviewer
independently reproduced 212 tests, docs:check 70/576, verifier 20 files/11.57 MiB, smoke with the
immediate-stand/re-sit/rate-limit probes, and `check:browser` with clip assertions and no console
errors. Non-blocking Low notes: (1) the browser probe logs `SitDown` but does not assert it
explicitly; (2) task-record wording/counts were updated after the review; (3) the "8 ms" evidence
wording measures from the local seated badge, not the network broadcast.

## Review Checklist

- [x] Spec reviewed and approved by user
- [x] Implementation follows spec
- [x] All acceptance criteria met (round 3 independent review)
- [x] All tests pass: 212 unit/integration/network tests plus committed browser probe
- [x] No lint errors, type-safe implementation
- [x] Documentation updated; `docs:check` 70 docs / 576 links
- [x] Browser verification on desktop and mobile viewports
- [x] Network verification (two-tab seat visibility, smoke probes)
- [x] Performance: overlays are event-driven; no frame-time regression measured. The headless
      SwiftShader browser probe is not a frame-rate measurement and this remains a limitation.
- [x] Evidence documented in `docs/reviews/TASK-009/evidence.md`
