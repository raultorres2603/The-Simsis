# TASK-006 — Networked Wave Emote

## 1. Title and task ID

- **Title:** TASK-006 — Networked Wave Emote
- **Task ID:** TASK-006
- **Spec path:** `docs/specs/TASK-006-wave-emote.md`
- **Status:** READY for implementation
- **Inspected state:** 2026-12-05. Branch `animations-characters`, commit `715cb1a`. `git status`
  showed the untracked Orchestrator task records `docs/tasks/TASK-005.md` and
  `docs/tasks/TASK-006.md`, plus the parallel TASK-005 specification
  `docs/specs/TASK-005-performance-optimization.md`; the latter was inspected for sequencing and
  file-ownership overlap. Inspected the live protocol and validation, `PlazaRoom`, `roomClient`,
  `useRoomConnection`, `useRoomStore`, the rigged character runtime, the HUD shell and styles, the
  i18n dictionary, the asset manifest/verifier/notices, and the Mixamo waving source. Also inspected
  the current `waving.fbx` with Assimp 6.0.6: 627,872 bytes, one clip named `mixamo.com`, duration
  4.733333 s, 52 animation channels in the FBX (156 glTF channels after export), 210 nodes, and no
  meshes or textures.
- **Dependencies:** TASK-003 approved (`character-selection` and `visual-upgrade`), TASK-004
  documentation governance approved, and the user decision of 2026-12-05 that emotes are networked
  and that Wave is the only emote in this task. **Implementation sequencing:** TASK-005 performance
  optimization is the predecessor task. Its current spec says it does not restructure
  `CharacterModel.tsx` and does not change `Characters.tsx`, `packages/game-types`,
  `packages/validation`, `apps/game-server`, or `useRoomStore`; it does change `GraphicsConfig`,
  `GameCanvas`, `useGameStore`, `SettingsPanel`, `panels.css`, `i18n.ts`, `package.json`, and several
  shared docs. TASK-006 implementation must still start only after TASK-005 is merged or otherwise
  closed, then rebase on its final state. The Implementer must not revert or duplicate TASK-005's
  performance, adapter, benchmark, i18n, or documentation work; if TASK-005's final state differs
  from its current spec, re-read the changed surfaces before editing.
- **Readiness:** No blocking product, architecture, cost, or security decisions. The protocol shape,
  version decision, cooldown, authoritative-echo behavior, store shape, animation policy, HUD
  placement, asset path, fallback behavior, and documentation impact are decided below. The only
  scheduling gate is the TASK-005 sequencing above.

## 2. Context

### 2.1 Current protocol and room

`packages/game-types/src/index.ts` defines protocol v1: `PROTOCOL_VERSION = 1`, `PlayerState`,
`AvatarAppearance`, the `ClientMessage` union (`join`, `move`, `profile`, `chat`, `ping`), and the
`ServerMessage` union (`welcome`, `player-joined`, `player-left`, `player-moved`, `player-profile`,
`chat`, `pong`, `error`). `packages/validation/src/index.ts` uses strict Zod objects and a
discriminated union for each direction. `parseServerMessage` returns `null` for an unknown or
malformed type, and `apps/web/src/net/roomClient.ts` ignores a `null` result. That behavior matters
for the version decision in §8.4.

`apps/game-server/src/rooms/PlazaRoom.ts` stores each socket's player, move budget, and chat
cooldown in a serialized WebSocket attachment. It validates every text frame, enforces the 8 KiB
UTF-8 cap, requires a successful `join` before `move`/`profile`/`chat`, broadcasts only to sockets
with an attached player, and never trusts a client-supplied player ID. `broadcast` skips unjoined
sockets.

`apps/web/src/state/useRoomStore.ts` owns `status`, `selfId`, `roomId`, `players`, latency, and the
last error. It has no per-player event state today. `PlayerState` and the `welcome` payload carry
only identity, appearance, position, rotation, and the moving flag; there is no animation or emote
data in the room snapshot.

### 2.2 Current character runtime

`apps/web/src/game/scene/CharacterModel.tsx` loads four assets through `useAssetGLTF`: the character
GLB, a separate idle GLB, a walk GLB, and a run GLB. The character GLB's embedded `mixamo.com` clip is
a seated pose, so idle playback comes from `remy-idle.glb` / `kate-idle.glb`.
`apps/web/src/game/scene/characterAnimation.ts` keeps only quaternion tracks, removes root
translation/scale, remaps assimp `_$AssimpFbx$_Rotation` helper targets to the base bone, ignores
unresolved tracks, names the clips `Idle`/`Walk`/`Run`, and caches prepared clips by path. The mixer
selects Idle/Walk/Run from `MotionState`; Run requires 4.2 units/s for 0.25 s, which current movement
(3.4 units/s) does not reach. `CharacterModel` already uses `AssetBoundary` with the procedural
`AvatarModel` as loading and error fallback, and keeps the full GLB mounted while the character is
low or hidden so returning does not reload it.

`apps/web/src/game/scene/Characters.tsx` mounts the local player, five NPCs, and remote guests.
Non-local characters use the graphics tier's distance LOD and nearest-first count cap. NPCs have no
motion and stay on Idle. `RemoteAvatar` interpolates positions and derives `moving` from the network
snapshot. No per-frame React state is written for animation.

### 2.3 Current HUD and assets

`apps/web/src/ui/Hud.tsx` composes the top bar, left navigation, chat dock, bottom dock, right-side
zoom stack (`apps/web/src/ui/hud/ZoomControls.tsx`), toast, and panel host. The zoom stack is the
existing right-edge action column above the bottom dock. The HUD has no emote control.

`apps/web/src/game/loaders/assetManifest.ts` is the machine-readable asset inventory. The verifier
`scripts/verify-assets.mjs` checks every manifest path, GLB signature, required clip, notice entry,
size budget, and raw-source exclusion. The current manifest has 14 files; the current docs record
10.35 MiB total. `THIRD_PARTY_NOTICES.md` lists every shipped asset.

The user-provided Mixamo source
`assets-src/mixamo/animations/common-gestures/waving.fbx` (SHA-256
`82adef6083ad56951d27b3d37c2c3e6b874cb0e800b832b0eccff53cad7efd02`) is present but is not shipped.
The raw `assets-src/` tree is already ignored by `.gitignore` and `.containerignore`.

### 2.4 The problem

The live build has no visible emote action and no way for one guest to make another guest's avatar
wave. Idle/Walk/Run are automatic; Run is wired but unreachable. A Wave button that only animated
the local avatar would not satisfy the user's networked-emote decision. A client-side-only trigger
would also let a modified browser animate arbitrary guests. The task therefore needs a small,
validated, server-authoritative emote message, a bounded rate limit, a shared one-shot animation
override, one optimized animation-only GLB, and documentation that no longer says "no emote message
is sent."

## 3. Goal

Deliver one networked Wave emote: a visible, accessible HUD control; a validated client `emote`
message carrying only `'wave'`; a server-stamped `player-emote` broadcast to every joined guest; a
per-socket cooldown; a per-player latest-emote record in the room store; and a one-shot Wave clip
derived from the existing Mixamo source and retargeted to both Remy and Kate with the existing
rotation-only pipeline. The local avatar waves only after the server accepts and echoes the emote,
remote guests see it, and the animation returns to Idle/Walk/Run or is canceled by movement.

This is not an emote library, a sit/stand/dance/clap/jump system, an audio feature, an economy or
persistence feature, a protocol version bump, or a TASK-005 performance change.

## 4. Functional requirements

### 4.1 Protocol

- **FR-01 — Closed emote union.** `packages/game-types/src/index.ts` adds
  `export const EMOTE_KINDS = ['wave'] as const;` and
  `export type EmoteKind = (typeof EMOTE_KINDS)[number];`. No free-form strings, animation names, or
  asset URLs are accepted.
- **FR-02 — Client message.** `ClientMessage` gains
  `{ type: 'emote'; emote: EmoteKind }`. The message carries no player ID, timestamp, position,
  appearance, or asset path.
- **FR-03 — Server message.** `ServerMessage` gains
  `{ type: 'player-emote'; playerId: string; emote: EmoteKind; at: number }`. `playerId` is taken from
  the socket attachment and `at` is the server's `Date.now()` at acceptance.
- **FR-04 — Version stays 1.** `PROTOCOL_VERSION` remains `1`. The choice is justified in §8.4.
  `join`, `welcome`, `PlayerState`, appearance, movement, and chat semantics are unchanged.
- **FR-05 — Validation.** `packages/validation/src/index.ts` adds a `z.enum(EMOTE_KINDS)` schema, a
  strict `emote` client schema, and a strict `player-emote` server schema with the same player-ID
  bound as the other server messages. Unknown keys, unknown emote values, non-positive/non-integer
  timestamps, and missing fields fail validation before any room state changes.
- **FR-06 — Server cooldown.** `ROOM_LIMITS` in `packages/game-config/src/gameplay.ts` gains
  `emoteCooldownMs: 2000`. `SocketAttachment` gains `lastEmoteAt: number`, initialized to `0` when
  the socket is accepted and reset to `0` on a successful join. A hibernated attachment created
  before this field existed is normalized to `0` when read, so the first emote after a deploy is not
  permanently rate-limited.
- **FR-07 — Cooldown helper.** `packages/game-config/src/gameplay.ts` exports a pure
  `canSendEmote(lastEmoteAt: number, now: number): boolean`. It allows the first emote, rejects a
  second emote within `ROOM_LIMITS.emoteCooldownMs`, rejects non-finite timestamps, and rejects a
  backwards clock (`now < lastEmoteAt`). `PlazaRoom` calls it; the logic is not duplicated in the
  browser.
- **FR-08 — Server behavior.** In `PlazaRoom`, an `emote` message is handled only after the existing
  join guard and schema validation. The room stamps the attachment's player ID, enforces the
  cooldown, updates and serializes `lastEmoteAt`, and broadcasts `player-emote` to **all joined
  sockets, including the sender**. It never changes the player's position, rotation, moving flag,
  appearance, name, or any economy/ownership value.
