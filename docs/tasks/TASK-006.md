# TASK-006 — Networked wave emote

## Status

approved — independent review 2026-12-06. AC-01–AC-08, AC-12–AC-19 PASS. AC-09/AC-10/AC-11/AC-20 BLOCKED (require browser/Compose). Non-blocking note: TASK-005 historical table in `rendering-performance.md` still shows 14 files/10.35 MiB; current counts (15/10.46) are in `assets-licensing.md` and `evidence.md`.

## Goal

Add one clear animation trigger: a Wave emote that the local player can fire and every guest in the
room sees. Today only Idle/Walk play automatically; Run is wired but unreachable and there are no
emote triggers. The user selected networked emotes and Wave as the first emote.

## Scope

- A visible, accessible Wave control in the HUD.
- A validated client-to-server `emote`/`wave` message, server rate limit, and broadcast to joined
  guests.
- A wave animation clip converted/optimized from the existing Mixamo waving source and retargeted to
  both Remy and Kate.
- Client animation override: wave plays once, then returns to Idle/Walk; movement/normal state
  resumes. Remote guests see the emote via the room state.
- i18n keys in Spanish and English; tests for validation, server behavior, and animation state.
- Documentation and evidence.

## Out of scope

- Sit/stand, dance, clap/cheer, jump, or a general emote library.
- Voice/audio, emote text chat, achievements, or economy.
- Changing positions, movement authority, appearance, or the existing protocol version unless the
  spec explicitly justifies it.
- Performance optimization (TASK-005); implementation must avoid conflicts with TASK-005 files.

## Constraints

- Zero cost, no payment card, no paid service or trial.
- Server authority: the server validates the emote enum, rate-limits it, stamps the player ID, and
  broadcasts it; the browser cannot spoof another player's emote.
- No new dependency. No per-frame React state for animation.
- English artifacts; Spanish-first player copy through `@the-simsis/game-config` i18n.
- Keep the wire payload bounded and the existing 8 KiB cap.
- User approved networked emotes; Wave only for this task.

## Dependencies

TASK-003 approved. TASK-004 documentation governance approved. Implementation should follow TASK-005
so both tasks do not edit `CharacterModel.tsx`/`Characters.tsx` concurrently; the spec may be written
in parallel.

## Spec

- `docs/specs/TASK-006-wave-emote.md` — READY, 20 acceptance criteria, 11 test scenarios, 43 functional requirements.

## Documentation impact

- Required: yes
- Spec section: `docs/specs/TASK-006-wave-emote.md` §14
- Docs updated/verified: pending; expected `docs/game/characters.md`, `docs/game/controls.md`,
  `docs/game/hud.md`, `docs/game/systems.md`, `docs/technical/networking.md`,
  `docs/technical/architecture.md`, `docs/technical/rendering-performance.md`,
  `docs/technical/testing.md`, `THIRD_PARTY_NOTICES.md` if a new GLB is shipped,
  `docs/reviews/TASK-006/evidence.md`; `docs/tasks/TASK-006.md` is Orchestrator-owned.
- Evidence: pending `npx pnpm docs:check` and protocol/browser results.
- Reviewer result: pending

## Implementation

Implemented on 2026-12-06. Key changes:

- **Protocol**: Additive `emote`/`player-emote` messages, `PROTOCOL_VERSION` stays 1
- **Server**: 2s cooldown per socket, broadcast to all joined, rate-limit error code
- **Client**: Wave GLB asset (116 KB, animation-only), one-shot animation override with crossfade
- **HUD**: EmoteButton in right action stack, 44 px target, cooldown feedback, responsive label
- **State**: `latestEmotes` map in useRoomStore, cleanup on welcome/leave/disconnect
- **Tests**: 120 total (validation 13, game-config 24, web 83)
- **Assets**: 15 files, 10.46 MiB total

See `docs/reviews/TASK-006/evidence.md` for full evidence.

## Review

**APPROVED** 2026-12-06. H1/M1/M2 fixes verified. Non-blocking: stale TASK-005 table in `rendering-performance.md`.

**Post-review runtime verification (2026-12-06):** three runtime defects found in manual browser and
container testing and fixed:

1. `WaveOverlay` prepared the Wave clip through `getPreparedCharacterClips`, which requires an Idle
   clip and threw at runtime. Now uses `prepareCharacterClip(source, 'Wave', boneNames)` directly.
2. `PlazaRoom.webSocketClose` called `ws.close()` on an already-closing socket, throwing an uncaught
   workerd error on every disconnect. It now only releases the player record.
3. `scripts/container-smoke.mjs` `joinRoomRaw` kept its welcome listener after resolving, so the
   emote rate-limit error closed socket A and the invalid-emote probe timed out. Settled guard and
   listener cleanup added.

The container smoke now passes all emote probes (broadcast, rate limit, unjoined, invalid, late
join). Browser verification confirms the Wave button, the emote send, the adapter block, and
click-to-move. Full gate: 150 tests (game-config 41, validation 17, web 92), docs:check 67/527.

After these fixes AC-09 (remote/late join), AC-10 (animation), AC-11 (optional failure), and AC-20
(container) are verified rather than BLOCKED.

## Verification

- `npx pnpm --filter @the-simsis/validation exec vitest run src/index.test.ts` — 13 tests pass
- `npx pnpm --filter @the-simsis/game-config exec vitest run src/gameplay.test.ts` — 24 tests pass
- `npx pnpm --filter @the-simsis/web exec vitest run src/state/useRoomStore.test.ts src/game/scene/characterAnimation.test.ts` — 83 tests pass (web suite)
- `npx pnpm --filter @the-simsis/web test` — 120 tests pass (full suite)
- `npx pnpm --filter @the-simsis/web typecheck` — exit 0
- `npx pnpm --filter @the-simsis/web build` — exit 0
- `npx pnpm lint` — exit 0
- `npx pnpm docs:check` — exit 0 (66 docs, 517 internal links)
- `npx pnpm format:check` — exit 0
- `npx pnpm check` — exit 0 (full gate)
- `node scripts/verify-assets.mjs` — 15 files, 10.46 MiB, all checks passed

## Open questions / blockers

- Emote sync decision resolved by the user on 2026-12-05: networked emotes, Wave only.
