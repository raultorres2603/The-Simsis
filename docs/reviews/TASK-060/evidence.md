# TASK-060 evidence: outfit sync, NPC outfits and facial hair

Date: 2026-12-17. Machine: Linux laptop, integrated Intel Raptor Lake-S UHD (Mesa, ANGLE OpenGL ES
3.2), headless Chromium with hardware acceleration. The discrete GPU was not used. There is no hosted
environment, so nothing was deployed; the database is the local Supabase stack.

- **Before:** branch `feature/character-realism` at `26bbba7` (TASK-059).
- **After:** the same branch with the TASK-060 changes (uncommitted working tree at capture time).

## 1. Live two-account session (local stack)

Two throwaway accounts in two headless browsers, against the game server and the local database. Run
once before the review fixes and again on the final code.

| Check on the final code                                                  | Result |
| ------------------------------------------------------------------------ | ------ |
| Player A picks Beard and saves; the database row has `facialHair` 3      | pass   |
| After A reloads, the Beard button is still selected                      | pass   |
| B joins: the welcome carries A's `facialHair` 3                          | pass   |
| A's hat, bought outside the app before B joined, reaches B on A's reload | pass   |
| A takes the hat off: B receives the empty head slot without reloading    | pass   |

The hat was bought with a direct database call, so the room was not notified until A reloaded.

Also checked: the Spanish creator control at 1280 px and 390 px wide ("Barba de pocos días" wraps at
390 px), and `supabase/local/verify.sql`: `shop_equipment_json` is executable by `service_role` only
(not by `anon` or `authenticated`).

The only console errors in the development build are five "synchronously unmount a root" messages per
load. A development server of the previous commit prints the same five. The production builds used
for the benchmark had none.

## 2. Screenshots

- [Remote player's outfit](screenshots/remote-player-outfit.jpg)
- [NPC outfits in the plaza](screenshots/plaza-npc-outfits.jpg)
- [Facial hair control, Spanish](screenshots/creator-facial-hair-es.jpg)
- [Stubble, moustache and beard on Remy and Kate](screenshots/facial-hair-styles.jpg)

Visible flaws (checked by eye): the moustache overlaps the lips slightly in Remy's close-up, and
both models show the eyelashes as dark bars. The bars also appear without facial hair, and this
change does not touch eye handling.

## 3. Frame rate: interleaved before/after benchmark

`scripts/benchmark-fps.mjs`, plaza map with its NPCs, `?adaptive=0`, DPR 2, `--no-blur`, 20 s sample,
production builds served by `vite preview` on two ports, three rounds with alternating order. The
script is [`json/bench/run.sh`](json/bench/run.sh); the 24 raw files are in
[`json/bench/`](json/bench/). Medians of the three runs:

| Tier   | Before FPS / p95 ms | After FPS / p95 ms | FPS change | p95 change | Runs (avg FPS) before → after       |
| ------ | ------------------- | ------------------ | ---------- | ---------- | ----------------------------------- |
| Low    | 60 / 17.7           | 60 / 17.6          | 0.0 %      | −0.6 %     | 60, 60, 60 → 60, 60, 60             |
| Medium | 39.2 / 30.6         | 38.6 / 31.8        | −1.5 %     | +3.9 %     | 39.2, 39.2, 39.1 → 38.6, 38.9, 37.8 |
| High   | 22.6 / 49.4         | 21.5 / 49.9        | −4.9 %     | +1.0 %     | 22.8, 22.4, 22.6 → 21.5, 21.5, 24.4 |
| Ultra  | 13.3 / 78.9         | 12.5 / 80.1        | −6.0 %     | +1.5 %     | 13.2, 13.3, 14.5 → 12.5, 12.6, 12.5 |

All tiers are inside the bounds used for TASK-059 (average FPS ≤ 10 % lower, p95 ≤ 15 % higher).
Medium, High and Ultra show a small cost of about 0.6 to 1 FPS in most rounds, probably from the
dressed NPCs (an inference, not measured in isolation). Low is capped by the 60 Hz display, so it
cannot show a cost. All 24 runs: exit code 0, hardware WebGL, no console errors. The machine was not
quiet (other desktop applications were running), and these numbers are not comparable with the
TASK-059 table, which was measured at another time.

## 4. Independent review

A fresh-context reviewer received the acceptance criteria, the diff and the review checklist.
Verdict: pass with minor findings, no blocker. It ran the room end to end in an isolated Workers
runtime, including a hibernation wake, and checked the database permissions. Fixed after the review:

- An unknown equipped item id now shows the default garment instead of dropping the whole message.
- A failed equipment read is retried once.
- A slower, older read is still shown when the newer one fails.
- Stale comments and documentation.

The fixes are covered by tests and the second live session; they were not reviewed again.

Known limits: the moustache overlap above, and a second room of the same account keeps the previous
outfit until it rejoins.

## 5. Tests and checks

- `npx pnpm check` passes: format, docs check, lint, typecheck, tests (game-config 204, validation
  27, game-server 82, web 738) and build.

## 6. Not verified

- A live deployment (none exists). Deploy order: migration, game server, web client.
- The discrete GPU, the mall map in the benchmark, a phone, Safari and Firefox.
- GPU memory over a long session.