- **FR-09 — Rejection behavior.** An emote inside the cooldown receives an `error` with code
  `emote-rate-limited` and the socket stays open. No `player-emote` is broadcast. An unjoined socket
  receives the existing `join-required` behavior. An invalid emote, extra key, binary frame, or
  oversized frame receives the existing `invalid-message` behavior.
- **FR-10 — Unchanged admission and wire cap.** The room cap, pending-socket cap, total-socket cap,
  join handshake, 8 KiB UTF-8 cap, movement cadence, movement clamp, chat limit, and chat cooldown
  are unchanged. The new message is a few dozen bytes.
- **FR-11 — No new storage.** The only new room state is `lastEmoteAt` in the serialized socket
  attachment. There is no Durable Object storage key, Supabase table, migration, RLS policy, or
  persisted client field.

### 4.2 Client state and network handling

- **FR-12 — Send API.** `apps/web/src/net/roomClient.ts` adds
  `sendEmote(emote: EmoteKind): boolean`. It returns `false` unless the socket is joined and open and
  `bufferedAmount` is at most 64 KiB; otherwise it sends `{ type: 'emote', emote }` and returns
  `true`.
- **FR-13 — Receive handling.** `roomClient` handles `player-emote` by ignoring an author that is
  neither the local `selfId` nor a player currently in the roster, then calling
  `useRoomStore.getState().setPlayerEmote(playerId, emote, at)`. The existing `parseServerMessage`
  gate remains the first validation layer.
- **FR-14 — Store record.** `apps/web/src/state/useRoomStore.ts` adds
  `latestEmotes: Record<string, PlayerEmoteState>` and
  `setPlayerEmote(playerId, emote, at)`, where
  `PlayerEmoteState = { emote: EmoteKind; at: number; revision: number }`. `revision` is a
  **store-level** monotonically increasing integer assigned from a counter that is never reset by
  `setWelcome` or `clearRoster`; the renderer uses it to distinguish a new emote from the same
  object, a remount, or a post-reconnect self ID.
- **FR-15 — Store ordering and cleanup.** `setPlayerEmote` ignores a non-finite or non-positive
  `at`, and ignores `at <=` the stored `at` for that player. `setWelcome` and `clearRoster` clear
  `latestEmotes`; `removePlayer` deletes that player's entry. Clearing the map does not reset the
  revision counter, so a new wave after a reconnect is newer than the component's previous revision.
  The map is not persisted and is bounded by the room roster (at most 10 players).
- **FR-16 — Authoritative echo, no optimistic animation.** A click sends the request and starts the
  local HUD cooldown, but the local avatar does not start waving until the server's `player-emote`
  echo arrives. This gives exactly one animation per accepted server event, keeps the server
  authoritative, and avoids a local wave that the server rejected.
- **FR-17 — Late joiners.** `welcome` carries no emote history. A guest who joins after a wave sees
  the current Idle/Walk/Run state and no replay. Reconnecting also clears the map and starts without
  replay.
- **FR-18 — Error feedback.** `roomClient` maps `emote-rate-limited` to the localized
  `emote.wave.cooldown` toast. Existing `rate-limited` (chat) behavior is unchanged. The client does
  not display the server's English error `message` directly.
- **FR-19 — No emote in `PlayerState`.** `PlayerState`, `RoomSnapshot`, `welcome`, `player-joined`,
  `player-moved`, and `player-profile` are unchanged. `latestEmotes` is separate from the roster.

### 4.3 HUD control and accessibility

- **FR-20 — Component and placement.** Add
  `apps/web/src/ui/hud/EmoteButton.tsx` and render it as the first control in the existing
  `.hud-zoom` right-edge action stack, above `.zoom-actions`, from
  `apps/web/src/ui/hud/ZoomControls.tsx`. The HUD composition in `Hud.tsx` and the other HUD
  regions do not change. The button uses the existing focus-visible outline and does not add a new
  absolute-position layer or a second action stack.
- **FR-21 — Native control.** The control is a native `<button type="button">` with
  `class="emote-button"`, a `lucide-react` hand icon (`aria-hidden`), and a visible
  `emote-button__label` on widths above 600 px. At 600 px and below the label is visually hidden and
  the button becomes a 44 × 44 px icon control; the accessible name remains `t('emote.wave')`.
  The target is at least 44 × 44 CSS pixels at every viewport.
- **FR-22 — State and feedback.** The button is an action, not a toggle: it must **not** use
  `aria-pressed`. It uses `aria-disabled="true"` while the local cooldown is active or the room is
  not `online`; the handler still runs so it can explain why nothing happened. A blocked activation
  shows the relevant localized toast; the existing `Toast` is already a polite `role="status"` live
  region, so the button does not add a second live region with duplicate copy. A successful send
  starts a 2 s cooldown and does not show a persistent countdown. Unmount clears the timer.
- **FR-23 — Cooldown behavior.** The local cooldown duration is `ROOM_LIMITS.emoteCooldownMs`.
  It starts only after `sendEmote` returns `true`. If the server nevertheless rejects with
  `emote-rate-limited` because the request arrived at the server inside its own window, the client
  shows the same cooldown copy. The button remains keyboard-focusable while disabled by state.
- **FR-24 — Offline/local behavior.** In local/demo mode or before the socket is online, the button
  does not send. A click shows `emote.wave.unavailable`. The local animation is not played without a
  server echo.
- **FR-25 — i18n.** All new copy uses `MessageKey`-checked keys in
  `packages/game-config/src/i18n.ts`, complete in Spanish and English. No user-facing prose is
  hardcoded in TSX. The server's English error string is an internal diagnostic and is mapped by
  code on the client.

### 4.4 Character animation

- **FR-26 — Clip type and loading.** `apps/web/src/game/scene/characterAnimation.ts` extends
  `CharacterClipRole` to `'Idle' | 'Walk' | 'Run' | 'Wave'`, adds optional `wave` to
  `CharacterAnimationSources` and optional `Wave` to `PreparedCharacterClips`, and prepares a Wave
  clip with the existing rotation-only retarget rules. A missing or unusable Wave source returns no
  Wave clip; it must not throw, because Wave is optional at runtime. The existing Idle requirement
  still throws when the character has no usable Idle source.
- **FR-27 — Clip name and role.** The shipped Wave GLB has one clip named `Wave`;
  `findRoleClip` accepts a sole `mixamo.com` source as the role fallback, and the manifest entry
  declares `requiredClips: ['Wave']` and `clipRole: 'Wave'`. `availableCharacterClips` includes Wave
  only when the prepared clip exists. `resolveAvailableClip` remains the locomotion fallback
  (Run → Walk → Idle) and is not used to select Wave.
- **FR-28 — Character prop.** `CharacterModelProps` gains
  `emote?: CharacterEmoteTrigger | null`, where
  `CharacterEmoteTrigger = { emote: EmoteKind; revision: number }`. `undefined` means the character
  is not emote-capable (NPCs): it must not request the Wave GLB or create a Wave action. `null`
  means enabled but with no current trigger (local and remote before the first wave). Local and
  remote avatars always pass the prop; NPCs omit it.
- **FR-29 — One-shot override.** When a new revision arrives for an active, full-LOD character with
  a usable Wave action, the mixer resets the Wave action, sets `THREE.LoopOnce` with one repetition,
  sets `clampWhenFinished = true`, plays it, and crossfades from the current Idle/Walk/Run action
  over the existing `CHARACTER_CROSSFADE_SECONDS` (0.2 s). A new accepted wave while Wave is active
  restarts the clip from the beginning; it is not queued.
- **FR-30 — Movement and completion.** Any `MotionState.moving === true` cancels Wave immediately
  and crossfades to the current resolved locomotion clip (Idle/Walk/Run, using the existing state
  selection). When the one-shot reaches its clip duration, it crossfades back to that resolved clip.
  The server is not asked to cancel; the cancellation is cosmetic and follows the authoritative
  movement state. A wave requested while moving is accepted by the server but is canceled on the
  next rendered frame; the HUD does not add a per-frame movement subscription.
- **FR-31 — No replay on remount or LOD.** The component records the initial emote revision and
  triggers only on a strictly newer revision after mount. A preset change, remount, or return from
  low/hidden LOD must not replay the last wave. Leaving full LOD cancels any active Wave; while low
  or hidden the mixer is not updated, exactly as today. A wave that arrives while low/hidden updates
  the revision but is not queued and does not play on return.
- **FR-32 — Pure animation helper.** Add and test
  `advanceWavePlayback(state, moving, delta, duration)` in `characterAnimation.ts` returning
  `{ active: boolean; elapsed: number }`. It cancels on movement, clamps the frame delta to
  `[0, 0.05]`, treats a non-finite/non-positive duration as finished, and becomes inactive when
  `elapsed >= duration`. When already inactive it returns the same state (or the caller skips the
  call), so the per-frame path does not allocate. `CharacterModel` uses it from `useFrame`; no React
  state is written per frame.
- **FR-33 — Optional asset boundary.** The base character/idle/walk/run subtree keeps its existing
  `AssetBoundary` and procedural fallback behavior. The Wave asset loads inside a nested
  `AssetBoundary` with `loadingFallback={null}` and `errorFallback={null}`, so a missing or corrupt
  `wave.glb` disables only the Wave action; it does not replace the character with the procedural
  fallback. The wave boundary reset key includes the preset path and the Wave path. The base reset
  key remains the character/idle/walk/run paths.
- **FR-34 — Existing LOD and shadows.** Wave does not add draw calls, a second camera, post
  processing, or a new material. LOD thresholds, count cap, shadows, tinting, grounding, and the
  local-player full-LOD rule are unchanged by TASK-006; TASK-005's final tier values and behavior
  remain in force.

### 4.5 Asset preparation, manifest, and attribution

- **FR-35 — Exact ship path.** The only new shipped asset is
  `/assets/models/animations/wave.glb` (`apps/web/public/assets/models/animations/wave.glb`). It is
  animation-only: no meshes, skins, textures, cameras, or lights. Both `remy` and `kate` map to this
  same file in `CHARACTER_MODEL_ASSETS`. Runtime code never interpolates `'wave'` into a URL.
