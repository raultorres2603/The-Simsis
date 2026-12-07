# TASK-011 — Remote emotes and natural, declarative action motion

## 1. Title and task ID

- **Title:** TASK-011 — Remote emotes and natural, declarative action motion
- **Task ID:** TASK-011
- **Spec path:** `docs/specs/TASK-011-remote-emotes-and-action-motion.md`
- **Status:** READY for implementation
- **Inspected state:** 2026-12-07, branch `animations-characters`, commit `8643071`. Inspected the
  TASK-006/009/010 specifications and records, TASK-010 review evidence, current room/store/rendering
  code, animation tests, asset manifest, browser and container probes, and all documentation listed
  in §14. Also inspected the retained source Hip translation tracks in the shipped `sit-down.glb`
  and `stand-up.glb`; their data is the basis for the motion windows below. `docs/tasks/TASK-011.md`
  is an untracked Orchestrator-owned record and was not edited.
- **Dependencies:** Approved TASK-006, TASK-009, and TASK-010 implementations on
  `animations-characters`.
- **Readiness:** No blocking product, architecture, cost, protocol, or security decisions. The root
  causes, trigger precedence, timing windows, numeric budgets, server timing, extensibility contract,
  file allowlist, and regression evidence are decided below.

## 2. Context

### 2.1 Verified remote-emote root causes

The network path is intact. `PlazaRoom` stamps and broadcasts `player-emote` to every joined socket,
including the author (`apps/game-server/src/rooms/PlazaRoom.ts:269-286`). `roomClient` parses the
message, checks roster membership, and calls `setPlayerEmote`
(`apps/web/src/net/roomClient.ts:278-284`). The store assigns a new monotonic revision
(`apps/web/src/state/useRoomStore.ts:112-124`). `RemoteAvatar` reads that entry and passes it to the
model (`apps/web/src/game/scene/Characters.tsx:805-813,884-894`). The reported defect is downstream
of those working steps.

The concrete rendering defects are:

1. **A trigger already present when the renderer commits is initialized as consumed.**
   `lastEmoteRevision` starts at `emote?.revision ?? 0`
   (`apps/web/src/game/scene/CharacterModel.tsx:158`). `decideWaveRevision` then rejects the incoming
   revision as not newer (`apps/web/src/game/scene/characterAnimation.ts:267-275`). Thus a Wave that
   arrives while a remote avatar or its suspended asset subtree is mounting never starts. This is the
   primary mount-time root cause. The action overlay repeats the same error with
   `createActionMachineState(action?.revision ?? 0)`
   (`apps/web/src/game/scene/CharacterActionOverlay.tsx:133`), so an initially present remote `talk`
   trigger is also swallowed.
2. **Wave suppression consumes instead of deferring.** `decideWaveRevision` returns the incoming
   revision with `start: !overlayActive` (`apps/web/src/game/scene/characterAnimation.ts:267-275`),
   and `WaveOverlay` stores that revision even when `start` is false
   (`apps/web/src/game/scene/CharacterModel.tsx:382-410`). A wave seen while sit/stand/talk owns the
   body cannot start if the overlay releases it shortly afterwards. The effect has no notification
   when the per-frame `overlayActiveRef` changes.
3. **LOD and asset readiness need an explicit lifetime, not accidental replay.** The Wave effect
   returns immediately while `active` is false or the action is unavailable
   (`apps/web/src/game/scene/CharacterModel.tsx:384-387`). Unlike the overlay-active case, this does
   not consume the revision, so the current code can instead replay an old Wave when full LOD later
   returns. `RemoteAvatar` maps cap-excluded characters to `hidden`
   (`apps/web/src/game/scene/Characters.tsx:814-821`), and `CharacterModel` passes `active` only for
   full LOD (`apps/web/src/game/scene/CharacterModel.tsx:482-499`). A single freshness rule must cover
   mount, clip loading, LOD, and overlay blocking.

The suspected idle-remote overlay flag is **not** itself the root cause: the reducer remains in
`none` for an idle, unseated remote (`apps/web/src/game/scene/actionStateMachine.ts:146-156,273-276`),
and `playbackRef.current.active` is set from `state !== 'none'`
(`apps/web/src/game/scene/CharacterActionOverlay.tsx:247`). The seated-resume branch runs only when
`input.seated` is true (`apps/web/src/game/scene/actionStateMachine.ts:185-190`). Seated characters
are intentionally overlay-active; idle remotes are not.

NPC behavior is already correctly isolated: `Npc` omits `emote`
(`apps/web/src/game/scene/Characters.tsx:337-348`), `emoteCapable` is false only when the prop is
`undefined`, and the Wave subtree is not mounted in that case
(`apps/web/src/game/scene/CharacterModel.tsx:159,275-295`). The new regression check must preserve
this guarantee rather than “fix” NPCs by giving them player emotes.

Remote talk is derived from the existing chat broadcast, not a new protocol event
(`apps/web/src/game/interactions/chatReactions.ts:10-15,27-39`). It therefore needs the same
mount/freshness correction, while its speech bubble remains independent and visible. A remote talk
received during an object transition must not replace that transition; the local path already avoids
this (`apps/web/src/game/interactions/localActions.ts:213-220`).

### 2.2 Verified sit/stand motion defect

The approach walk already uses the ordinary A* follower at walk speed
(`apps/web/src/game/interactions/actionExecutor.ts:37-68`;
`apps/web/src/game/scene/Characters.tsx:501-609`). On arrival, `beginSit` creates a transition from
the current approach position to the seat centre (`apps/web/src/game/interactions/localActions.ts:
120-148`). `CharacterActionOverlay` applies ease-in-out cubic to the **whole** transition and writes
the interpolated position on every frame (`apps/web/src/game/scene/CharacterActionOverlay.tsx:
226-245`). The visible durations are 2.9 s for sit and 2.4 s for stand
(`packages/game-config/src/actions.ts:129-140`). Stand-up similarly eases from seat to approach over
the entire 2.4 s (`apps/web/src/game/interactions/localActions.ts:179-208`). This full-duration XZ
travel is the sliding/flying reported by the user, not a pathfinding-speed problem.

Current catalog measurements, obtained through `INTERACTABLES` and `getSeatPose`, show approach-seat
distances of 0.8515–0.9618 units on benches 0/1 and 2.0799–2.4705 units on bench 2. The largest is
2.4705 units. Moving that distance over 2.4–2.9 s while the pose changes reads as an uncontrolled
slide. The fix must instead hold XZ outside a short, clip-aligned settle window.

The shipped source Hip tracks, although deliberately removed from runtime clips by
`prepareCharacterClip` (`apps/web/src/game/scene/characterAnimation.ts:128-177`), provide the timing
evidence:

| Clip    | Full source duration | Relevant source motion                                                                                        |                                   Visible phase used |
| ------- | -------------------: | ------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------: |
| SitDown |           4.433333 s | Main descent and forward settle occur approximately 1.8–2.9 s; Hip is settled by about 2.933 s                |    End at 2.9 s; XZ and vertical settle at 1.8–2.9 s |
| StandUp |           4.833333 s | Hip rises mainly 0.8–1.9 s and is near standing height by 1.867–2.0 s; forward source motion settles by 2.4 s | End at 2.4 s; vertical at 0.8–1.9 s; XZ at 1.2–2.4 s |

The existing visual Hip Y correction is sound and must be retained, but its bench constants are
hard-coded in `packages/game-config/src/world.ts:13-20` and consumed in
`apps/web/src/game/scene/CharacterModel.tsx:1,72-85`.

### 2.3 Current authority and hard-coded extension points

The server accepts `sit` at the approach, immediately stores the seat and authoritative seat-centre
position, and ignores movement until `stand` (`apps/game-server/src/rooms/PlazaRoom.ts:172-177,
313-379`). `stand` immediately releases the seat and places authoritative state at the approach
(`apps/game-server/src/rooms/PlazaRoom.ts:381-411`). Occupancy and seated dynamic obstacles are
rebuilt from socket attachments (`apps/game-server/src/rooms/PlazaRoom.ts:486-499`). TASK-011 does
not change those timings.

The following current assumptions must move into shared profiles so new anchored furniture does not
require another bespoke motion implementation:

- Bench seat height and Hip clearance: `packages/game-config/src/world.ts:13-20` and
  `CharacterModel.tsx:72-85`.
- Sit/stand visible durations: `packages/game-config/src/actions.ts:129-140`, consumed by
  `localActions.ts:1-7,141-147,200-206` and `roomClient.ts:1-10,301-340`.
- Bench approach defaults and bench-2 exception: `packages/game-config/src/interactables.ts:6-7,
54-63,105-158`.
- Local object menu accepts only `sit`: `apps/web/src/game/interactions/actionExecutor.ts:42-47`.
- Remote action mapping explicitly branches on `talk`/`stand`/`sit` and uses a five-second resume
  rule: `apps/web/src/game/scene/Characters.tsx:775-803`.
