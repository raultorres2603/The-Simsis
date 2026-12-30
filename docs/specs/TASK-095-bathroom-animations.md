# TASK-095 — Continuous shower and toilet animations

## 1. Task and baseline

Branch `feature/task-095-bathroom-animations`, from `8056b6b` (TASK-094, PR #94).

## 2. Problem

The shower repeats gestures and spins over planted feet. The toilet's fixture and cloth can move independently of the hands. See the [audit and verification](../reviews/TASK-095/evidence.md).

## 3. Goal

Make the existing acts read as continuous body movement for both character rigs and for observers.

## 4. Shower

Wet, scrub hair, alternate arms, wash torso and legs, rinse, and drain. Use eased movements between contact poses, alternating support in turns, body-directed spray and foam that fades as it rinses off.

## 5. Toilet

Use one clock for each fixture contact and its motion. Seat the character over the bowl with planted feet; carry the loose trousers at the hands before settling them around the ankles. Render the standing stream as a continuous arc.

## 6. Out of scope

Sleep, bathtub improvements, changes to modesty, room authority, needs, timing, protocol, and HUD copy.

## 7. Implementation

Sample the existing visit plan in the browser. Keep authored motion in the bathroom modules; reuse the work pose/IK layer and existing clothing and fixture props. Draw bounded instanced water and foam without new assets. Use the same probe frames and camera on both revisions.

## 8. Data and API

No stored data or wire format changes. All clients use the same elapsed visit time. The existing Finish/disconnect paths remain authoritative.

## 9. Privacy and security

Do not change the clothing thresholds or the veil. Test full and simple figures and preserve the painted underwear fallback.

## 10. Cost and rollout

No new dependencies, assets, deployment steps, or costs. Roll back via a source revert.

## 11. Acceptance

- Compare both rigs at matched frames for each audited defect, then inspect complete cycles in Low and High and representative desktop/mobile states.
- Check physical contact at the seat, lid, flush button and tap; verify feet stay planted on the seat transition and that cloth follows the hands.
- Verify bathtub dressing, early Finish, reconnect and observer behavior. Keep the existing clothing-coverage and timing tests green.
- Check idle home and active action FPS against the baseline. Each repeat must stay within 5% FPS loss and +1.5 ms p95.

## 12. Verification

Use the house probe, targeted bathroom and work-layer tests, the full `npx pnpm check`, `npx pnpm security:scan` on the committed branch, and the matched browser benchmark. Report the exact commands and unverified cases in the evidence.

## 13. Owner confirmation

The request marks no values as proposals. The existing authored durations and clothing thresholds are retained.

## 14. Documentation impact

- **Documentation required:** yes
- **Game Codex:** update `docs/game/systems.md`.
- **Engineering Manual:** update `docs/technical/rendering-performance.md`.
- **Historical records:** add `docs/tasks/TASK-095.md` and `docs/reviews/TASK-095/evidence.md`.
- **ADRs and deployment:** no changes.
- **Validation:** `npx pnpm docs:check`.