- **FR-36 — Manifest entries.** `assetManifest.ts` adds a `WAVE` entry with title `Wave`, author
  `Mixamo (Adobe)`, source `https://www.mixamo.com/`, the Mixamo license and URL, a modification
  note, `requiredClips: ['Wave']`, and `clipRole: 'Wave'`; adds `ASSET_ENTRIES.wave`,
  `ALL_ASSET_ENTRIES`, `ASSET_MANIFEST.animations.wave`, `ASSET_PATHS.wave`; adds `wave` to
  `CharacterModelAssets`; and extends the local `CharacterClipRole` union in `assetManifest.ts` to
  include `'Wave'`. The two role unions in `assetManifest.ts` and `characterAnimation.ts` must stay
  identical; `assetManifest.ts` stays free of Three.js/browser imports for the Node verifier.
- **FR-37 — Conversion.** Convert the source with Assimp and glTF Transform, using the existing
  animation-only recipe (no geometry or texture compression), then rename the sole clip to `Wave`.
  The runtime/build must not depend on Assimp or glTF Transform. The recorded reference is:

  ```sh
  assimp export assets-src/mixamo/animations/common-gestures/waving.fbx \
    /tmp/opencode/task006-probe/wave.glb
  npx --yes @gltf-transform/cli optimize /tmp/opencode/task006-probe/wave.glb \
    /tmp/opencode/task006-probe/wave-opt.glb \
    --compress false --texture-compress false \
    --join false --join-named false --simplify false --palette false
  node /tmp/opencode/task006-probe/rename-clip.mjs \
    /tmp/opencode/task006-probe/wave-opt.glb /tmp/opencode/task006-probe/wave.glb Wave
  ```

  The rename step is one-off preparation tooling, not repository code. The TASK-003
  `rename-clip.mjs` helper is not tracked in the repository; recreate it under
  `/tmp/opencode/task006-probe/` with the glTF Transform Document API (or use an equivalent one-off
  glTF JSON edit), record the exact invocation, and do not add it to `package.json` or the repo.
  This is the animation-only variant of the existing float-position pipeline: there are no meshes or
  textures to WebP-compress, and the runtime still applies rotation-only retargeting. The
  Implementer must use the actual available tool versions, record them, assert glTF 2.0, and
  copy only the final file to the public path. The default Assimp GLB export on this machine emits
  glTF 2.0; if a toolchain change emits glTF 1.0, use a glTF 2.0 export plus a glTF Transform
  `copy`/`optimize` step, as in `docs/technical/assets-licensing.md`. Do not commit intermediate
  files.

- **FR-38 — Size and hash evidence.** The Wave GLB must stay under the existing 5 MiB per-file and
  15 MiB total verifier budgets. The source hash above is verified. The output SHA-256 and byte size
  cannot be prescribed before preparation; the Implementer records the actual values from
  `node scripts/verify-assets.mjs` in `docs/reviews/TASK-006/evidence.md` and
  `docs/technical/assets-licensing.md`. Do not copy the source hash into the output column.
- **FR-39 — Verifier.** `scripts/verify-assets.mjs` is manifest-driven and should pass without a
  logic change: the new entry automatically adds the file-signature, required-clip, notice, and
  size checks. If the output requires an extension outside the existing allowlist
  (`KHR_mesh_quantization`, `EXT_texture_webp`), the Implementer must stop and return to the
  Orchestrator rather than loosening the allowlist. Record the verifier output showing
  `wave.glb` and its clip count.
- **FR-40 — Attribution.** `THIRD_PARTY_NOTICES.md` adds a `Wave` row with author
  `Mixamo (Adobe)`, source `https://www.mixamo.com/`, the Mixamo License URL, file `wave.glb`, and
  modifications: user-provided `waving.fbx` converted to glTF 2.0, recompressed without geometry or
  texture compression, clip renamed `Wave`, and runtime rotation-only retargeting with root
  translation/scale removed and helper-node rotations remapped. Update the `Last updated` line.

### 4.6 NPCs, local player, and remote guests

- **FR-41 — Local player.** `PlayerAvatar` subscribes to
  `latestEmotes[selfId]` and passes it to `CharacterModel` as `emote={entry ?? null}`. The local
  avatar waves only after the server echo. It remains full LOD.
- **FR-42 — Remote guests.** `RemoteAvatar` subscribes to `latestEmotes[player.id]` and passes it
  to `CharacterModel`. A remote wave plays once and returns/cancels with the same rules. A remote
  profile update that changes the preset does not replay the last wave.
- **FR-43 — NPCs.** The five NPCs omit the `emote` prop, do not load or create the Wave action, and
  continue to have no motion beyond Idle. Their positions, rotations, bubbles, and Diego's `0.82`
  scale are unchanged.

## 5. Non-functional requirements

- **Zero cost and no new dependencies.** No paid service, trial, card, CDN, asset marketplace, Git
  LFS, or new package. The button uses the existing `lucide-react` dependency. The WS probe uses
  Node 24's built-in global `WebSocket`; no Miniflare/Vitest Workers package is added. Assimp and
  glTF Transform remain one-time offline preparation tools, not runtime/build dependencies.
- **Performance.** Add one animation-only GLB and one `AnimationAction` per emote-capable mixer; no
  draw calls, materials, textures, cameras, or post-processing. NPCs skip the Wave load. The mixer
  update count is unchanged. Emote events are at most one per 2 s per player, and the store write
  is event-driven, not per-frame. Movement stays about 10 Hz; chat remains submit-only; the 8 KiB
  cap is unchanged. Low/hidden LOD keeps the existing no-mixer-update rule.
- **Reliability.** A missing/corrupt Wave file disables only the Wave action; the character still
  renders Idle/Walk/Run and keeps the existing base fallback. A skipped/failed server echo produces
  no animation and no client corruption. Late joiners and reconnects do not replay. The HUD
  cooldown timer is cleared on unmount.
- **Determinism.** The emote is a closed enum; the server stamps the author and time; the store
  ignores stale timestamps; the per-player revision is monotonic; the clip name is fixed; the
  conversion recipe and output hash are recorded. No random animation selection or URL construction.
- **Cross-platform.** The asset path is lowercase and relative under `/assets/`; filenames are
  kebab-case; the source path with spaces is handled only by the one-time preparation commands. The
  Node WS probe uses the built-in WebSocket available in the pinned Node 24 runtime.
- **Accuracy.** Code, schemas, the manifest, and tests are the source of truth. Docs must say what is
  live now: Wave is one emote, not an emote library; other emotes remain future work; no economy or
  persistence change.
- **Accessibility.** WCAG 2.2 AA for the new control: native button, visible/accessible label,
  visible focus, 44 × 44 px target, `aria-disabled` with explanation, polite live feedback, no
  color-only state, no `aria-pressed` misuse. The 3D wave is user-triggered and not required to
  understand the HUD; existing reduced-motion HUD rules remain and no new CSS animation is added.
- **i18n.** English artifacts; Spanish is the default. New copy uses `MessageKey` keys in both `es`
  and `en`. No hardcoded new user-facing TSX prose. Server diagnostics are not UI copy.
- **Security.** All browser input is validated by the shared Zod schema at the Worker boundary; the
  server never trusts a client player ID or clip name; the broadcast is limited to joined sockets;
  the per-socket cooldown bounds amplification; no secrets, URLs, uploads, database writes, or new
  storage are introduced.
- **Maintainability.** Contracts stay in `game-types`; validation in `validation`; gameplay
  constants/cooldown logic in `game-config`; the room case in `PlazaRoom`; the client flow in
  `roomClient`/`useRoomStore`; the renderer in `CharacterModel`/`characterAnimation`; assets in the
  existing manifest/verifier/notices. No duplicated message shape or i18n dictionary.
- **Reviewability.** A reviewer can verify the exact type/schema diff, the server switch and
  attachment field, the two-tab WS probe, the store tests, the animation helper tests, the asset
  hash/size/clip, the screen-reader/focus states, the fallback by blocking the Wave file, and the
  unchanged movement/economy/RLS surface.

## 6. Out of scope

- Sit, stand, dance, clap, cheer, laugh, jump, pointing, or any second emote; an emote picker,
  library, wheel, or customizable emote set.
- Voice/audio, emote text chat, emote-specific chat messages, achievements, rewards, currency, or
  economy.
- Changing movement authority, positions, appearance, room admission, chat, or the existing
  `PlayerState`/`welcome` shape.
- A `PROTOCOL_VERSION` bump or a new handshake. See §8.4 for why v1 is retained.
- Persisting emotes in Supabase, a Durable Object storage key, local storage, or a database/RLS
  migration.
- Changing `CharacterModel`/`Characters.tsx` in a way that reverts or duplicates TASK-005's
  performance work; TASK-005's renderer/benchmark changes are not part of this task.
- General animation authoring, trimming/re-timing the Wave clip for product feel, or adding a
  second Wave variant.
- New dependencies, paid services, asset marketplaces, CDNs, Git LFS, Draco/Meshopt, or a stack
  change.
- Rewriting the canonical handbook, art direction, reference image, historical TASK-001/003/004/005
  specs/tasks/reviews, or the Orchestrator-owned `docs/tasks/TASK-006.md`.

## 7. Affected modules and files

### Sequencing with TASK-005

TASK-005 is the predecessor. Its current spec states that `CharacterModel.tsx` is not restructured
and `apps/web/src/game/scene/**` is untouched, but it does change `GraphicsConfig.ts`,
`GameCanvas.tsx`, `useGameStore.ts`, `SettingsPanel.tsx`, `panels.css`, `i18n.ts`, `package.json`,
and several shared docs (`docs/game/README.md`, `roadmap.md`, `hud.md`, `systems.md`, `controls.md`,
`art-bible.md`, `docs/technical/rendering-performance.md`, `testing.md`, `development.md`). Do not
start TASK-006 until TASK-005 is merged/closed. Rebase on its final commit, preserve its counts,
adapter/benchmark statements, and i18n keys, and add Wave on top. If TASK-005's final diff does
touch `CharacterModel.tsx` or `Characters.tsx`, re-read the changed `CharacterModelProps`, LOD/mixer
flow, and selection logic, and integrate without reverting it. If TASK-005 has introduced an emote
or a conflicting protocol message, stop and return to the Orchestrator.