- Clip selection and seated fallback refer directly to `ACTIONS.sit`/`ACTIONS.stand`:
  `apps/web/src/game/scene/actionStateMachine.ts:64-78,129-135`.
- Standing/seated talk roles are separate constants: `packages/game-config/src/actions.ts:107-124`.
- Asset paths use a hard-coded role switch: `apps/web/src/game/scene/CharacterActionOverlay.tsx:
284-299`.
- Store occupancy and server entry/release rules branch on the literal ids `sit` and `stand`:
  `apps/web/src/state/useRoomStore.ts:126-149` and `apps/game-server/src/rooms/PlazaRoom.ts:289-427`.
- Sit/stand action throttle and Wave guard durations are literal special cases:
  `apps/game-server/src/rooms/PlazaRoom.ts:41-45,298-311` and
  `apps/web/src/game/interactions/localActions.ts:36-43`.

## 3. Goal

Make every accepted Wave and chat visibly animate the intended local or remote humanoid avatar when
it is eligible to render, without replaying stale events or blending Wave with an object/talk
overlay. Replace full-clip approach-to-seat sliding with an ordinary walk, a stationary start, a
short source-clip-aligned settle, and a strictly completed stand before queued walking/running.
Express the complete anchored-object interaction as shared declarative action and furniture profiles
so a chair, café-table seat, or swing using that pattern is catalog/clip/i18n configuration rather
than new branches in character rendering or the room. This is not an animation-authoring task, a new
interaction paradigm, a protocol extension, a physics engine, or a change to server authority.

## 4. Functional requirements

### 4.1 Remote Wave and talk trigger lifecycle

- **FR-01 — Preserve the working network path.** Do not change `emote`/`player-emote`, chat, roster
  membership checks, server timestamps, authoritative echo, cooldowns, or store revision ordering.
  The fix is client rendering and local trigger metadata only.
- **FR-02 — Record local observation time.** Add `receivedAt` to `PlayerEmoteState` and
  `PlayerActionState`, assigned by the client when the event is accepted into the store. Preserve
  server `at` solely for event ordering. Add the observation time to the corresponding render
  triggers. `receivedAt` is not serialized, broadcast, persisted, or used by the server. Store
  helpers accept an injectable observation time in tests; production uses `Date.now()`.
- **FR-03 — Fresh Wave window.** A Wave is eligible to start for **500 ms after `receivedAt`**.
  Normal warm-asset playback must start within 250 ms of the local click as measured by the two-tab
  check. The 500 ms bound covers a brief mount, clip-readiness, LOD, or overlay-release delay without
  producing a surprising Wave seconds later.
- **FR-04 — Consume on start or explicit expiry, not on temporary blockage.** Replace the current
  Wave revision decision with a pure arbitration rule evaluated against current conditions. A newer
  revision is consumed only when Wave actually starts, when it is intentionally invalid (movement
  cancels it), or when its 500 ms start deadline expires. While it is fresh but temporarily blocked
  by an unavailable clip, inactive LOD, or an active action overlay, keep it pending and re-evaluate
  without a React render. A newer Wave replaces any older pending Wave.
- **FR-05 — Frame-driven arbitration without per-frame React state.** Cache the latest trigger in a
  ref and perform pending/start/expiry checks from the existing `useFrame` path, where
  `overlayActiveRef`, `active`, movement, mixer action readiness, and time are current. React effects
  may cache props and configure actions, but must not be the only place that notices overlay release.
  No `setState`, Zustand write, or subscription is added per frame.
- **FR-06 — Correct mount behavior.** Initialize the consumed Wave revision to zero, not to the
  incoming revision. On the first observation, start a still-fresh eligible Wave; mark a stale one
  consumed without playing. An ordinary remount after the 500 ms window never replays it. The same
  rule applies to local and remote players, including revision 1 after page load.
- **FR-07 — Explicit precedence.** Object sit/stand and Talking have priority over Wave. An active
  object/talk overlay stops an in-flight Wave through the existing cancellation path. A fresh Wave
  blocked for less than 500 ms may start when the overlay releases the body; otherwise it expires.
  Wave never blends with SitDown, Sitting, StandUp, Talking, or SittingTalking. A Wave received while
  moving is dropped as today, not deferred until movement stops.
- **FR-08 — LOD behavior.** Low/hidden/cap-excluded characters do not advance a Wave mixer. A Wave
  that becomes eligible again within 500 ms may start at full LOD; otherwise it expires and cannot
  replay on a later LOD return. The full-GLB subtree remains mounted as it is today.
- **FR-09 — Remote talk mount and expiry.** Initialize action-machine revision handling so a fresh
  initially present `talk` trigger plays instead of being treated as consumed. Talk remains eligible
  for its catalog duration, **3000 ms after `receivedAt`**, and starts with elapsed time equal to the
  observation age so a delayed mount cannot extend it to a fresh three seconds. A stale Talk is
  consumed without playback and cannot replay on LOD return.
- **FR-10 — Do not interrupt an object transition for chat.** While a remote runtime has an active
  sit/stand transition, retain that object trigger and allow chat to create only the speech bubble
  and a pending Talk trigger. After the object transition completes, Talk may play only its remaining
  fresh duration. The object transition must still emit its normal completion and clear runtime
  transition state.
- **FR-11 — Resume only persistent poses.** A seated/occupied remote with no active runtime
  transition resumes its configured loop directly. A stale stand action or a recent-looking sit
  action with no active transition does not replay an enter/exit clip on remount. Remove the current
  wall-clock five-second sit resume heuristic.
- **FR-12 — NPC exclusion.** NPCs continue to omit emote/action capability. They must not load the
  Wave overlay or create/running a Wave action when any player waves.
- **FR-13 — Development-only observability.** Expose a DEV-only, keyed character debug registry for
  the committed browser probe. A lookup by character key must report LOD, current action state/clip,
  whether the relevant `AnimationAction.isRunning()`, effective weight, pending/consumed Wave
  revision, transition source time/progress, current XZ, current moving flag, and the maximum XZ step
  observed by that transition. Include local, each remote player, and NPC keys. Read refs/mixers on
  demand; do not publish debug state per frame to React and do not ship the registry in production.
  Existing local debug hooks may remain as compatibility wrappers while the probe migrates.

### 4.2 Natural approach, sit settle, and stand settle

- **FR-14 — Ordinary approach only.** `requestObjectAction` continues to force walking, not running,
  and uses the existing A* follower and `moveWithCollision`. Do not add an approach easing override,
  a second movement system, or a direct approach-to-seat assignment. Complete the final approach
  waypoint through normal walk steps; do not mark it reached 0.15 units early merely because the
  generic follower threshold fired.
- **FR-15 — Arrive before starting.** SitDown may begin only when the runtime is within **0.05 world
  units** of the resolved approach and the follower has stopped. Use a shared
  `APPROACH_ARRIVAL_TOLERANCE = 0.05`. If the follower stops farther away, do not play SitDown;
  continue the precise approach when reachable or retain the existing localized failure path when it
  is not. There is no intentional dwell: the clip starts on the next normal animation/frame update,
  bounded by one 50 ms simulation step.
- **FR-16 — Source-driven phase profile.** Replace standalone millisecond duration constants with a
  declarative phase profile per enter/exit clip. Each profile stores the measured full source
  duration, visible end source time, XZ settle source-time window, and vertical source-time window.
  Runtime timing is resolved from the loaded `THREE.AnimationClip.duration`; source seconds convert
  to normalized full-clip time by `sourceTime / clip.duration`, with the measured source duration as
  the missing-clip fallback. This keeps animation and movement on the same clamped animation clock.
- **FR-17 — Exact SitDown timing.** The SitDown profile is: full source **4.433333 s**, visible end
  **2.9 s**, XZ settle **1.8–2.9 s**, vertical settle **1.8–2.9 s**. With the shipped clip, normalized
  full-clip values are approximately: visible end **0.6541**, settle window **[0.4060, 0.6541]**. The
  settle lasts **1.1 s** at the shipped timing. Rotation may continue its existing shortest-arc
  interpolation over the visible transition; the XZ restrictions apply only to position.
- **FR-18 — SitDown XZ rule.** From SitDown start until source time 1.8 s, XZ stays at the approach
  within **0.05 units**. Only during 1.8–2.9 s does XZ ease monotonically from the actual approach to
  the catalog seat centre. Before 1.8 s it must not ease toward the seat; after 2.9 s it must equal
  the seat within 0.05 units. The visible transition then enters the configured Sitting loop.
- **FR-19 — Exact StandUp timing.** The StandUp profile is: full source **4.833333 s**, visible end
  **2.4 s**, vertical settle **0.8–1.9 s**, XZ settle **1.2–2.4 s**. With the shipped clip,
  normalized values are approximately: visible end **0.4966**, XZ window **[0.2483, 0.4966]**,
  vertical window **[0.1655, 0.3931]**. XZ settling lasts **1.2 s** at the shipped timing.
