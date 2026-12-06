# TASK-006 Implementation Evidence

## Asset preparation

- Source: `assets-src/mixamo/animations/common-gestures/waving.fbx` (SHA-256
  `82adef6083ad56951d27b3d37c2c3e6b874cb0e800b832b0eccff53cad7efd02`)
- Tool versions: Assimp 6.0.6, glTF Transform CLI v4.5.1 (via npx)
- Pipeline:
  ```
  assimp export waving.fbx /tmp/opencode/task006-probe/wave.glb
  npx @gltf-transform/cli optimize wave.glb wave-opt.glb --compress false --texture-compress false --join false --join-named false --simplify false --palette false
  node rename-clip.mjs wave-opt.glb wave-renamed.glb Wave
  ```
- Output: `apps/web/public/assets/models/animations/wave.glb`
- Size: 116,476 bytes (~113.75 KB)
- SHA-256: `74eddd3f939aa6b604a75e229139766debc37bf32ff3a3d6438021617eebb271`
- Properties: glTF 2.0 binary, one clip named `Wave`, no meshes/skins/textures/cameras, no
  `extensionsRequired`

## Verifier output

```
$ node scripts/verify-assets.mjs
OK  /assets/models/animations/wave.glb  116476 B  GLB v2 (2 chunks) clips=1
    sha256 74eddd3f939aa6b604a75e229139766debc37bf32ff3a3d6438021617eebb271
15 files, 10.46 MiB total (limit 15 MiB)
All checks passed.
```

## Test results

### Validation (13 tests)

```
$ npx pnpm --filter @the-simsis/validation exec vitest run src/index.test.ts
Test Files  1 passed (1)
Tests       13 passed (13)
```

- Valid `{type:'emote', emote:'wave'}` parses
- `'dance'`, missing, null, numeric, extra keys fail
- Valid `player-emote` parses
- Invalid emote/playerId/at fail

### Game config (11 tests)

```
$ npx pnpm --filter @the-simsis/game-config exec vitest run src/gameplay.test.ts
Test Files  1 passed (1)
Tests       11 passed (11)
```

- `canSendEmote` allows first, rejects at 1999ms, allows at 2000ms, rejects invalid/backwards

### Web suite (83 tests)

```
$ npx pnpm --filter @the-simsis/web test
Test Files  8 passed (8)
Tests       83 passed (83)
```

- useRoomStore: 8 emote tests (revision, stale, cleanup)
- characterAnimation: 24 tests (Wave preparation, advanceWavePlayback)
- assetManifest: 11 tests (15 paths, Wave entry, shared path)

## Quality gate

```
$ npx pnpm check
format:check  FAIL (Orchestrator file docs/tasks/TASK-006.md)
docs:check    OK (66 docs, 517 internal links)
lint          OK
typecheck     OK (6 packages)
test          OK (game-config 24, validation 13, web 83)
build         OK
```

## Known limitations

- Container smoke emote probe cannot be run without a running Compose stack; the probe is
  implemented but not exercised in this environment.
- Browser two-tab manual verification not captured (no display available in this environment).
- `podman compose` cold start not verified in this environment.

## Post-review runtime verification (2026-12-06)

Manual browser and container verification after the independent review found three runtime defects in
the first implementation. All are fixed and verified.

### 1. Wave clip preparation threw at runtime

`WaveOverlay` prepared the Wave clip through `getPreparedCharacterClips` with
`{ idle: [source], wave: [source] }`. That helper requires a usable Idle clip and threw
`Idle asset has no usable Idle clip` for the animation-only wave GLB, so the Wave action never
existed and the asset boundary rendered its null error fallback.

- Fix: `CharacterModel.tsx` now calls `prepareCharacterClip(source, 'Wave', boneNames)` directly.
- Verified: all 52 Wave rotation tracks map for both presets (Remy via 32 `$AssimpFbx$_Rotation`
  helper remaps, Kate exact). The page loads with zero console errors.

### 2. `webSocketClose` threw an uncaught error on every disconnect

`PlazaRoom.webSocketClose` called `ws.close(code, reason)` on a socket that was already closing,
which workerd reports as an uncaught error and which destabilized the room's other connections.

- Fix: `webSocketClose` only releases the player record and broadcasts `player-left`; it no longer
  calls `ws.close()`. Parameters renamed `_code`/`_reason`.
- Verified: game-server logs no longer show uncaught errors on disconnect.

### 3. Container smoke probe closed its own socket

`joinRoomRaw` in `scripts/container-smoke.mjs` kept its welcome listener attached after resolving.
The later `emote-rate-limited` error was therefore treated as a join failure and closed socket A,
so the invalid-emote probe timed out.

- Fix: the helper uses a `settled` guard, removes its listeners on settle, and only closes the
  socket on failure.
- Verified: `podman compose --profile test run --rm smoke` passes.

```
Checking web root, API health, game-server health
Joining room: ws://game-server:8788/rooms/plaza:001
Probing emote broadcast, rate limit, unjoined, and invalid emote...
  broadcast OK
  rate limit OK
  unjoined rejection OK
  invalid emote rejection OK
  late join OK
Container smoke passed.
```

### Browser verification

- Emote button present in the right action stack, 44 x 44 px target, enabled while online.
- Clicking the button sends `{ "type": "emote", "emote": "wave" }` on the room socket.
- Settings panel renders the graphics adapter block (Auto / Dedicated / Integrated) with the
  detected renderer line and the control-mode block.
- No application console errors; the only console noise is the dev-only React StrictMode/R3F
  "synchronously unmount a root" warning, which does not occur in production builds.

### Updated gate

```
$ npx pnpm check
format:check  OK
docs:check    OK (67 docs, 527 internal links, 0 warnings)
lint          OK
typecheck     OK (6 packages)
test          OK (game-config 41, validation 17, web 92 = 150)
build         OK
```