### New files

| Path                                                | Purpose                                                             |
| --------------------------------------------------- | ------------------------------------------------------------------- |
| `apps/web/public/assets/models/animations/wave.glb` | Optimized animation-only Wave clip for Remy and Kate                |
| `apps/web/src/ui/hud/EmoteButton.tsx`               | Accessible Wave control, cooldown, live feedback, i18n labels       |
| `apps/web/src/state/useRoomStore.test.ts`           | Latest-emote map, revision, stale/cleanup behavior                  |
| `docs/specs/TASK-006-wave-emote.md`                 | This specification                                                  |
| `docs/reviews/TASK-006/evidence.md`                 | Implementer evidence: commands, WS/browser results, asset hash/size |

### Modified files

| Path                                                 | Change                                                                                   |
| ---------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `packages/game-types/src/index.ts`                   | `EMOTE_KINDS`, `EmoteKind`, `emote`, `player-emote`; version stays `1`                   |
| `packages/validation/src/index.ts`                   | Emote schemas and union membership; strict objects                                       |
| `packages/validation/src/index.test.ts`              | Valid/invalid emote and server-message cases                                             |
| `packages/game-config/src/gameplay.ts`               | `emoteCooldownMs: 2000`; `canSendEmote` pure helper                                      |
| `packages/game-config/src/gameplay.test.ts`          | Cooldown boundary, first-use, invalid/backwards timestamps                               |
| `packages/game-config/src/i18n.ts`                   | `emote.wave`, `emote.wave.cooldown`, `emote.wave.unavailable` in `es` and `en`           |
| `apps/game-server/src/rooms/PlazaRoom.ts`            | `lastEmoteAt` attachment field, `emote` case, cooldown, joined broadcast, error code     |
| `apps/web/src/net/roomClient.ts`                     | `sendEmote`, `player-emote` handling, `emote-rate-limited` feedback                      |
| `apps/web/src/state/useRoomStore.ts`                 | `latestEmotes`, `setPlayerEmote`, cleanup on welcome/leave/disconnect                    |
| `apps/web/src/game/loaders/assetManifest.ts`         | `wave` entry, path maps, manifest/export additions, Wave clip role                       |
| `apps/web/src/game/loaders/assetManifest.test.ts`    | 15 paths, Wave entry, shared wave path for both presets, required clip                   |
| `apps/web/src/game/scene/characterAnimation.ts`      | Wave role/source/prepared clip, optional loading, `advanceWavePlayback`                  |
| `apps/web/src/game/scene/characterAnimation.test.ts` | Wave role/preparation/optional behavior, one-shot/movement state tests                   |
| `apps/web/src/game/scene/CharacterModel.tsx`         | `emote` prop, optional Wave boundary/action, one-shot/cancel/return, no per-frame state  |
| `apps/web/src/game/scene/Characters.tsx`             | Pass `latestEmotes` for local/remote; NPCs omit the prop                                 |
| `apps/web/src/ui/hud/ZoomControls.tsx`               | Render `EmoteButton` above the zoom actions in the existing right stack                  |
| `apps/web/src/styles/hud.css`                        | `.emote-button` styles, 44 px target, responsive label hiding, focus/disabled states     |
| `scripts/container-smoke.mjs`                        | Real WS emote probe: broadcast, rate limit, unjoined, invalid, late join, no move change |
| `THIRD_PARTY_NOTICES.md`                             | Wave row, source/license/modifications, updated date                                     |
| `docs/game/characters.md`                            | Wave runtime, remote/late-join behavior, nine GLBs, fallback, no emote library           |
| `docs/game/controls.md`                              | Wave control row, online/cooldown behavior, accessibility/copy                           |
| `docs/game/hud.md`                                   | Emote in the right action stack, responsive labels, accessibility, copy                  |
| `docs/game/systems.md`                               | Wave override, server rate limit/broadcast, remote behavior, roadmap status              |
| `docs/game/roadmap.md`                               | Wave delivered; other emotes remain planned                                              |
| `docs/game/README.md`                                | In-this-build Wave mention; future-season wording "more emotes"                          |
| `docs/technical/networking.md`                       | Message rows, rate limit/error code, v1 rationale, broadcast/late-join behavior          |
| `docs/technical/architecture.md`                     | Emote data flow/trust boundary, current visual pipeline, server-source change            |
| `docs/technical/rendering-performance.md`            | Wave clip/action, one-shot/cancel, optional NPC load, no per-frame state, actual budgets |
| `docs/technical/testing.md`                          | New suites/commands, WS probe, manual emote checks, current counts                       |
| `docs/technical/assets-licensing.md`                 | Wave source/commands/output size/hash/clip, inventory count, intake/notice               |
| `docs/reviews/TASK-006/evidence.md`                  | Create with exact commands, results, hashes, screenshots or notes                        |

### Explicitly untouched

| Path / area                                                               | Reason                                                                           |
| ------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| `apps/api/src/**`                                                         | No HTTP API or matchmaking change                                                |
| `apps/game-server/src/index.ts` / Worker route                            | Existing room path and origin/admission flow unchanged                           |
| `apps/web/src/net/useRoomConnection.ts`                                   | Join/profile debounce and connection lifecycle unchanged                         |
| `apps/web/src/game/scene/Avatar.tsx`                                      | Procedural fallback unchanged                                                    |
| `apps/web/src/game/scene/characterTint.ts`                                | No tint/material change                                                          |
| `apps/web/src/game/scene/PlazaScene.tsx`                                  | Characters are already mounted                                                   |
| `apps/web/src/game/settings/GraphicsConfig.ts`                            | Graphics tiers/LOD values are TASK-005-owned; no Wave change                     |
| `apps/web/src/game/loaders/useAssetGLTF.ts`                               | Existing loader cache/clone/fit helpers are reused                               |
| `apps/web/src/game/loaders/AssetErrorBoundary.tsx`                        | Existing boundary is reused for the nested Wave subtree                          |
| `apps/web/src/game/dev/AssetProbe.tsx`                                    | Dev probe remains as-is                                                          |
| `apps/web/src/ui/Hud.tsx`                                                 | `ZoomControls` already composes the right stack; no new region                   |
| `apps/web/src/ui/hud/TopBar.tsx`, `LeftNav.tsx`, `BottomDock.tsx`         | No top/left/bottom-dock change                                                   |
| `apps/web/src/ui/panels/**`                                               | No panel or Avatar/Settings change                                               |
| `apps/web/src/state/useGameStore.ts`                                      | TASK-005 owns `graphicsAdapter`; TASK-006 reuses the existing toast action only  |
| `apps/web/src/ui/data.ts`                                                 | No fixture/count change                                                          |
| `packages/game-config/src/characters.ts`, `palette.ts`, `world.ts`        | No appearance/world change                                                       |
| `supabase/**`                                                             | No database, migration, or RLS change                                            |
| `package.json`, `pnpm-lock.yaml`                                          | No TASK-006 dependency change; preserve TASK-005's `bench:fps` script if present |
| `compose.yaml`, `Containerfile`, `.containerignore`, `.gitignore`         | No container or ignore change; `assets-src` is already excluded                  |
| `scripts/verify-assets.mjs`                                               | Expected to pass unchanged because it is manifest-driven; see FR-39              |
| `docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md`, `docs/art-direction.md`         | Canonical; no rewrite                                                            |
| `docs/reference/**`                                                       | Canonical reference image; no rewrite                                            |
| `docs/tasks/TASK-006.md`                                                  | Orchestrator-owned; Implementer must not edit                                    |
| `docs/specs/TASK-003-*`, `docs/specs/TASK-004-*`, `docs/specs/TASK-005-*` | Historical/other-task specs; no edits                                            |
| `docs/reviews/TASK-001/**`, `docs/reviews/TASK-003/**`                    | Historical evidence; no edits                                                    |

## 8. Data and API contracts

### 8.1 Protocol types

Code in `packages/game-types/src/index.ts` wins over this summary.

```ts
export const EMOTE_KINDS = ['wave'] as const;
export type EmoteKind = (typeof EMOTE_KINDS)[number];

export type ClientMessage =
  | { type: 'join'; protocolVersion: number; name: string; appearance: AvatarAppearance }
  | { type: 'move'; position: Vec2; rotation: number; moving: boolean }
  | { type: 'profile'; name: string; appearance: AvatarAppearance }
  | { type: 'chat'; text: string }
  | { type: 'ping'; timestamp: number }
  | { type: 'emote'; emote: EmoteKind };

export type ServerMessage =
  | { type: 'welcome'; selfId: string; roomId: string; players: PlayerState[] }
  | { type: 'player-joined'; player: PlayerState }
  | { type: 'player-left'; playerId: string }
  | { type: 'player-moved'; playerId: string; position: Vec2; rotation: number; moving: boolean }
  | { type: 'player-profile'; playerId: string; name: string; appearance: AvatarAppearance }
  | { type: 'player-emote'; playerId: string; emote: EmoteKind; at: number }
  | { type: 'chat'; message: ChatMessage }
  | { type: 'pong'; timestamp: number }
  | { type: 'error'; code: string; message: string };

export const PROTOCOL_VERSION = 1;
```

`PlayerState`, `RoomSnapshot`, `AvatarAppearance`, `ChatMessage`, and `ConnectionStatus` are
unchanged.

### 8.2 Validation

```ts
export const emoteSchema = z.enum(EMOTE_KINDS);

export const emoteMessageSchema = z.strictObject({
  type: z.literal('emote'),
  emote: emoteSchema,
});

export const playerEmoteMessageSchema = z.strictObject({
  type: z.literal('player-emote'),
  playerId: z.string().min(1).max(64),
  emote: emoteSchema,
  at: z.number().int().positive(),
});
```

- `{ type: 'emote', emote: 'wave' }` is accepted.
- `'dance'`, `''`, `null`, `1`, a missing value, an extra `playerId`, an extra `at`, and any other
  unknown key are rejected.