- **FR-20 — StandUp XZ rule and queued movement.** From StandUp start until source time 1.2 s, XZ
  stays at the seat within **0.05 units**. Only during 1.2–2.4 s does XZ ease monotonically to the
  catalog approach. The latest click target and running flag remain queued; `moving` remains false
  and no locomotion follower runs during the transition. Apply the queued target only after StandUp
  reaches visible end and emits completion, then begin Walk/Run on the following normal follower
  update, at most one 50 ms simulation step later.
- **FR-21 — Distance and velocity budgets.** Current-catalog total XZ travel during either settle is
  at most **2.50 world units**, covering the measured 2.4705-unit maximum. At a clamped 50 ms
  simulation step, any transition XZ delta is at most **0.17 units**; at smaller steps it is at most
  `3.4 * delta + 1e-6`. Shared profile validation rejects a catalog/profile whose settle distance
  exceeds 2.50 or whose ease-in-out-cubic peak speed exceeds `PLAYER_SPEED` (peak factor 1.5 divided
  by settle duration). Do not satisfy this by weakening the tests or hiding a final snap.
- **FR-22 — Vertical work remains visual.** Use the existing computed Hip offset, but resolve its
  target from the occupied seat profile and apply it only across the configured vertical window.
  Before that window use standing offset zero for SitDown or the full seated offset for StandUp;
  after it, hold the resulting offset. Never put this visual Y correction into the network position.
- **FR-23 — Sit cancellation.** Movement input during SitDown freezes the cancellation frame at the
  current XZ, releases the server seat, and never snaps back to approach or forward to seat. If the
  current point is inside the target furniture footprint, first follow the already defined
  current-point → approach recovery segment at normal Walk speed; this is movement, not a backward
  teleport. Apply the latest requested destination after recovery. Outside the footprint, walk to
  the requested destination directly. StandUp input remains queued and is not cancellable.
- **FR-24 — Collision exemption is narrow.** Normal walking always uses static and seated-player
  collision. Only a catalog-owned anchored settle and its sit-cancellation recovery may bypass the
  normal walker collision predicates, and only while following that interaction's exact catalog
  segment; this is the existing scripted-position behavior required by bench-2's geometry, not a new
  collision solver. World bounds and every server-side rule remain authoritative, and normal static
  and seated-player collision resumes immediately when the script/recovery ends. New profiles must
  prove that their recovery/approach endpoints are walkable. No player-versus-walking-player
  collision is introduced.
- **FR-25 — Latency budget.** The visible SitDown remains 2.9 s and StandUp remains 2.4 s, so the
  phase windows add **0 ms** relative to TASK-010's visible durations. Approach-to-clip and
  stand-completion-to-queued-movement handoffs each add at most one 50 ms simulation step. Do not add
  a timer, arbitrary stop delay, or tail playback to make the motion appear natural.

### 4.3 Declarative action and interactable profiles

- **FR-26 — Action execution metadata.** Extend `ActionDefinition` in
  `packages/game-config/src/actions.ts` so behavior is data, with these discriminated execution
  modes: `anchored` (approach → enter → occupied loop → exit), `release` (leave the current anchor),
  and `overlay` (existing cosmetic talk/Wave behavior). An anchored definition declares its network
  action id, release action id, exclusive-seat occupancy, movement lock, scripted-segment collision
  exemption, server distance, action rate limit, Wave guard duration, clip roles, and enter/exit
  phase profiles. An overlay declares its idle clip, optional occupied clip, duration, and networking
  flag. `sit`, `stand`, and `talk` are migrated without changing their wire ids.
- **FR-27 — Clip roles are catalog-derived.** Replace direct `SEATED_TALK_CLIP`/
  `STANDING_TALK_CLIP` and hard-coded clip-list mappings with `ACTIONS` data. `ACTION_CLIP_ROLES` is
  the deduplicated union of clips referenced by all action definitions. `actionClipForKind` resolves
  the trigger's action and occupied state from that data; it does not directly read `ACTIONS.sit` or
  `ACTIONS.stand`.
- **FR-28 — Per-object and per-seat geometry.** Extend the interactable catalog so each anchored
  object/action association declares the approach rule (`seat-front-walkable`), approach distance,
  interaction radius, and maximum settle distance. Each seat declares index, local XZ offset, facing
  rotation, surface height, and Hip clearance. Migrate all benches with their current geometry,
  including bench-2's 1.8-unit search start. Move `BENCH_SEAT_HEIGHT = 0.56` and
  `SEATED_HIP_CLEARANCE = 0.06` out of global character code into every bench seat's profile.
- **FR-29 — Resolved anchor contract.** `getSeatPose` and the action-plan resolver return the
  existing seat/approach positions and rotations plus action id, object id, seat index, surface
  height, Hip clearance, and resolved phase/collision rules. Local and remote transitions carry this
  resolved anchor, so standing up still has its geometry after the current occupancy flag clears.
- **FR-30 — Generic clip path registration.** Replace `CharacterModelAssets`' five separately
  switched action-path fields and `clipPath`'s role switch with a keyed
  `actionClips: Partial<Record<ActionClipRole, string>>` map on each character preset. Base
  character/idle/walk/run and Wave paths may remain named fields. `CharacterActionOverlay` resolves
  every catalog role through one shared map lookup.
- **FR-31 — Generic local execution.** The object menu accepts any catalog action whose execution
  mode is `anchored`; it no longer rejects every id except `sit`. Pending and current local occupancy
  records include the anchored action id. Starting, cancelling, completing, and releasing use the
  resolved action profile. Existing `sit`/`stand` behavior is the migrated reference case; no new
  live action id is added in TASK-011.
- **FR-32 — Generic remote execution.** Move `remoteActionTrigger` out of `Characters.tsx` into a
  pure web helper. It uses `ACTIONS[actionId]`, current occupancy, and active runtime transition to
  build the same resolved trigger for any anchored action. `Characters.tsx` only supplies store and
  runtime data; it contains no per-furniture or per-action animation branch.
- **FR-33 — Generic store occupancy.** `setPlayerAction` uses the definition's execution mode to set
  or clear occupancy rather than comparing literal `sit`/`stand`. Occupancy records include the
  original anchored action id so a subsequent Talk does not erase which profile owns the pose.
  Top-level object/seat metadata needed for a release remains available as it is today.
- **FR-34 — Generic room entry/release.** `PlazaRoom` uses shared definition metadata for anchored
  entry, release, distance, occupancy, movement lock, and rate limits. Its socket `SeatedState` also
  records the anchored action id. There must be no new `if actionId === '<furniture action>'` branch
  for a future catalog entry. Existing guest validation, attachment persistence, and disconnect
  cleanup remain in force.
- **FR-35 — Catalog validation and synthetic proof.** Add pure validation for duplicate ids/indices,
  missing action/release definitions, invalid or reversed phase windows, visible ends beyond clip
  duration, negative geometry values, unwalkable approaches, settle distance over 2.50, and peak
  settle speed over `PLAYER_SPEED`. Prove the entire resolver path with a synthetic chair catalog
  entry that reuses `sit`, its existing clips, and its existing i18n label in tests; do not add that
  fixture to the live plaza or protocol.

### 4.4 How to add a new interactable

This checklist is the required extensibility contract for a chair, café-table seat, swing, or similar
object that uses the anchored enter → occupied loop → exit pattern. “Configuration only” means the
following shared/catalog/asset files change; it does not mean bypassing asset attribution or adding
an unapproved protocol message.

1. **Reuse or declare the action id.** Reuse `sit` when it describes the action. For a genuinely new
   anchored verb, add the id once to `ACTION_IDS` in `packages/game-types/src/index.ts`; the existing
   strict Zod enum derives from it. Do not add a message type or change `PROTOCOL_VERSION`.
2. **Add the action definition.** In `packages/game-config/src/actions.ts`, declare `anchored`, the
   release id, enter/occupied/exit clip roles, measured source-duration and phase windows, occupancy,
   scripted-segment collision exemption, server distance, rate limit, and Wave guard. Measure a replaced
   clip's source Hip motion; do not copy SitDown windows blindly.
3. **Register the clips.** Add licensed animation-only entries and `clipRole`s in
   `apps/web/src/game/loaders/assetManifest.ts`, then map each role in both presets' `actionClips`.
   Add the required attribution to `THIRD_PARTY_NOTICES.md`. No new asset is part of TASK-011 itself.
4. **Add the i18n label.** Add the action's `MessageKey` and complete Spanish and English strings in
   `packages/game-config/src/i18n.ts`; Spanish remains the default.
5. **Add the object profile.** In `packages/game-config/src/interactables.ts`, declare id, type,
   transform, advertised action ids, interaction radius, approach rule/distance, and seats with local
   offsets, facing rotations, surface heights, and Hip clearances. Register its solid footprint
   through the shared world/collider source so client, server, and A* agree.
