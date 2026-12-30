# TASK-095 — audit and verification

[Specification](../../specs/TASK-095-bathroom-animations.md). Baseline: `8056b6b` (PR #94).

## Baseline audit

The house probe starts beside the selected fixture. Times are seconds into the probe visit, not into the wash or relief step. Both rigs were captured on the starter plan; the standing variant for Kate is a probe-only edge case, not an act selected by the room.

| Visit and second                                               | Defect or contact observed on the baseline                                                                               |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Shower 12.95                                                   | The tap reach is close, but the scripted motion lifts the hand away from the face of the control.                        |
| Shower 15.00, 17.80, 24.00, 26.00                              | Near-identical overhead scrub with shoulders pinched up and water falling in long parallel streaks. No lather builds up. |
| Shower 20.80, 22.30                                            | Arm roles change abruptly, then the whole avatar starts rotating without individual foot targets.                        |
| Shower 28.00, 30.20                                            | The same deep leg scrub recurs; the hands move from the belly to the knees and immediately into another turn.            |
| Shower 33.50, 34.40                                            | The final face gesture cuts to idle just before the hand reaches for the tap again.                                      |
| Toilet 1.20                                                    | The lid keeps moving after the opening hand has been released by the act.                                                |
| Seated toilet 2.30, 3.55, 4.00                                 | The root rotates and relocates without alternating feet. The separate trousers pop in below the hands and drop away.     |
| Seated toilet 5.30, 6.50, 15.40                                | The hips descend and rise along a shallow arc; the pelvis is near the front rim at the beginning of the seated stretch.  |
| Seated toilet 16.30, 17.00                                     | The trouser prop disappears well before the hands return to the waistband.                                               |
| Standing toilet 5.50                                           | The stream reads as separate dots through the side view.                                                                 |
| Standing toilet 11.55 / seated toilet 19.29 / long visit 24.79 | The hand aims above the actual top of the flush button.                                                                  |
| Standing toilet 13.04 / seated toilet 20.70 / long visit 26.20 | The closing lid has a different time window from the hand.                                                               |

## Captures

The linked contact sheets sample the visit clock at 30 Hz, at 1440 × 900, and are labelled by actor and visit second. Both passes use the same fixed camera option; the baseline worktree only received the development camera change. The capture job was interrupted around a Vite hot reload; some High frames are missing, so this set is not a complete acceptance record.

| Visit              | Low                                                                                                 | High                                                                                                  |
| ------------------ | --------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Shower             | [Before](screenshots/before-shower-low.jpg) · [After](screenshots/after-shower-low.jpg)             | [Before](screenshots/before-shower-high.jpg) · [After](screenshots/after-shower-high.jpg)             |
| Standing toilet    | [Before](screenshots/before-pee-standing-low.jpg) · [After](screenshots/after-pee-standing-low.jpg) | [Before](screenshots/before-pee-standing-high.jpg) · [After](screenshots/after-pee-standing-high.jpg) |
| Seated toilet      | [Before](screenshots/before-pee-seated-low.jpg) · [After](screenshots/after-pee-seated-low.jpg)     | [Before](screenshots/before-pee-seated-high.jpg) · [After](screenshots/after-pee-seated-high.jpg)     |
| Long toilet visit  | [Before](screenshots/before-poo-low.jpg) · [After](screenshots/after-poo-low.jpg)                   | [Before](screenshots/before-poo-high.jpg) · [After](screenshots/after-poo-high.jpg)                   |
| Bathtub regression | [Before](screenshots/before-bath-low.jpg) · [After](screenshots/after-bath-low.jpg)                 | [Before](screenshots/before-bath-high.jpg) · [After](screenshots/after-bath-high.jpg)                 |

The desktop High shower sheets show distinct wetting, hair, leg and rinse positions; the Low seated toilet sheets show the trousers following the hands and settling near the ankles. The desktop Low bathtub sheets show both actors returning to their clothes. These frames do not prove continuous surface contact. The standing stream is obscured from the wide camera by the actor; the probe's wider frames are not evidence of its continuity.

## Verification

- Targeted Vitest invocation across the bathroom, work layer and room/config bathroom suites: **69 passed in 5 files**. It includes both rigs on the seat, midpoint proximity for the lid, button and tap, and the spray proxy intersection test. The existing room tests cover early Finish, restoring room access on disconnect, and join in progress, not the live rendering of those cases.
- `pnpm check`: passed formatting, docs (313 documents, 0 warnings), lint, types, 2,076 tests and build. Build warning: the main web chunk exceeds 1,800 kB. The initial `npx pnpm check` invocation timed out resolving pnpm; the installed pnpm binary ran the full gate.
- Self-review, not independent. The pivots hold foot locations between steps but not the sole's yaw. The rig tests measure palm proximity at selected instants, not end-to-end lid contact or skin penetration. Spray and lather use inexpensive body proxies, not per-triangle collision.
- Expected benchmark: idle house (production build) plus active shower (development probe), interleaved before and after at Low, Medium, High and Ultra, 1440 × 900, DPR 1, adaptive quality off, three matched repeats. Limits: no repeat worse than −5% FPS or +1.5 ms p95. No cap in the benchmark; the game cap stays unchanged.
- Outstanding unless reported separately: matched performance, complete matched visual matrix, and live two-window check including early Finish and disconnect.