- `{ type: 'player-emote', playerId: 'p', emote: 'wave', at: 123 }` is accepted.
- A missing/unknown emote, missing player ID, non-integer/non-positive `at`, and unknown keys are
  rejected.
- `parseClientMessage` and `parseServerMessage` keep their `Message | null` signatures. Invalid
  input returns `null`, not a thrown error.

### 8.3 Server behavior and error code

`SocketAttachment` gains `lastEmoteAt: number` (initialize `0`, reset `0` on join). The room stores
it with `ws.serializeAttachment` after every accepted emote so it survives hibernation. A
hibernated attachment created before the field existed is normalized to `0` when read, so a deploy
does not leave existing sockets permanently unable to wave.

`canSendEmote`:

```ts
export function canSendEmote(lastEmoteAt: number, now: number): boolean {
  if (!Number.isFinite(lastEmoteAt) || !Number.isFinite(now)) return false;
  if (lastEmoteAt <= 0) return true;
  if (now < lastEmoteAt) return false;
  return now - lastEmoteAt >= ROOM_LIMITS.emoteCooldownMs;
}
```

`ROOM_LIMITS.emoteCooldownMs` is `2000`. The `emote` case:

1. Uses the existing join guard and the already-parsed `emote`.
2. Computes `now = Date.now()`.
3. If `canSendEmote` is false, sends `{ type: 'error', code: 'emote-rate-limited', message:
'Please wait before waving again' }` to the sender and returns. No broadcast, no state change,
   socket stays open.
4. Otherwise sets `attachment.lastEmoteAt = now`, serializes the attachment, and calls
   `this.broadcast({ type: 'player-emote', playerId: attachment.player.id, emote: parsed.emote,
at: now })` with no `except` argument. Every joined socket, including the sender, receives it.
5. Does not mutate `attachment.player.position`, `rotation`, `moving`, `name`, or `appearance`.

| Item                | Contract                                                       |
| ------------------- | -------------------------------------------------------------- |
| Author              | Server attachment `playerId`; never a client-supplied ID       |
| Timestamp           | Server `Date.now()`; client uses it for ordering only          |
| Cooldown            | 2000 ms per socket, serialized in the attachment               |
| Broadcast audience  | Joined sockets only; includes the sender                       |
| Rate-limit error    | `emote-rate-limited`; socket stays open                        |
| Invalid input       | Existing `invalid-message`; no broadcast                       |
| Unjoined input      | Existing `join-required`; no broadcast                         |
| Player-state change | None                                                           |
| Wire cap            | Existing 8 KiB UTF-8 cap; emote messages are a few dozen bytes |
| New storage         | None beyond `lastEmoteAt` in the socket attachment             |

### 8.4 Protocol version decision

`PROTOCOL_VERSION` stays `1`.

- The current client parses every server frame with `parseServerMessage`; an unknown type fails the
  strict union and returns `null`; `roomClient` ignores a `null` result. An old client that has never
  heard of `player-emote` therefore drops it silently instead of crashing.
- `player-emote` is never sent unsolicited. It exists only after a client sends the new `emote`
  message, which an old client never sends. Old clients in a mixed room are unaffected; new clients
  see waves from other new clients.
- No existing field, join field, validation default, or semantic changes. `welcome` and
  `PlayerState` are byte-compatible.
- A version bump would make every old client fail the exact-equality join check with
  `protocol-mismatch` and close `4001` — a disruptive change with no state or security benefit.
- The new client message is not forward-compatible with an old server: an old server rejects it as
  `invalid-message` and no wave plays. The prototype ships client and server together; deploy the
  server first, then the web client. New server + old client is safe; new client + old server only
  loses the new feature.

### 8.5 Room store

```ts
export interface PlayerEmoteState {
  emote: EmoteKind;
  at: number;
  revision: number;
}

interface RoomState {
  // existing fields unchanged
  latestEmotes: Record<string, PlayerEmoteState>;
  emoteRevision: number;
  setPlayerEmote: (playerId: string, emote: EmoteKind, at: number) => void;
  // existing actions unchanged
}
```

`emoteRevision` is the last assigned store-level revision counter. `setPlayerEmote` increments it
only for an accepted emote and copies the new value into the player's entry. `setWelcome` and
`clearRoster` clear `latestEmotes` but leave `emoteRevision` untouched.

Rules:

| Input/event                                 | Result                                                      |
| ------------------------------------------- | ----------------------------------------------------------- |
| First valid emote for a player              | Store `{ emote, at, revision: nextEmoteRevision }`          |
| Newer valid emote                           | Store `{ emote, at, revision: nextEmoteRevision }`          |
| `at` equal to or older than the stored `at` | Ignore; no revision increment, no replay                    |
| `at` non-finite or <= 0                     | Ignore                                                      |
| `setWelcome`                                | Clear the whole map; keep `emoteRevision`; no emote history |
| `removePlayer` / `player-left`              | Delete that player's entry                                  |
| `clearRoster` / disconnect                  | Clear the whole map; keep `emoteRevision`                   |
| Persistence                                 | None; the map is in-memory only                             |
| Bounds                                      | At most the current room roster (10 players)                |

`PlayerState` and `welcome` do not carry emote data. A late joiner receives an empty map.

### 8.6 Client flow

- `sendEmote(emote)` returns `false` when not joined, the socket is not open, or
  `bufferedAmount > 64 * 1024`; otherwise it sends the message and returns `true`.
- `player-emote` is accepted only for `selfId` or a player currently in `players`; unknown authors
  are ignored to prevent ghost entries.
- The local avatar does not animate on click. It waits for the server echo, so a rejected or lost
  request produces no animation.
- The HUD cooldown is a local convenience using the same 2000 ms constant; the server remains the
  authority. A server `emote-rate-limited` response shows the localized cooldown copy.
- Late joiners and reconnects have no replay because the welcome contains no emote data and the map
  is cleared.

### 8.7 Character model contract

```ts
export type CharacterClipRole = 'Idle' | 'Walk' | 'Run' | 'Wave';

export interface CharacterAnimationSources {
  readonly idle: readonly THREE.AnimationClip[];
  readonly walk?: readonly THREE.AnimationClip[];
  readonly run?: readonly THREE.AnimationClip[];
  readonly wave?: readonly THREE.AnimationClip[];
}

export interface PreparedCharacterClips {
  readonly Idle: THREE.AnimationClip;
  readonly Walk?: THREE.AnimationClip;
  readonly Run?: THREE.AnimationClip;
  readonly Wave?: THREE.AnimationClip;
}

export interface CharacterEmoteTrigger {
  readonly emote: EmoteKind;
  readonly revision: number;
}

export interface CharacterModelProps {
  appearance: AvatarAppearance;
  motion?: MutableRefObject<MotionState>;
  scale?: number;
  lod?: CharacterLod;
  emote?: CharacterEmoteTrigger | null;
}
```

- `emote === undefined`: NPC/non-emote-capable; do not load or create the Wave action.
- `emote === null`: emote-capable, no trigger yet; load the Wave asset and action.
- A new `revision` starts/restarts Wave; the same revision does nothing.
- The initial revision is recorded at mount; a remount with an existing store entry does not replay.
- Wave is loaded per emote-capable character through the existing GLB cache; the file is shared by
  Remy, Kate, and all remote instances. NPCs do not request it.
- A trigger that arrives before the Wave action is ready (asset still loading or unavailable) is
  consumed: its revision is recorded, and it is not queued for later playback. The next newer wave
  can trigger normally.
- `CharacterClipDecision.clip` remains the locomotion subset (`Idle | Walk | Run`); Wave is not
  returned by `selectCharacterClip` or `resolveAvailableClip`.

### 8.8 Wave playback state

```ts
export interface WavePlaybackState {
  readonly active: boolean;
  readonly elapsed: number;
}

export function advanceWavePlayback(
  state: WavePlaybackState,
  moving: boolean,
  delta: number,
  duration: number,
): WavePlaybackState;
```

| Input                                             | Output                                      |
| ------------------------------------------------- | ------------------------------------------- |
| `active === false`                                | Return the same state (no allocation)       |
| Active and `moving === true`                      | Inactive, `elapsed: 0` (movement cancels)   |
| Active, stationary, `elapsed + delta < duration`  | Active with the advanced elapsed            |
| Active, stationary, `elapsed + delta >= duration` | Inactive, `elapsed: 0`                      |
| `duration` non-finite or <= 0                     | Inactive, `elapsed: 0`                      |
| Negative delta                                    | Clamp to `0`; never move time backwards     |
| Delta above `0.05`                                | Clamp to `0.05`; no tab-stall catch-up jump |

The mixer uses `THREE.LoopOnce`, one repetition, `clampWhenFinished = true`, and a 0.2 s crossfade
in and out. `CharacterClipDecision` remains the locomotion decision; Wave is an override selected
by the playback state, not by `selectCharacterClip`.

### 8.9 Asset manifest

| Entry  | Path                                 | `clipRole` | `requiredClips` |
| ------ | ------------------------------------ | ---------- | --------------- |
| `wave` | `/assets/models/animations/wave.glb` | `Wave`     | `['Wave']`      |

`CHARACTER_MODEL_ASSETS.remy.wave` and `.kate.wave` both equal
`/assets/models/animations/wave.glb`. `ASSET_MANIFEST.animations.wave` and `ASSET_PATHS.wave` are
added. `ALL_ASSET_ENTRIES` gains the entry, so the file count rises from 14 to 15 and the verifier
checks it automatically. The Quaternius humanoid, bench, grass, and HDRI entries are unchanged. The
prepared-clip cache key and the nested Wave boundary reset key include the Wave path, so switching
presets cannot reuse a Wave clip prepared against another skeleton.

Expected output properties:

| Property    | Requirement                                                             |
| ----------- | ----------------------------------------------------------------------- |
| Container   | glTF 2.0 binary (`.glb`)                                                |
| Content     | One animation clip named `Wave`; no meshes, skins, textures, or cameras |
| Duration    | The source's 4.733333 s; no trim is required in this task               |
| Extensions  | No required extension; if any appears, stop and escalate                |
| Size        | Under 5 MiB; expected tens to low hundreds of KB; record actual         |
| SHA-256     | Record the actual output hash; do not reuse the source hash             |
| Source hash | `82adef6083ad56951d27b3d37c2c3e6b874cb0e800b832b0eccff53cad7efd02`      |