6. **Run the fixture-first check.** Copy the synthetic-chair test fixture, substitute the new
   profile, and verify action-plan resolution, both phase windows, clip lookup, localized labels,
   occupancy/release, distance/velocity guards, and walkable approaches. If the change requires an
   action-specific edit to `Characters.tsx`, `CharacterActionOverlay.tsx`, or `PlazaRoom.ts`, the
   profile contract is incomplete: stop and specify a shared helper instead of adding a bespoke
   branch.
7. **Verify the live content.** Run the shared tests, `node scripts/verify-assets.mjs`, container
   smoke, the two-tab browser check, `npx pnpm check`, and `npx pnpm docs:check`; update the exact
   current docs for the new content.

### 4.5 Server timing and regression evidence

- **FR-36 — Seat acceptance timing is unchanged.** The client sends anchored entry after the ordinary
  approach and at SitDown start. On acceptance the server immediately owns the seat, authoritative
  seat-centre position, movement lock, and dynamic obstacle, exactly as it does for `sit` today. The
  client settle does not delay or gradually update that authoritative position.
- **FR-37 — Release timing is unchanged.** On accepted release the server immediately clears
  occupancy/dynamic obstacle and places authoritative state at the approach. The client finishes
  StandUp visually before applying queued movement. No completion message is added.
- **FR-38 — Two-tab rendering regression is committed.** Extend
  `scripts/browser-interaction-check.mjs` to assert remote Wave action running with effective weight
  greater than zero, remote Talking running with effective weight greater than zero, the remote chat
  bubble, and zero Wave actions on NPCs. Measure Wave from the local button click to the remote mixer
  observation and fail above **250 ms** after assets/debug hooks are warm.
- **FR-39 — Motion regression is committed.** Extend the same browser probe to sample from before the
  approach walk through SitDown/Sitting/StandUp/locomotion. Assert approach tolerance, fixed XZ
  outside the windows, total settle travel, final positions, per-frame step budget, vertical phase,
  no early queued movement, and subsequent Walk/Run. Keep the existing immediate-stand, mobile,
  occupancy, Wave-blocking, and console-error checks.
- **FR-40 — Container smoke proves unchanged authority.** Extend
  `scripts/container-smoke.mjs` with late-join/current-roster assertions that accepted sit has already
  placed the player at seat centre and blocks movement, and accepted stand has already placed the
  player at approach and re-enabled movement. Retain every existing occupancy, collision,
  disconnect, rate-limit, and emote probe.
- **FR-41 — Update obsolete tests, do not delete their intent.** Replace full-duration interpolation
  expectations with phase-window expectations and replace “overlay consumes Wave” with
  pending/start/expiry expectations. Update factories for the richer profiles and occupancy action
  ids. Preserve and extend existing revision, missing-clip, cancellation, LOD, seat, collision,
  validation, and asset tests.
- **FR-42 — No new live content.** TASK-011 ships no new action id, furniture model, animation,
  user-facing label, protocol message, or visual asset. Synthetic furniture exists only in tests.

## 5. Non-functional requirements

- **Zero cost and no new dependencies.** Use the existing React/TypeScript/Vite/Three.js/R3F,
  Cloudflare Worker/Durable Object, Node 24, Vitest, and Chromium/CDP tooling. No provider, paid
  runner, service, trial, package, asset host, or payment card is introduced.
- **Protocol and compatibility.** `PROTOCOL_VERSION` remains 1. Client/server wire shapes and action
  ids are unchanged. New `receivedAt` and resolved anchor/timing data are client-only and derive from
  existing messages and shared catalogs.
- **Server authority and input validation.** `PlazaRoom` remains authoritative for accepted position,
  occupancy, movement lock, and room admission. All client frames still pass the existing strict
  schemas, 8 KiB cap, roster checks, rate limits, and collision. No economy, inventory, ownership,
  reward, database, or RLS surface changes.
- **Performance.** No per-frame React world state. Positions, pending triggers, transition timing,
  and debug metrics stay in refs/mutable runtimes. Do not add mixers, draw calls, materials,
  post-processing, environment maps, network messages, or continuous server work. Existing 10 Hz
  movement snapshots and compact event messages remain unchanged.
- **Determinism.** Pure trigger arbitration, profile resolution, transition sampling, catalog
  validation, and remote-trigger construction take explicit clocks/geometry. No wall-clock read is
  hidden inside a pure reducer. Identical clip/profile inputs produce identical normalized windows.
- **Reliability.** Missing clips retain the existing error-boundary behavior and use measured source
  timing for motion fallback. A missing Wave clip expires a pending Wave without breaking base
  locomotion. Late join/reconnect does not replay emotes or stale Talk. Disconnect cleanup is
  unchanged.
- **Accuracy.** Code/config/tests win over prose. Do not claim real-GPU frame-rate evidence from the
  headless SwiftShader probe. The 250 ms Wave assertion is a local functional latency regression,
  not a hosted-network guarantee.
- **Accessibility and i18n.** No HUD layout or new copy is required. Existing native controls,
  localized toast behavior, 44 px targets, textual status, live regions, and reduced-motion CSS stay
  intact. Any future catalog label follows the checklist in both locales; artifacts remain English.
- **Maintainability.** Shared action/geometry definitions live in `game-config`, shared ids in
  `game-types`, server occupancy in `PlazaRoom`, pure web trigger/transition logic outside JSX, and
  fixed asset paths in the manifest. No duplicate clip switch or action-specific remote/server
  branches.
- **Reviewability.** The diff must expose the root-cause change, phase profiles and their measured
  derivation, generic occupancy path, synthetic fixture, two-tab numeric results, transition traces,
  unchanged wire schemas, and exact command results. Existing tests may change only for the reasons
  in FR-41.

## 6. Out of scope

- New animations, furniture models, furniture instances, action types, emotes, gestures, audio,
  visual asset edits, retiming of the shipped GLBs, or changes to the approved art direction.
- Player-versus-walking-player collision, general rigid-body physics, collision-engine replacement,
  or dynamic A* replanning around walking players.
- New WebSocket message types, new wire fields, protocol version changes, persisted action history,
  Durable Object storage keys, Supabase migrations, or database/RLS changes.
- Server-authoritative animation-phase playback or a server animation clock. Server seat/position
  authority is retained; visual clip timing remains client-side.
- General bone-mask/blending architecture, root-motion restoration, arbitrary non-anchored object
  interactions, drink/use/minigame state machines, or player-vs-furniture manipulation beyond the
  existing anchored pattern.
- Changes to room admission, economy, inventory, ownership, rewards, authentication, deployment,
  CI/provider configuration, dependencies, or free-tier plans.
- Rewriting historical specs/tasks/reviews, the canonical handbook, art direction, reference assets,
  or the Orchestrator-owned `docs/tasks/TASK-011.md`.

## 7. Affected modules and files

The Implementer may create/modify **only** the files listed here and generated review evidence named
below. A required change elsewhere is a specification deviation and must return to the Orchestrator.

### New files

| Path                                                          | Purpose                                                                                                       |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `apps/web/src/game/interactions/remoteActionTriggers.ts`      | Pure, profile-driven remote trigger construction and freshness/precedence rules moved out of `Characters.tsx` |
| `apps/web/src/game/interactions/remoteActionTriggers.test.ts` | Remote Wave/Talk mount, stale, LOD, object-transition, and synthetic-action tests                             |
| `packages/game-config/src/actions.test.ts`                    | Action profile, normalized timing, guard, and synthetic-clip validation tests                                 |
| `docs/reviews/TASK-011/evidence.md`                           | Commands, numeric results, root-cause evidence, traces, limitations, and deviations                           |
| `docs/reviews/TASK-011/action-menu-desktop.png`               | Existing desktop action-menu browser evidence regenerated for this task                                       |
| `docs/reviews/TASK-011/action-menu-mobile.png`                | Existing mobile action-menu browser evidence regenerated for this task                                        |
| `docs/reviews/TASK-011/sit-transition-desktop.png`            | Sit settle-window visual evidence                                                                             |
| `docs/reviews/TASK-011/seated-desktop.png`                    | Final seated pose evidence                                                                                    |
| `docs/reviews/TASK-011/speech-bubble-desktop.png`             | Existing speech-bubble regression evidence                                                                    |
| `docs/reviews/TASK-011/two-tab-remote-seat.png`               | Existing two-tab seated regression evidence                                                                   |
| `docs/reviews/TASK-011/stand-transition-desktop.png`          | Stand settle-window visual evidence                                                                           |
| `docs/reviews/TASK-011/seated-mobile.png`                     | Final mobile seated pose evidence                                                                             |
| `docs/reviews/TASK-011/two-tab-remote-wave.png`               | Remote Wave visible in second tab                                                                             |
| `docs/reviews/TASK-011/two-tab-remote-talk.png`               | Remote Talk and bubble visible in second tab                                                                  |

### Modified files

