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