### 8.10 i18n keys

| Key                      | Spanish                                    | English                              |
| ------------------------ | ------------------------------------------ | ------------------------------------ |
| `emote.wave`             | `Saludar`                                  | `Wave`                               |
| `emote.wave.cooldown`    | `Espera un momento para volver a saludar.` | `Wait a moment before waving again.` |
| `emote.wave.unavailable` | `Conéctate a la plaza para saludar.`       | `Join the plaza to wave.`            |

`MessageKey = keyof typeof es`; `en` is a `Record<MessageKey, string>`, so a missing English key is
a type error. No new UI string is hardcoded in TSX.

### 8.11 HUD contract

- **File:** `apps/web/src/ui/hud/EmoteButton.tsx`; rendered from
  `apps/web/src/ui/hud/ZoomControls.tsx` as the first child of `.hud-zoom`, above `.zoom-actions`.
- **Class:** `emote-button`; label span `emote-button__label`; icon from `lucide-react` with
  `aria-hidden="true"`. Because `.hud-zoom` is pointer-transparent, the button sets
  `pointer-events: auto` like the existing `.zoom-actions` children.
- **Name:** `aria-label={t('emote.wave')}`; an optional `title` may repeat it for mouse users.
- **State:** no `aria-pressed`; `aria-disabled` is `true` while cooling down or while room status is
  not `online`. A blocked activation shows the relevant toast; the existing `Toast` component is the
  single polite `role="status"` region, so no second live region is added.
- **Cooldown:** starts only after `sendEmote` returns `true`; duration
  `ROOM_LIMITS.emoteCooldownMs`; cleared by a single `setTimeout` and on unmount.
- **Responsive:** visible label above 600 px; icon-only 44 × 44 px at 600 px and below. No new
  absolute-position layer, no horizontal overflow at 390 × 844.
- **Focus:** inherits the existing `:focus-visible` 3 px outline; no focus removal.

## 9. Security considerations

- **Server authority.** The client sends only the closed `'wave'` enum. The server stamps the
  player ID from the socket attachment and the timestamp from `Date.now()`; it never accepts a
  client player ID, name, position, or animation name. A spoofed `playerId`/`at` or an arbitrary
  emote fails the strict schema before the switch.
- **No arbitrary assets.** The emote value is not used to build a URL or file path. The renderer maps
  the closed `'wave'` value to the fixed manifest path. There is no user-supplied animation name,
  GLB URL, or cross-origin fetch.
- **Rate limiting and amplification.** A per-socket 2000 ms cooldown bounds each client to at most
  0.5 accepted emotes/s. The room admits at most 10 players and broadcasts only to joined sockets,
  so a full room produces at most about 5 small broadcasts/s from emotes. Excess requests receive
  `emote-rate-limited` without a broadcast; the socket stays open. No cooldown bypass via duplicate
  messages, binary frames, or unknown keys.
- **Admission and wire limits unchanged.** The join gate, room cap, pending/total socket caps,
  8 KiB UTF-8 frame cap, origin allowlist, movement clamp, chat cooldown, and movement token bucket
  are unchanged. The new message is far below the cap.
- **State bounds.** `latestEmotes` is bounded by the roster and cleared on welcome/leave/disconnect.
  The server does not persist emotes. There is no new Durable Object storage key, Supabase table,
  migration, or RLS policy.
- **No secrets.** No `.env`, `.dev.vars`, JWT, service-role key, asset credential, or provider token
  is introduced. The client receives only the existing `VITE_*` values and the existing room URL.
- **Diagnostics.** The server's `emote-rate-limited` `message` is a fixed internal English string;
  the client maps the code to localized copy. The server never sends stack traces or internal
  details.
- **Cost boundary.** No paid service, trial, card, CDN, or paid asset. The Wave source is the
  existing user-provided Mixamo file; only the optimized derivative ships with attribution.
- **Abuse considerations.** Emote spam is visual only and cannot move a player, change appearance,
  grant currency/inventory, or admit a socket. A malicious client can still request at most the
  cooldown rate; the existing room caps bound the room-wide rate.

## 10. Free-tier and deployment impact

| Area                    | Task use                                                                  | Free-tier / deployment impact                                                                   | Guardrail                                                                 |
| ----------------------- | ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Static web assets       | One animation-only GLB, expected well under 1 MiB                         | Small increase in the existing static footprint; same-origin serving unchanged                  | Existing 5 MiB/file and 15 MiB total verifier budgets; record actual size |
| Cloudflare Workers      | No new route; `PlazaRoom` handles one small message per accepted emote    | Existing Worker/DO traffic class; no new provider or plan                                       | 2000 ms per-socket cooldown; 10-player room cap; 8 KiB frame cap          |
| Durable Objects         | `lastEmoteAt` in the serialized socket attachment; one broadcast per wave | At most ~0.5 accepted emotes/s per player and ~5 broadcasts/s in a full room; negligible        | No new storage key; cooldown survives hibernation; verify current quotas  |
| Supabase                | No use                                                                    | None                                                                                            | No migration, query, or RLS change                                        |
| GitHub repository       | One new GLB; raw `waving.fbx` stays ignored                               | Small repository increase; no Git LFS                                                           | `assets-src/` stays ignored; only the optimized file is tracked           |
| Container image         | Adds the one public GLB; no build-tool dependency                         | Small image/build-context increase                                                              | `.containerignore` unchanged; assets are baked from source                |
| CDN / R2 / paid service | Not used                                                                  | None                                                                                            | No new provider, card, or trial                                           |
| Offline preparation     | Assimp and glTF Transform run once, outside the app build                 | No runtime/build quota; free/MIT tooling                                                        | Do not add to `package.json` or CI; record commands and hashes            |
| Protocol compatibility  | Additive `player-emote`; v1 retained                                      | New server + old client is safe (old client ignores); new client + old server loses the feature | Deploy server first, then web; no version bump                            |

Zero-cost verification: no paid asset, service, dependency, trial, or card is introduced. The only
network additions are the existing WebSocket message and one same-origin static GLB. Free-tier
quotas are not guarantees; verify the current Cloudflare limits before deployment rather than
copying a quota into docs.

## 11. Acceptance criteria (testable)

- [ ] **AC-01 — Protocol shape and version.** `EMOTE_KINDS` is exactly `['wave']`; `EmoteKind` is
      `'wave'`; `ClientMessage` has exactly `{ type: 'emote'; emote: EmoteKind }`; `ServerMessage`
      has exactly `{ type: 'player-emote'; playerId; emote; at }`; `PROTOCOL_VERSION` is `1`;
      `PlayerState` and `welcome` have no emote field.
- [ ] **AC-02 — Validation accepts and rejects.** `parseClientMessage` accepts
      `{type:'emote', emote:'wave'}` and rejects `'dance'`, missing, `null`, numeric, extra
      `playerId`/`at`, and unknown keys. `parseServerMessage` accepts a valid `player-emote` and
      rejects missing/unknown emote, missing player ID, and non-integer/non-positive `at`.
- [ ] **AC-03 — Server authority and broadcast.** `PlazaRoom` uses the attachment player ID and
      `Date.now()`, broadcasts `player-emote` to all joined sockets including the sender, sends
      nothing to unjoined sockets, and does not change position, rotation, moving, name, or
      appearance.
- [ ] **AC-04 — Cooldown.** `ROOM_LIMITS.emoteCooldownMs` is `2000`; `canSendEmote` allows the
      first, rejects at 1999 ms, allows at 2000 ms, rejects invalid/backwards timestamps; a second
      emote inside the window returns `emote-rate-limited`, broadcasts nothing, and leaves the
      socket open.
- [ ] **AC-05 — Version safety.** The spec's v1 rationale matches the actual client behavior:
      `parseServerMessage` returns `null` for an unknown type and `roomClient` ignores it; no
      existing message field or join check changes; the docs record the server-first deploy order.
- [ ] **AC-06 — Store.** The room store records the latest emote per player with a store-level
      monotonic revision that survives map clears, ignores stale/duplicate/invalid timestamps,
      clears on welcome and disconnect, and deletes on leave; the map is not persisted and
      `PlayerState` is unchanged.
- [ ] **AC-07 — HUD control.** A native Wave button exists in the right `.hud-zoom` stack above the
      zoom actions, with a visible label above 600 px, a 44 × 44 px icon target at 600 px and below,
      a visible focus outline, an i18n accessible name, `aria-disabled` (not `aria-pressed`) when
      offline/cooling, and polite toast feedback. Both locales resolve all new keys.
- [ ] **AC-08 — Local authoritative behavior.** Clicking Wave sends `emote`; the local avatar does
      not animate until the server echo; the button enters a 2 s cooldown; a second click inside
      the cooldown sends nothing and shows the cooldown copy; in local/offline mode it shows the
      unavailable copy and sends nothing.
- [ ] **AC-09 — Remote and late join.** In a room with two clients, A's wave plays on A and B; B
      sees A's wave once; a client joining after A's wave sees no replay; A and B do not receive a
      `player-moved` or appearance change from the emote.
- [ ] **AC-10 — Animation.** Wave loads from `/assets/models/animations/wave.glb`, plays once with
      `LoopOnce`/clamp and a 0.2 s crossfade, and returns to Idle/Walk/Run; a new accepted wave
      restarts it; movement cancels it immediately; a remount or LOD return does not replay it.