| Path                                                    | Change                                                                                            |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `packages/game-types/src/index.ts`                      | Add client-render observation metadata only; keep all wire unions, ids, and version unchanged     |
| `packages/game-config/src/actions.ts`                   | Declarative execution modes, clips, rate/guard metadata, source phase profiles, derived clip list |
| `packages/game-config/src/interactables.ts`             | Per-action approach and per-seat visual geometry, resolved anchors, catalog validation            |
| `packages/game-config/src/interactables.test.ts`        | Rich factories, current distances, invalid profiles, synthetic-chair checklist fixture            |
| `apps/game-server/src/rooms/PlazaRoom.ts`               | Generic profile-driven anchored entry/release/rate rules; preserve authority and timing           |
| `apps/web/src/state/useRoomStore.ts`                    | `receivedAt`, generic occupancy with original action id; preserve store contract                  |
| `apps/web/src/state/useRoomStore.test.ts`               | Observation time, generic occupancy/release, ordering and cleanup regressions                     |
| `apps/web/src/net/roomClient.ts`                        | Populate observation/resolved-anchor data from shared profiles; remove direct duration imports    |
| `apps/web/src/net/runtime.ts`                           | Carry resolved anchored transition/occupancy metadata; preserve high-frequency runtime map        |
| `apps/web/src/game/interactions/actionExecutor.ts`      | Generic anchored action planning and precise approach/cancellation flow                           |
| `apps/web/src/game/interactions/actionExecutor.test.ts` | Generic plan, exact arrival, settle cancellation/recovery, queued movement updates                |
| `apps/web/src/game/interactions/localActions.ts`        | Profile-driven local entry/release and resolved anchor; remove literal durations                  |
| `apps/web/src/game/interactions/localActions.test.ts`   | Verify guard durations now come from action profiles                                              |
| `apps/web/src/game/systems/localPlayer.ts`              | Add action id and cancellation-recovery metadata to the existing mutable runtime                  |
| `apps/web/src/game/scene/Characters.tsx`                | Use pure remote trigger helper, precise final approach, recovery and per-frame debug metrics      |
| `apps/web/src/game/scene/CharacterModel.tsx`            | Fresh Wave arbitration, profile-based Hip target, keyed DEV mixer debug registry                  |
| `apps/web/src/game/scene/CharacterActionOverlay.tsx`    | Fresh action initialization, source-clock phase sampling, generic clip map, debug metrics         |
| `apps/web/src/game/scene/characterAnimation.ts`         | Pending/start/expiry Wave decision replacing consume-on-block behavior                            |
| `apps/web/src/game/scene/characterAnimation.test.ts`    | Fresh mount, pending/release/expiry, movement and NPC-independent Wave tests                      |
| `apps/web/src/game/scene/actionStateMachine.ts`         | Generic action clip resolution, Talk remaining lifetime, phase-based transitions                  |
| `apps/web/src/game/scene/actionStateMachine.test.ts`    | Replace full-duration lerp tests with fixed/settle windows, clocks, missing clips, stale Talk     |
| `apps/web/src/game/transitions.ts`                      | Resolved anchor/phase types and pure windowed XZ/vertical sampling/recovery types                 |
| `apps/web/src/game/loaders/assetManifest.ts`            | Keyed `actionClips` maps and generic role-path resolver; no asset inventory change                |
| `apps/web/src/game/loaders/assetManifest.test.ts`       | Keyed path resolution and unchanged 20-file inventory/attribution checks                          |
| `scripts/browser-interaction-check.mjs`                 | Two-tab Wave/Talk/NPC assertions and numeric approach/settle/stand regressions                    |
| `scripts/container-smoke.mjs`                           | Explicit unchanged server seat/stand timing and movement-lock probes                              |
| `docs/game/controls.md`                                 | Current approach/settle/cancel and Wave behavior                                                  |
| `docs/game/systems.md`                                  | Remote animation lifecycle and generic profile/authority behavior                                 |
| `docs/game/characters.md`                               | Fresh remote Wave/Talk and source-aligned sit/stand motion                                        |
| `docs/game/hud.md`                                      | Clarify existing Wave disabled/precedence behavior; no layout change                              |
| `docs/game/world.md`                                    | Declarative interactable/seat profiles and narrow collision exemption                             |
| `docs/game/roadmap.md`                                  | Record TASK-011 after verification; preserve future/non-goals                                     |
| `docs/technical/architecture.md`                        | Trigger lifecycle, profile ownership, phase resolver, generic occupancy and trust boundaries      |
| `docs/technical/networking.md`                          | State unchanged v1/wire contract and exact authoritative seat/release timing                      |
| `docs/technical/testing.md`                             | New/updated suites, two-tab and motion checks, actual dated counts and commands                   |
| `docs/technical/rendering-performance.md`               | Ref-only arbitration/debug metrics, LOD freshness, no added per-frame React/network work          |
| `docs/reviews/TASK-011/evidence.md`                     | Fill with actual implementation and verification evidence                                         |

### Explicitly untouched

| Path / area                                                                                                          | Reason                                                                                                                          |
| -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `packages/validation/src/**`                                                                                         | Existing schemas already derive from unchanged `ACTION_IDS`; no wire or action-id change                                        |
| `packages/game-config/src/i18n.ts` and `packages/game-config/src/world.ts`                                           | No new live label or world geometry; seat visual constants move into existing interactable profiles without editing world rules |
| `apps/game-server/src/index.ts`, `apps/api/**`                                                                       | Routing, origins, admission HTTP boundary, and API are unchanged                                                                |
| `apps/web/src/game/GameCanvas.tsx`                                                                                   | Existing ground/object click and queued stand requests already provide the required inputs                                      |
| `apps/web/src/game/interactions/actionErrors.ts`                                                                     | Existing localized rejection recovery remains valid through the revised local-actions API                                       |
| `apps/web/src/ui/**`, `apps/web/src/styles/**`                                                                       | No HUD, panel, control, copy, or style change                                                                                   |
| `apps/web/public/**`, `assets-src/**`, `THIRD_PARTY_NOTICES.md`                                                      | No visual asset, raw source, public file, or attribution change                                                                 |
| `packages/validation/**`, `supabase/**`                                                                              | No schema-validation, migration, persistence, auth, or RLS change                                                               |
| `package.json`, `pnpm-lock.yaml`, workspace dependency/config files                                                  | No dependency or script change; existing `check:browser` command is reused                                                      |
| `compose.yaml`, `Containerfile`, `.github/**`, deployment/provider config                                            | No infrastructure or deployment change                                                                                          |
| `docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md`, `docs/art-direction.md`, `docs/reference/**`                               | Canonical sources require explicit approval and are unchanged                                                                   |
| `docs/README.md`, `docs/technical/documentation.md`, `docs/templates/**`, `docs/adr/**`, `AGENTS.md`, `.opencode/**` | No new entry point, governance, template, ADR, or agent-rule change                                                             |
| `docs/technical/assets-licensing.md`                                                                                 | Verified unchanged because no asset, license, inventory, or pipeline change occurs                                              |
| `README.md`                                                                                                          | No setup, command, architecture, or product-scope change requiring root README edits                                            |
| `docs/tasks/TASK-011.md`                                                                                             | Orchestrator-owned; Implementer must not edit                                                                                   |
| Other `docs/tasks/**`, `docs/specs/**`, `docs/reviews/**`                                                            | Historical records and other-task evidence are immutable for this task                                                          |
| `docs/reviews/TASK-011/review.md`                                                                                    | Independent Reviewer-owned output, not Implementer evidence                                                                     |

## 8. Data and API contracts

### 8.1 Wire and persistence contracts are unchanged

`PROTOCOL_VERSION` remains `1`. `emote`, `player-emote`, `chat`, `action`, and `player-action` keep
their current fields and strict schemas. `ACTION_IDS`, `ActionId`, `PlayerState`, `welcome`, movement,
and error payloads are unchanged. No animation time, clip path, `receivedAt`, settle window, Hip
offset, or transition position crosses the WebSocket. There is no Durable Object storage, Supabase,
local-storage, migration, or RLS change.

The room's internal serialized `SeatedState` gains the anchored `actionId` so hibernated occupancy
can resolve its profile. This is server-internal attachment metadata, not a client API or persistent
schema. Reading an older attachment without it falls back to `sit`, the only anchored action before
TASK-011.

### 8.2 Local observation and trigger contracts

`PlayerEmoteState` and `PlayerActionState` add `receivedAt: number`. `CharacterEmoteTrigger` exposes
that value to rendering alongside `emote` and `revision`. `CharacterActionTrigger` carries:

- `actionId`, `kind`, `revision`, and `receivedAt`;
- for an anchored enter/exit, a resolved transition containing start/end XZ, start/end rotation,
  source phase profile, and anchor;
- for an occupied resume, the anchored action and anchor without an enter transition;
- for Talk, no positional transition, and the occupied state selects the catalog's occupied clip.

The anchor contains `actionId`, `objectId`, `seatIndex`, `surfaceHeight`, `hipClearance`, and the
resolved scripted-segment collision rule. Store occupancy also retains the original anchored `actionId`.
The existing field name `seated` may remain to limit churn, but its meaning is “current exclusive
anchor,” not a new network or animation type.

### 8.3 Declarative profile contract

The following is a normative shape summary, not permission to duplicate types elsewhere. Exact
TypeScript names may follow repository conventions, but every field and distinction is required:

```text
ActionDefinition
  id, label, icon, networked
  execution:
    anchored {
      releaseActionId, occupancy = exclusive-seat, movementLock = true
      collisionExemption = scripted-anchor-segment, maxServerDistance, rateLimitMs, waveGuardMs
      clips { enter, occupied, exit }
      enterPhase: ClipPhaseProfile
      exitPhase: ClipPhaseProfile
    }
    | release { rateLimitMs = 0, waveGuardMs }
    | overlay {
        idleClip, occupiedClip?, durationSeconds?, rateLimitMs, waveGuardMs
      }

ClipPhaseProfile
  sourceDurationSeconds
  visibleEndSourceSeconds
  settleWindowSourceSeconds [start, end]
  verticalWindowSourceSeconds [start, end]

InteractableObject
  id, type, position, rotation, actions, interactionRadius
  actionProfiles[actionId] {
    approachRule = seat-front-walkable
    approachDistance
    maxSettleDistance = 2.50
  }
  seats[] {
    index, offsetXZ, rotation, surfaceHeight, hipClearance
  }
```

Validation requires `0 <= settleStart < settleEnd <= visibleEnd <= sourceDuration` and the equivalent
vertical ordering (vertical may end before visible end, as StandUp does). `Sit` uses server distance
2.5, sit rate 500 ms, Wave guard 600 ms; `stand` uses release rate 0/exempt and Wave guard 5000 ms;
Talk uses 3 s, general rate 250 ms, and Wave guard 3100 ms. These preserve current behavior while
making the values declarative.

### 8.4 Timing resolution contract

For a loaded clip, let `scale = clip.duration / sourceDurationSeconds`. Visible duration and window
boundaries in seconds are the configured source values multiplied by `scale`. Normalized full-clip
markers are the configured source values divided by `sourceDurationSeconds`. If the clip is missing,
`scale = 1` so the positional fallback still completes.

For XZ, define `u = clamp01((sourceTime - settleStart) / (settleEnd - settleStart))`; position is the
existing shortest-segment interpolation with `easeInOutCubic(u)`. It is exactly the start when
`sourceTime <= settleStart` and exactly the end when `sourceTime >= settleEnd`. Vertical offset uses
the same rule in its independent window. The animation clock and clip use the same clamped delta;
there is no separate wall-clock lerp.

### 8.5 Server timing contract

| Event                               | Authoritative result                                                                           | Visual result                                                                   |
| ----------------------------------- | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Anchored entry accepted at approach | Seat/occupancy and seat-centre position apply immediately; movement is locked; obstacle exists | SitDown starts at approach, holds until settleStart, settles only inside window |
| Move while occupied                 | Ignored                                                                                        | No walking; local input starts release/cancel according to state                |
| SitDown cancelled                   | Release applies immediately and server position becomes approach                               | No position snap; recovery/walking follows FR-23                                |
| Release accepted                    | Occupancy/obstacle clears and approach position applies immediately                            | StandUp completes, then queued walking/running starts                           |
| Disconnect                          | Live attachment/seat/obstacle disappears                                                       | Remote avatar is removed as today                                               |

## 9. Security considerations

- Preserve strict Zod validation of every client frame before room mutation. Do not accept a clip
  role, timing, anchor, surface height, occupancy action, or transition position from the browser.
  All such values come from trusted shared catalogs resolved from the already validated ids.
- The server derives player identity from socket attachments and remains authoritative for position,
  occupancy, movement lock, dynamic obstacles, admission, and disconnect cleanup. Cosmetic client
  interpolation never becomes a claimed server position.
- The scripted-segment visual collision exemption cannot be requested by a client and cannot suppress
  any server-side rule. It applies only to trusted catalog transition/recovery geometry, never to
  general walking; normal static and seated-player collision resumes immediately afterwards. The
  cancellation recovery follows that catalog geometry at walk speed.
- No new user-controlled URL or asset path is introduced. `ActionClipRole` keys resolve only through
  fixed manifest maps. Synthetic catalog entries run only in tests.
- Existing rate limits, 8 KiB UTF-8 cap, roster guards, chat validation, and protocol checks remain.
  No secrets, credentials, tokens, personal data, service-role keys, or production values are needed
  or logged. DEV debug hooks expose only local runtime animation state and are compiled out of
  production.
- No user-owned table, database query, or RLS policy changes. The existing RLS requirements remain
  untouched. Economy, inventory, ownership, and rewards remain unimplemented and cannot be affected
  by an emote or object action.

## 10. Free-tier and deployment impact

| Area                             | Task use                                                                                | Free-tier / deployment impact                                        | Guardrail                                                             |
| -------------------------------- | --------------------------------------------------------------------------------------- | -------------------------------------------------------------------- | --------------------------------------------------------------------- |
| Cloudflare Worker/Durable Object | Existing event-driven action and emote handling; internal attachment gains an action id | No new requests, loop, storage, provider, deployment, or quota class | Keep server event-driven; run existing dry-run/build and smoke        |
| Web/Vite/Three.js                | Existing mixers, clips, refs, and same-origin assets                                    | No new download, dependency, draw call, hosting, or paid tooling     | Reuse assets and HTTP serving; no per-frame React state               |
| Local Node/Podman                | Existing `check`, `smoke`, and `check:browser` commands                                 | Local CPU only; no paid runner or container service                  | Do not alter Compose, CI, image, or provider config                   |
| Supabase                         | None                                                                                    | No database, Auth, migration, RLS, or free-tier usage change         | Do not edit `supabase/**` or credentials                              |
| Deployment                       | None                                                                                    | No production deployment or provider-limit assumption                | Verify current provider terms separately before any future deployment |

## 11. Acceptance criteria (testable)

- [ ] **AC-01 — Remote Wave renders in a second tab.** With two joined, stationary, full-LOD tabs
      and warm assets, clicking Wave in tab A causes tab B's remote-A Wave `AnimationAction` to be
      running with effective weight `> 0` within **250 ms** of the click. The same event is present in
      `latestEmotes`, proving the regression checks rendering rather than merely networking.
- [ ] **AC-02 — Fresh mount and stale remount are distinct.** Unit coverage proves that revision 1
      present on first renderer mount starts when fresh/eligible, a temporarily blocked fresh revision
      remains pending, and the same revision after its 500 ms deadline neither starts nor replays on a
      later mount/LOD return.
- [ ] **AC-03 — Wave precedence has no permanent swallow or blend.** A fresh Wave blocked by an
      overlay starts if the overlay releases within 500 ms; it expires otherwise. At no sampled frame
      are Wave and SitDown/Sitting/StandUp/Talking/SittingTalking simultaneously body-active. A new
      overlay stops an in-flight Wave.
- [ ] **AC-04 — Remote Talk renders with its bubble.** A chat submitted in tab A makes tab B's
      remote-A `Talking` (or `SittingTalking` while occupied) action run with effective weight `> 0`
      within **250 ms** of receipt, and the corresponding remote bubble contains the submitted text.
      A fresh initially mounted Talk starts only its remaining duration; a Talk older than 3000 ms does
      not replay.
- [ ] **AC-05 — Object transition survives chat.** Chat received during remote SitDown/StandUp does
      not replace or clear that transition. The object completion fires, its runtime transition clears,
      and Talk plays only if freshness remains.
- [ ] **AC-06 — NPCs never Wave.** Before, during, and after the two-tab Wave, every NPC debug record
      has no running Wave action and effective Wave weight 0. NPCs do not mount the player Wave overlay.
- [ ] **AC-07 — Approach is normal walking and precedes the clip.** From action selection to SitDown
      start, the existing follower moves at no more than `3.4 * delta + 1e-6`, uses collision, and has no
      transition/easing position writer. SitDown starts with the follower stopped and position within
      **0.05 units** of the approach, with no intentional dwell over one 50 ms simulation step.
- [ ] **AC-08 — SitDown has no pre-settle slide.** From SitDown source time 0 through 1.8 s
      (normalized 0 through approximately 0.4060), total XZ displacement from the approach is at most
      **0.05 units**. There is no full-clip approach-to-seat interpolation.
- [ ] **AC-09 — SitDown travel is bounded and windowed.** Total XZ path length during SitDown is at
      most **2.50 units** for every current seat, all non-hold movement occurs only in source window
      **1.8–2.9 s**, and final seat-centre error is at most **0.05 units**. Bench-2's measured 2.4705-unit
      worst case passes without changing its approach geometry.