- [ ] **AC-11 — Optional failure and base fallback.** Blocking `wave.glb` leaves the character
      rendering Idle/Walk/Run (Wave disabled, no crash); blocking the character/idle/walk/run assets
      still produces the existing procedural `AvatarModel` fallback; LOD thresholds/count/shadows
      are unchanged by TASK-006 (TASK-005's final tier values remain).
- [ ] **AC-12 — NPCs and performance.** NPCs do not load or create the Wave action and remain on
      Idle; no per-frame React state is added; `useFrame` does not call a setter; the emote store
      write is event-driven; movement remains about 10 Hz and the 8 KiB cap is unchanged.
- [ ] **AC-13 — Asset quality.** `wave.glb` exists at the exact path, is glTF 2.0, contains one
      `Wave` clip and no meshes/textures/cameras, has no required extension outside the allowlist,
      is under 5 MiB, and has its actual SHA-256 and size recorded in evidence and
      `assets-licensing.md`.
- [ ] **AC-14 — Attribution and verifier.** `THIRD_PARTY_NOTICES.md` lists `Wave`, `wave.glb`,
      Mixamo (Adobe), the source, license, and modifications; `node scripts/verify-assets.mjs`
      passes and its output includes the new file and clip.
- [ ] **AC-15 — i18n purity.** No hardcoded new user-facing prose is added to TSX; `emote.wave`,
      `emote.wave.cooldown`, and `emote.wave.unavailable` exist in both `es` and `en`; switching
      locale updates the control and feedback.
- [ ] **AC-16 — Security and scope.** No arbitrary animation name/URL, client player ID, position,
      economy, inventory, ownership, reward, database, RLS, secret, paid service, or new dependency
      is introduced; the new message and broadcast are bounded; `pnpm-lock.yaml` is unchanged and
      `package.json` gains no TASK-006 dependency or script (TASK-005's `bench:fps` script may
      remain).
- [ ] **AC-17 — Automated tests.** Validation, `canSendEmote`, room store, Wave preparation/playback,
      and asset manifest tests are added/updated and pass; the container smoke probe covers valid
      broadcast, cooldown rejection, unjoined rejection, invalid emote rejection, and late join.
- [ ] **AC-18 — Documentation.** Section 14 docs are updated with accurate current/prototype/future
      language; `npx pnpm docs:check` and `npx pnpm format:check` pass; canonical and historical
      files are not rewritten; `docs/tasks/TASK-006.md` remains Orchestrator-owned.
- [ ] **AC-19 — Full gate.** `npx pnpm check` passes (format, docs, lint, typecheck, test, build), or
      the exact blocker is reported with the command/output.
- [ ] **AC-20 — Container.** A cold `podman compose up --build -d` starts the stack; `web`, API, and
      game-server health; room join; `wave.glb` HTTP 200; and
      `podman compose --profile test run --rm check` + `smoke` pass. The implementation diff is
      rebased after TASK-005 and does not revert its performance work.

## 12. Test scenarios

### TS-01 — Protocol and validation unit tests

1. Run `npx pnpm --filter @the-simsis/validation exec vitest run src/index.test.ts`.
2. Expected: valid `{type:'emote', emote:'wave'}` parses; `'dance'`, missing, `null`, numeric,
   extra `playerId`/`at`, and unknown keys fail; valid `player-emote` parses; missing/unknown
   emote, missing player ID, and invalid `at` fail; existing join/move/profile/chat/server cases
   still pass.

### TS-02 — Cooldown and room WS probe

1. Run `npx pnpm --filter @the-simsis/game-config exec vitest run src/gameplay.test.ts`.
2. Expected: `canSendEmote` allows the first, rejects at 1999 ms, allows at 2000 ms, rejects
   non-finite/backwards time; existing movement tests pass.
3. With the Compose stack healthy, run `podman compose --profile test run --rm smoke`.
4. Expected: the smoke joins two clients; A sends `emote`; both A and B receive `player-emote` with
   A's server ID, `'wave'`, and a finite positive `at`; A's immediate second emote returns
   `emote-rate-limited` and B receives no second broadcast; an unjoined socket receives
   `join-required`; an invalid emote/extra player ID receives `invalid-message`; a late joiner's
   welcome has no emote and receives no replay; no `player-moved` is triggered by the emote.

### TS-03 — Room store

1. Run
   `npx pnpm --filter @the-simsis/web exec vitest run src/state/useRoomStore.test.ts`.
2. Expected: first entry revision increments; newer entry increments; stale/duplicate/invalid `at`
   ignored; `setWelcome`/`clearRoster` clear the map but keep the revision counter; a new emote
   after a clear has a greater revision than the previous entry; `removePlayer` deletes;
   `PlayerState` shape is untouched.

### TS-04 — Wave preparation and playback state

1. Run
   `npx pnpm --filter @the-simsis/web exec vitest run src/game/scene/characterAnimation.test.ts`.
2. Expected: Wave role is found from a sole `mixamo.com` clip; rotation-only preparation keeps
   quaternions and drops translation/scale; a missing Wave source returns no Wave without throwing;
   the prepared set includes Wave when present; `advanceWavePlayback` cancels on movement, advances
   while stationary, finishes at duration, clamps delta, and handles invalid durations; existing
   Idle/Walk/Run tests still pass.

### TS-05 — Asset manifest and verifier

1. Run
   `npx pnpm --filter @the-simsis/web exec vitest run src/game/loaders/assetManifest.test.ts`.
2. Run `node scripts/verify-assets.mjs`.
3. Expected: 15 paths with no duplicates; `wave` path/clip role/required clip; both presets map to
   the same Wave path; the verifier reports `wave.glb`, one clip, no unsupported extension, file
   under 5 MiB, total under 15 MiB; the notices mention title/author/source/license/basename.

### TS-06 — Two-tab browser wave

1. Start the stack and open `http://localhost:5173/` in two tabs, both online in `plaza:001`.
2. In tab A, click Wave; observe A and B.
3. In tab B, click Wave; observe both.
4. Expected: A's avatar waves once in both tabs after the server echo; B sees the same; no wave on
   a late third tab/reload; A's button enters a 2 s cooldown; a second click inside it does not
   create a second broadcast and shows the cooldown copy; no console errors.

### TS-07 — Movement, completion, and remount

1. In tab A, stand still and click Wave; wait for the clip to finish.
2. Click Wave again and immediately move with WASD.
3. Change the avatar preset, reload, and move away/return to a remote character under LOD.
4. Expected: idle wave returns to Idle after about 4.73 s; movement cancels the wave and resumes
   Walk/Idle without sliding; a preset change/reload does not replay the last wave; LOD return does
   not replay it.

### TS-08 — Fallback, LOD, and NPCs

1. In dev, block or rename `wave.glb`; reload and walk near the characters.
2. Separately block `remy-idle.glb` (or another base asset) and reload.
3. Expected: with Wave blocked, the character still renders/animates Idle/Walk/Run and Wave simply
   does nothing; with a base asset blocked, the procedural `AvatarModel` fallback renders; LOD
   thresholds, count cap, shadows, tags/bubbles, and Diego's scale are unchanged; NPCs stay idle and
   do not request the Wave action.

### TS-09 — HUD accessibility and locales

1. At 1440 × 900 and 390 × 844, switch `ES`/`EN`, tab to the Wave button, and activate it with
   Enter/Space; while offline and while cooling, inspect `aria-disabled` and the toast live region.
2. Expected: visible label at desktop, 44 px icon at mobile, visible focus ring, no `aria-pressed`,
   localized label/cooldown/unavailable copy, no horizontal overflow, no color-only state.

### TS-10 — Docs and full gate

1. Run `npx pnpm docs:check`, `npx pnpm format:check`, `npx pnpm lint`, `npx pnpm typecheck`,
   `npx pnpm test`, `npx pnpm build`, and `npx pnpm check`.
2. Expected: all exit 0; section 14 files are current; no canonical/historical rewrite; the spec
   and evidence paths exist and are linked correctly.

### TS-11 — Container cold start and asset response

1. Run `podman compose up --build -d`; wait for healthy services.
2. Open the web root, join the room, and request
   `http://localhost:5173/assets/models/animations/wave.glb`.
3. Run `podman compose --profile test run --rm check` and
   `podman compose --profile test run --rm smoke`.
4. Expected: web/API/game-server health 200; room join; Wave GLB 200 with the correct content type
   and size; both test profiles pass; logs show no emote validation or broadcast errors.

## 13. Open questions and assumptions

### Open questions

None blocking. The user decided networked emotes and Wave only; this spec decides the protocol
shape, v1 retention, cooldown, authoritative echo, store shape, HUD placement, animation cancel
policy, optional Wave boundary, asset path, and documentation impact. The only gate is scheduling:
TASK-006 implementation follows TASK-005.

### Assumptions

- **Mixamo license.** The user-provided `waving.fbx` may be used and modified under the same Mixamo
  terms as the existing Remy/Kate assets, with attribution and modification notes.
- **Source identity.** The verified source is the intended full-body Wave: one `mixamo.com` clip,
  4.733333 s, 52 FBX channels, no meshes. No trimming or retiming is required.
- **TASK-005 sequencing.** TASK-005 lands first. Its current spec leaves `CharacterModel`/`Characters`
  untouched, but if its final diff changes them, the contract in §8.7 remains valid and the
  Implementer integrates without reverting its performance work. If TASK-005 already adds an
  emote/protocol message, stop and escalate.
- **Output tooling.** Assimp 6.0.6 and glTF Transform 4.5.1 (or the actual installed versions) can
  produce a glTF 2.0 animation-only GLB with one `Wave` clip. The Implementer records the actual
  versions and hashes.
- **Output size.** The GLB is expected to be tens to low hundreds of KB; the exact size and SHA-256
  are measured, not prescribed. The 5 MiB/15 MiB verifier budgets are authoritative.
- **Node WebSocket.** The pinned Node 24 runtime in the Compose smoke image provides the global
  `WebSocket`; no new package is needed. If it is unavailable, the Implementer reports the blocker
  rather than adding a dependency.
- **Cooldown boundary.** The client cooldown starts on send and the server cooldown starts on
  receipt; a click exactly at the boundary may receive `emote-rate-limited`. The client shows the
  localized cooldown copy; this is accepted.
- **Old clients.** The prototype has no deployed old client; an old client would ignore
  `player-emote` safely. The server-first deploy order is documented.
- **HUD fit.** The right-edge `.hud-zoom` stack has room for one 44 px/compact pill above the zoom
  buttons at the target viewports; the Implementer verifies 390 × 844 and adjusts only spacing, not
  the region model.
- **Fallback scope.** A missing Wave file disables only the Wave action; base character/idle/walk/
  run fallback remains as today. This is a deliberate optional-asset exception, not a change to the
  base fallback contract.

### Risks and mitigations

| Risk                                                                   | Mitigation                                                                                                                                  |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| TASK-005 final diff touches `CharacterModel`/`Characters` unexpectedly | Sequence after TASK-005; rebase; re-read the new prop/LOD flow; integrate Wave without reverting performance work; escalate on conflict     |
| Wave clip feels too long or awkward                                    | Keep the source 4.73 s for this task; record visual evidence; future tuning is a separate product change                                    |
| Rotation-only retarget misses Kate helper bones                        | Reuse the existing exact/helper remap and drop unresolved tracks; add a pure preparation test and a browser visual check                    |
| Optional Wave boundary hides a real base failure                       | Base boundary still covers character/idle/walk/run; the nested Wave boundary only catches the Wave file; test both blocked cases separately |
| WS smoke becomes flaky or interferes with other clients                | Unique names, explicit timeouts, isolated Compose smoke room, and no assumption about other players; fail with the exact message/code       |
| Old client drops `player-emote`                                        | Expected; document v1 compatibility and server-first deployment; new clients see waves                                                      |
| Cooldown boundary causes a server rejection                            | Client maps `emote-rate-limited` to localized copy; no animation starts without an echo                                                     |
| Asset output/hash differs from the estimate                            | Record actual size/hash from the verifier; keep the 5 MiB/15 MiB budgets; do not claim an unmeasured hash                                   |
| HUD label crowds small screens                                         | Hide the visible label at 600 px and below; keep a 44 px icon + accessible name; verify 390 × 844                                           |
| Applying a stale emote on remount                                      | Record the initial revision; trigger only on a newer revision; no replay on preset change, remount, or LOD return                           |

## 14. Documentation impact

- **Documentation required:** yes
- **Reason:** This change adds a player-facing HUD action, a new client/server message pair, a
  server rate limit and error code, a per-player room-store record, a new animation clip and asset,
  and new licensing/evidence requirements. Current docs explicitly say no emote message is sent,
  that Waving is planned/not delivered, and that the asset set has 14 files/eight character GLBs.
  Those statements become false if not updated. TASK-005 is the documentation baseline for the
  graphics tier, adapter, benchmark, and measured-performance statements; TASK-006 preserves that
  content and adds emote content on top.
- **Game Codex:**
  - `docs/game/characters.md` — update the animation section (Wave source, one-shot override,
    movement cancel, return to Idle/Walk/Run, remote guests, late joiners/no replay), the remote
    guest section, the fallback paragraph (Wave failure disables only Wave; base fallback
    unchanged), the character pipeline count (nine optimized character/animation GLBs including
    `wave.glb`), and the current/next-season wording so Wave is live and "more emotes" remain
    future. Replace stale verifier counts with the actual run recorded in evidence.
  - `docs/game/controls.md` — add a Wave row to "Controls at a glance" (right-edge action stack;
    online only; 2 s cooldown; movement cancels), update the accessibility behavior (native button,
    `aria-disabled`, live feedback, no `aria-pressed`), the mobile note, and the copy table with the
    three `emote.*` keys.
  - `docs/game/hud.md` — add Emote/Wave to the HUD regions table as part of the right action stack
    above zoom; update responsive behavior (label hidden at 600 px and below, 44 px icon), the
    accessibility section, and the new copy; state that the control is an action, not a toggle.
  - `docs/game/systems.md` — replace the "No animation or emote message is sent" statement with the
    current emote flow; add the Wave override/cancel/return rules; document the server cooldown,
    server-stamped author, joined broadcast, offline behavior, and late-join/no-replay rule; update
    the animation status table so Wave is delivered and other emotes remain planned.
  - `docs/game/roadmap.md` — mark Wave delivered (player/remote), move Waving out of "Essential
    planned", and keep sitting/standing and other social emotes planned. Update the status date
    only after the content is verified.
  - `docs/game/README.md` — add Wave to the "In this build" HUD/rooms description and change the
    future-season "emotes" wording to "more emotes"; add a glossary entry only if needed for
    player comprehension. Do not claim an emote library.
  - `docs/game/art-bible.md` — none; the visual direction, palette, character readability, and HUD
    tokens are unchanged. Wave reuses the existing rig and animation language; it is not a new
    visual style.
- **Engineering Manual:**
  - `docs/technical/networking.md` — add `emote` to the client-message table and `player-emote` to
    the server-message table; document the strict enum, server-stamped author/time, 2000 ms
    per-socket cooldown, joined broadcast including the sender, `emote-rate-limited`, no-state
    change, v1 retention rationale, old-client ignore behavior, and server-first deploy order.
    Update the limits/error/verification sections.
  - `docs/technical/architecture.md` — add the emote path to the trust-boundary table and data flow;
    update the visual pipeline row for `CharacterModel`/`characterAnimation`; remove the "server
    source does not change" and "no animation enters the protocol" statements; state that the
    emote is cosmetic and does not alter movement authority.
  - `docs/technical/rendering-performance.md` — document the optional Wave GLB/action, `LoopOnce`
    plus clamp, 0.2 s crossfade, movement cancel, remount/LOD no-replay, optional load for
    emote-capable characters (NPCs skip), and the event-driven store write (not per-frame). Update
    the high-frequency-state table and asset/budget counts with actual verifier values; keep
    TASK-005 performance ownership distinct.
  - `docs/technical/testing.md` — add the new validation/game-config/web suites and the container
    WS emote probe to the current suites/commands; revise "No Durable Object unit harness" to say
    the protocol behavior is exercised by the real Compose WebSocket probe, not a unit harness;
    add manual two-tab, cooldown, movement-cancel, late-join, fallback, locale, focus, and
    small-viewport checks; update counts only from the actual run.
  - `docs/technical/assets-licensing.md` — add `animations/common-gestures/waving.fbx` as the
    source, the exact preparation commands/tool versions, the output `wave.glb` size and SHA-256,
    the `Wave` clip, the no-mesh/no-texture property, the notice row, the updated file count/total,
    and the intake/verification checklist. Keep raw-source exclusion instructions.
  - `docs/technical/persistence.md` — none; no database, query, or RLS path changes.
  - `docs/technical/deployment.md` — none; no deployment topology, provider, workflow, or command
    changes. The protocol deploy order is recorded in `networking.md`; no deployment pipeline
    exists to update.
  - `docs/technical/development.md` — none; prerequisites, setup, and Compose commands are
    unchanged. Asset preparation remains documented in `assets-licensing.md`.
- **ADRs:** none — this is an additive message within the existing room model; it does not change
  the stack, provider, cost, authentication, authorization, persistence, deployment topology, or
  server authority. The v1 decision and its rationale are recorded in
  `docs/technical/networking.md`; if the Orchestrator wants a durable protocol-version policy
  record, that is a separate ADR request.
- **Templates/governance:** none — no template, ownership, documentation-process, `AGENTS.md`, or
  agent-role change. `docs/templates/spec.md` already requires section 14.
- **Root/project docs:**
  - `THIRD_PARTY_NOTICES.md` — required update: add the `Wave` row (author `Mixamo (Adobe)`, source
    `https://www.mixamo.com/`, Mixamo License URL, file `wave.glb`, source `waving.fbx`,
    conversion/optimization/clip-rename/retarget modifications) and update the `Last updated` line.
    Keep all existing notices.
  - `README.md` — none; the project description, setup, and quality commands are unchanged, and no
    root README claim depends on the emote feature.
- **Historical records:**
  - `docs/tasks/TASK-006.md` — Orchestrator-owned. The Implementer must not edit it. The
    Orchestrator records the approved spec, commands, evidence, and reviewer result.
  - `docs/specs/TASK-006-wave-emote.md` — this spec; created for this task. Do not rewrite it after
    approval except for allowed status/typo corrections.
  - `docs/reviews/TASK-006/evidence.md` — create with the exact commands and observed results:
    validation/game-config/web test output, `node scripts/verify-assets.mjs` output with the Wave
    size/SHA-256, the Compose WS probe result (broadcast/cooldown/unjoined/invalid/late join), the
    two-tab browser notes/screenshots, the animation/cancel/fallback/LOD/locale/focus checks,
    `npx pnpm check`, and the cold-container/check/smoke results. The Reviewer verifies it
    independently. Screenshots, if captured, go under `docs/reviews/TASK-006/`.
  - `docs/specs/TASK-003-*`, `docs/specs/TASK-004-*`, `docs/specs/TASK-005-*`,
    `docs/tasks/TASK-001.md`, `docs/tasks/TASK-003.md`, `docs/tasks/TASK-004.md`,
    `docs/tasks/TASK-005.md`, `docs/reviews/TASK-001/**`, and `docs/reviews/TASK-003/**` — no
    edits; they are historical or Orchestrator-owned.
- **Validation:**
  - `npx pnpm docs:check`
  - `npx pnpm format:check`
  - `npx pnpm --filter @the-simsis/validation exec vitest run src/index.test.ts`
  - `npx pnpm --filter @the-simsis/game-config exec vitest run src/gameplay.test.ts`
  - `npx pnpm --filter @the-simsis/web exec vitest run src/state/useRoomStore.test.ts src/game/scene/characterAnimation.test.ts src/game/loaders/assetManifest.test.ts src/ui/data.test.ts`
  - `node scripts/verify-assets.mjs`
  - `npx pnpm typecheck`
  - `npx pnpm test`
  - `npx pnpm build`
  - `npx pnpm check`
  - `podman compose up --build -d`
  - `podman compose --profile test run --rm check`
  - `podman compose --profile test run --rm smoke`
  - Manual: two-tab wave and late join; movement cancel and return; cooldown/offline states;
    `ES`/`EN`; 1440 × 900 and 390 × 844 focus/layout; blocked `wave.glb` and blocked base asset;
    LOD return/no replay; NPC idle; no console/socket errors; no `player-moved`/appearance change
    from an emote.