- [ ] **AC-10 — Transition step budget holds.** Pure and browser traces show every XZ delta during
      SitDown and StandUp is at most **0.17 units per 50 ms simulation step**, and at smaller steps no
      more than `3.4 * delta + 1e-6`. No completion-frame snap exceeds the same limit.
- [ ] **AC-11 — Vertical offset follows clip phase.** SitDown Y offset is zero before source 1.8 s,
      transitions only during 1.8–2.9 s, then holds at the seat profile target. StandUp holds the seated
      offset before 0.8 s, removes it during 0.8–1.9 s, and remains zero afterwards. The target equals
      `surfaceHeight + hipClearance` from the occupied seat, and no Y value enters network state.
- [ ] **AC-12 — StandUp stays, settles, and finishes at approach.** StandUp XZ stays within **0.05
      units** of the seat through source 1.2 s, moves only during **1.2–2.4 s**, travels at most **2.50
      units**, and finishes within **0.05 units** of the walkable approach.
- [ ] **AC-13 — Walking/running starts strictly after StandUp.** While StandUp is active, `moving` is
      false, no follower advances, and the queued click target is not installed. Only after visible
      completion is the latest target and running flag applied; locomotion begins within the next 50 ms
      simulation step and matches Walk for normal click or Run for double-click.
- [ ] **AC-14 — Sit cancellation never teleports.** Cancellation before and during the settle keeps
      the cancellation frame's XZ unchanged. Any in-footprint recovery follows the defined segment at
      normal Walk speed to approach before applying the latest destination; outside recovery, walking
      starts directly. No StandUp is forced for a cancelled SitDown.
- [ ] **AC-15 — Server seat/obstacle timing is unchanged.** Container smoke proves accepted sit
      immediately exposes seat-centre authoritative state and rejects movement; accepted stand
      immediately exposes approach state and accepts subsequent movement. Occupied-seat rejection,
      two-seat capacity, seated collision, immediate stand, disconnect-free, and rate-limit probes all
      still pass.
- [ ] **AC-16 — Protocol and security surface are unchanged.** Diff inspection confirms protocol
      version 1, unchanged wire schemas/action ids, strict validation, no new client-authoritative
      animation fields, no secrets, no Supabase/RLS change, and no new dependencies or services.
- [ ] **AC-17 — Bench assumptions are profile-driven.** Static inspection and unit tests show no
      direct bench seat-height import in `CharacterModel`, no standalone sit/stand duration import in
      local/remote clients, no role switch in `CharacterActionOverlay`, and no literal sit/stand
      occupancy branches in `Characters`, `useRoomStore`, or `PlazaRoom`. Existing Sit/Stand/Talk
      behavior is preserved through profiles.
- [ ] **AC-18 — Synthetic furniture follows the checklist.** A test-only synthetic chair with a new
      object id, the existing `sit` action and clip roles, a synthetic clip-path map, and the existing
      Spanish/English `sit` label resolves through the same action plan, clip lookup, occupancy/release,
      approach, and phase sampler without modifying `Characters.tsx`, `CharacterActionOverlay.tsx`, or
      `PlazaRoom.ts`. Invalid distance/window fixtures are rejected.
- [ ] **AC-19 — Existing intent remains covered and gates pass.** Updated unit/integration suites
      pass, including all prior revision, seat, collision, cancellation, missing-clip, asset, locale,
      and validation cases. `npx pnpm check` exits 0, and `node scripts/verify-assets.mjs` still reports
      20 files with all checks passing.
- [ ] **AC-20 — Desktop/mobile browser regression passes.** `npx pnpm check:browser --out
docs/reviews/TASK-011` exits 0 with the new remote and motion assertions, the existing immediate
      stand and mobile flows, and zero browser console errors. `podman compose --profile test run --rm
smoke` exits 0.
- [ ] **AC-21 — Runtime/performance constraints hold.** Diff inspection and DEV debug evidence show
      no per-frame React/Zustand world-position writes, no added network messages or cadence, no new
      mixers/draw calls/materials/assets, and no production debug registry. Headless results are not
      represented as GPU benchmark evidence.
- [ ] **AC-22 — Documentation impact is complete.** Every required document in §14 is updated or
      explicitly verified unchanged in `docs/reviews/TASK-011/evidence.md`; `npx pnpm docs:check` and
      `npx pnpm format:check` pass, and the evidence records actual results rather than assumed counts.

## 12. Test scenarios

### TS-01 — Remote Wave mixer regression

1. Start the container stack and committed browser check with two joined, stationary players.
2. Wait for remote-A full LOD, Wave clip readiness, and debug hooks in tab B.
3. Click Wave in A while B remains the active rendering tab; poll B at 25 ms intervals.
4. Expected: B receives the store event and its remote-A Wave is running with weight > 0 within 250
   ms; it later returns to locomotion. No NPC has a running Wave action.

### TS-02 — Fresh mount, blocked release, expiry, and LOD

1. Unit-test a first observation at revision 1 with zero consumed revision.
2. Evaluate fresh eligible, fresh clip-unavailable, overlay-blocked, inactive-LOD, moving, expired,
   and newer-replacement inputs using explicit times.
3. Expected: fresh eligible starts; temporary blocks stay pending; release within 500 ms starts;
   movement/expiry consumes without start; stale remount/LOD return never starts.

### TS-03 — Remote Talk and object priority

1. Send chat from A and observe B's remote-A action and bubble.
2. Repeat with an initially mounted fresh Talk and a stale Talk.
3. Send chat during remote SitDown and StandUp.
4. Expected: normal Talk runs with weight > 0 and bubble text matches; fresh mount uses remaining
   time; stale Talk does not play; object transitions complete before any remaining Talk.

### TS-04 — Approach and fixed SitDown start

1. Begin recording before choosing Sit on bench-0 and then bench-2's farthest seat.
2. Assert the ordinary A* follower, walking speed, collision, and precise final approach.
3. Sample SitDown from source 0 through 1.8 s.
4. Expected: clip starts only after stopping within 0.05 of approach; pre-settle XZ displacement is
   at most 0.05; no transition writer moves the avatar before the clip.

### TS-05 — SitDown settle, Y offset, and per-frame limits

1. Sample pure transition inputs before, at, inside, and after 1.8/2.9 s, plus scaled clip duration
   and missing-clip fallback.
2. Record actual local browser frames through Sitting for every bench, including worst-case bench-2.
3. Expected: XZ moves only in the settle window, total path ≤ 2.50, per-50 ms step ≤ 0.17, final
   error ≤ 0.05, and vertical offset follows the same descent window from the seat profile.

### TS-06 — StandUp completion and queued gait

1. From Sitting, issue a normal ground click; repeat with a double-click.
2. Record XZ, Y, action state, moving flag, queued target, and completion through locomotion.
3. Expected: XZ is fixed through 1.2 s, moves only 1.2–2.4 s, Y follows 0.8–1.9 s, travel/step/final
   budgets pass, and only after completion does the latest target start Walk or Run respectively.

### TS-07 — SitDown cancellation inside and outside the footprint

1. Cancel before settleStart and assert the exact pre-cancel position.
2. Cancel midway through bench-2 settle while inside its footprint with a new destination.
3. Expected: no backward/forward snap; recovery follows the defined segment at Walk speed, exits the
   target footprint, then applies the destination; server release occurs once and no StandUp is
   forced. Standing-up input remains queued.

### TS-08 — Unchanged room authority

1. Run container smoke with two active clients and a late joiner during occupancy.
2. Inspect authoritative roster position before stand, attempt occupied movement, stand, then move.
3. Expected: sit immediately yields seat centre and movement rejection; stand immediately yields
   approach and accepted movement; all existing occupancy/collision/disconnect/rate cases pass.

### TS-09 — Synthetic interactable checklist

1. In tests only, define a synthetic chair object id that reuses `sit`, its enter/occupied/exit
   clips and phase profile, its existing `es`/`en` label, a synthetic clip-path map, and new seat
   surface/approach data.
2. Resolve the action plan, clip path, local/remote triggers, occupancy/release, and motion samples.
3. Add malformed distance, reversed-window, missing-release, and unwalkable-approach variants.
4. Expected: valid configuration works with no component/server special case; invalid configurations
   fail pure validation with useful errors; no live catalog/protocol asset is added.

### TS-10 — Remote action/store regressions

1. Run updated `useRoomStore`, `remoteActionTriggers`, `characterAnimation`,
   `actionStateMachine`, `actionExecutor`, `localActions`, `interactables`, `actions`, and
   `assetManifest` suites.
2. Expected: stale ordering/cleanup, original anchored action preserved through Talk, fresh Talk,
   occupied resume, no stale stand, pending Wave, all phase windows, cancellation, and keyed clip
   paths pass alongside existing assertions.

### TS-11 — Full quality, assets, and containers

1. Run `npx pnpm check`.
2. Run `node scripts/verify-assets.mjs`.
3. Cold-start/rebuild the existing Compose stack as required by repository rules, verify health/web
   root, then run `podman compose --profile test run --rm smoke` and the browser check; tear down as
   documented.
4. Expected: every command exits 0, assets remain 20 files with unchanged attribution, health/room
   checks pass, and the evidence records exact output and any environment limitation.

### TS-12 — Documentation and production-boundary inspection

1. Review all §14 documents against actual behavior and update their reviewed metadata only after
   verification.
2. Run `npx pnpm docs:check` and `npx pnpm format:check`.
3. Inspect the production build for the DEV character debug registry.
4. Expected: docs checks pass, no stale full-duration-lerp or consume-on-block prose remains, and the
   production bundle contains no character debug registry.

## 13. Open questions and assumptions

### Open questions

None. The specification is decision-complete and **READY for implementation**.

### Assumptions

- The existing local Podman/Wrangler network path and a Chromium binary remain available for the
  committed integration checks. If unavailable, the Implementer reports the exact blocker rather
  than claiming those checks passed.
- The 250 ms Wave/Talk criterion applies to the local, warm-asset two-tab regression, not arbitrary
  internet latency, background-tab throttling, or cold asset compilation. The 500 ms pending window
  handles brief readiness delays; it is not a promise to replay every delayed event.
- SitDown/StandUp source timings describe the currently shipped GLBs. Replacing either asset later
  requires re-measuring its source Hip motion and updating the declarative profile, not changing
  motion code.
- Current bench geometry and server acceptance/release positions remain product-approved. The task
  changes only how the client visually moves between them.
- The synthetic checklist covers the existing anchored furniture pattern. A fundamentally different
  interaction, such as a minigame or object manipulation, requires a later approved specification.

### Risks and mitigations

| Risk                                                                         | Mitigation                                                                                                                                                                                                 |
| ---------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **FF-01 — Headless scheduling makes the 250 ms check flaky.**                | Warm both models/clips/debug hooks, keep the observing tab active, poll at 25 ms, record actual latency, and distinguish infrastructure stalls from a missing trigger; never relax the assertion silently. |
| **FF-02 — Freshness semantics accidentally replay stale actions.**           | Use local `receivedAt`, explicit pure clocks, remaining Talk lifetime, occupied-only resume, and unit cases for mount/remount/LOD/reconnect.                                                               |
| **FF-03 — Windowed settling exposes cancellation inside a collider.**        | Implement the catalog recovery segment at normal Walk speed, test before/during settle on bench-2, and preserve all non-target collision and server checks.                                                |
| **FF-04 — Generic occupancy refactor changes sit/stand semantics.**          | Migrate `sit` as the reference profile, retain attachment fallback, run the complete existing smoke matrix plus late-join position/timing probes, and inspect wire schemas for zero diff.                  |
| **FF-05 — Clip timing and XZ drift at low FPS.**                             | Resolve both from the same clamped animation clock, test scaled/missing clips and 50 ms boundaries, and enforce per-frame and completion-frame budgets.                                                    |
| **FF-06 — Source phase markers become stale after asset replacement.**       | Keep full source durations/windows in action profiles, document their Hip-track derivation, and require re-measurement in the interactable checklist; no asset changes in this task.                       |
| **FF-07 — “Configuration-driven” becomes a broad, unreviewable rewrite.**    | Limit live migration to existing sit/stand/talk/Wave, move only enumerated hard-coded assumptions, prove one synthetic anchored chair, and keep all unrelated files untouched.                             |
| **FF-08 — DEV diagnostics leak into production or cause per-frame renders.** | Guard registration with `import.meta.env.DEV`, read refs on demand, inspect the production bundle, and assert no React/Zustand per-frame writes.                                                           |

## 14. Documentation impact

- **Documentation required:** yes.
- **Reason:** TASK-011 changes player-visible Wave/Talk reliability, sit/stand controls and motion,
  the declarative interaction contract, remote rendering behavior, and regression procedures. Current
  Game Codex and Engineering Manual text explicitly describes full-duration interpolation and
  consume-on-block Wave behavior, so leaving it unchanged would be inaccurate.
- **Game Codex:**
  - `docs/game/controls.md` — **update.** Replace full 2.9/2.4-second approach-to-seat easing with
    ordinary approach, fixed holds, exact settle windows/cancellation recovery, and post-stand queued
    gait; revise Wave blocking to fresh-pending/expiry behavior. Add TASK-011 to related specs after
    verification.
  - `docs/game/systems.md` — **update.** Document remote Wave/Talk rendering eligibility and
    freshness, generic action/interactable profiles, occupancy action ids, and unchanged
    server-authoritative seat/stand timing. Keep current/future scope explicit.
  - `docs/game/characters.md` — **update.** Replace the smooth-transition and Wave sections with
    source-aligned XZ/vertical windows, mount/remount/LOD semantics, Talk remaining lifetime, NPC
    exclusion, and the profile-based Hip target.
  - `docs/game/hud.md` — **update.** Clarify that the existing Wave control remains disabled during
    incompatible overlays and that brief fresh pending events may render after release; state that no
    HUD region, style, or accessibility contract changes.
  - `docs/game/world.md` — **update.** Explain per-object action/approach and per-seat visual geometry,
    scripted-segment settle/recovery exemption, unchanged normal-walker and server collision, and the anchored
    interactable extension boundary. Do not imply new furniture shipped.
  - `docs/game/roadmap.md` — **update.** Add TASK-011 as delivered only after its evidence exists,
    link `docs/reviews/TASK-011/evidence.md`, and retain new animations/furniture as unshipped future
    work.
- **Engineering Manual:**
  - `docs/technical/architecture.md` — **update.** Replace “Smooth object transitions” and interaction
    prose with the remote trigger lifecycle, declarative profile ownership, source-clock phase
    resolver, cancellation recovery, generic occupancy, and unchanged trust boundaries.
  - `docs/technical/networking.md` — **update.** State explicitly that v1 and all wire schemas are
    unchanged, `receivedAt` is client-only, and sit/stand authority applies immediately at the same
    points as before. Link the new browser rendering regression without confusing it with a network
    broadcast test.
  - `docs/technical/testing.md` — **update.** List the new `actions` and `remoteActionTriggers`
    suites, changed expectations, exact two-tab 250 ms/mixer/NPC checks, settle/cancel assertions,
    smoke additions, actual dated counts, and commands in TS-11/TS-12.
  - `docs/technical/rendering-performance.md` — **update.** Document ref-only pending arbitration,
    source-clock sampling, keyed DEV diagnostics, LOD freshness, no per-frame React state, and the
    unchanged asset/mixer/network budgets. Preserve measured-versus-inferred performance language.
  - `docs/technical/assets-licensing.md` — **verify unchanged; no content update.** TASK-011 adds no
    asset, path, source, license, notice, or pipeline change. The manifest's keyed lookup does not
    change the 20-file inventory. Run `node scripts/verify-assets.mjs` and record the result in
    `docs/reviews/TASK-011/evidence.md`; do not bump inventory/hash data mechanically.
- **ADRs:** `docs/adr/` — **none.** This is a reversible bug fix and profile refactor within the
  approved stack, protocol, multiplayer model, visual direction, and server-authority decisions. It
  introduces no durable provider, cost, persistence, deployment, security, or architecture decision.
- **Templates/governance:** `docs/templates/spec.md`, `docs/technical/documentation.md`,
  `docs/README.md`, `AGENTS.md`, `.opencode/agents/orchestrator.md`,
  `.opencode/agents/specifier.md`, `.opencode/agents/implementer.md`,
  `.opencode/agents/reviewer.md` — **none.** The existing spec/template, documentation process, and
  four-role workflow already cover this task and do not change.
- **Root/project docs:** `README.md`, `THIRD_PARTY_NOTICES.md` — **none.** Setup, scripts, and asset
  attribution are unchanged. `docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md`, `docs/art-direction.md`, and
  `docs/reference/plaza-style.webp` also remain untouched as canonical/reference sources.
- **Historical records:** `docs/specs/TASK-011-remote-emotes-and-action-motion.md` — **create** (this
  specification). `docs/reviews/TASK-011/evidence.md` and only the named screenshots in §7 —
  **create** with actual commands, numeric mixer/transition results, environment limitations, and
  documentation verification. `docs/tasks/TASK-011.md` — **Orchestrator updates**, not Implementer;
  copy this impact, status, evidence, and review outcome. Other historical task/spec/review files are
  not rewritten.
- **Validation:** Run `npx pnpm docs:check` and `npx pnpm format:check`, plus `npx pnpm check` for
  the full gate. Manually verify that old full-duration-lerp and consume-on-block descriptions are
  gone, every changed metadata `Related spec` path resolves, Game Codex current-versus-future labels
  remain accurate, no asset/licensing claim changed without evidence, and the TASK-011 evidence links
  every required updated/unchanged document.
