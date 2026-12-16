# TASK-056 — Navigation Reliability Around Furniture

## Status

in-review

## Goal

Click-to-move and walk-to-seat reach every seat, counter and portal without getting stuck on
furniture. Spec: [TASK-056 spec](../specs/TASK-056-navigation-reliability.md).

## Scope

- Shared navigator with a 0.25-unit body-clearance grid, stuck detection and bounded re-planning.
- Body-clear seat staging points and a scripted step to and from the seat contact.
- Seated players as route blockers; localized "can't get there" message; dev overlay.
- Room movement step and release position that keep the server's copy with the client.

## Out of scope

Movable furniture, walking non-player characters, avoidance between walking players.

## Constraints

- Zero cost, no payment card, no paid service or trial.
- No protocol change, no new dependency.

## Dependencies

None. TASK-057 (animation) is separate and independently testable.

## Spec

- `docs/specs/TASK-056-navigation-reliability.md` — acceptance criteria A1 to A7.

## Documentation impact

- Required: yes
- Spec section: `docs/specs/TASK-056-navigation-reliability.md` §14
- Docs updated/verified: `docs/game/controls.md`, `docs/technical/navigation.md`,
  `docs/technical/architecture.md`, `docs/technical/README.md`,
  `docs/technical/rendering-performance.md`, this record, the spec.
- Evidence: `pnpm docs:check` passed (197 docs, 0 warnings)
- Reviewer result: APPROVED

## Implementation

One agent wrote the spec and the code (no separate Orchestrator or Specifier agents exist here); a
fresh-context agent reviews.

Reproduction before the change (copy of the shipped follower, 60 fps), walks that never finished:

| Map   | Stuck walks  |
| ----- | ------------ |
| plaza | 124 of 234   |
| mall  | 3160 of 9990 |
| mall1 | 1804 of 8991 |

Root causes are listed in the spec, section 2.

A first in-game check found a seat request refused after a long walk. A simulation of the room's
movement over every seat confirmed that the server copy could stop behind furniture, most often
after standing up. With the fix it stayed with the walker in every sampled walk.

## Review

First independent review (2026-12-16): changes required. About one seat walk in four ended too far
from the seat to sit, because the walk stopped within 0.05 of its staging point. Fixed: seat walks
end within 0.001, with a test that failed before the change. Second review: APPROVED.

## Verification

- `pnpm check` (format, docs, lint, typecheck, tests, build): passed on 2026-12-16.
- Sweep in `navigation.test.ts`: every seat, counter and portal reached on the three maps at 60 and
  20 fps, no body centre inside a prop.
- In-game check in the local stack (2026-12-16, one player, local browser): plaza benches, mall
  café, terrace and lounge seats and atrium benches seated with no re-plans. After the room fix, 7
  seat-and-leave walks on mall and mall1 and 4 running walks left the room's position within 0.01
  units of the client, read from a second connection to the room. Armchairs, café chairs, a sofa and
  an atrium bench were included. No two-player visual check was done.

After the review fix, in the running game: six plaza bench walks from starts that failed before all
ended seated, and a click made while stepping out of a seat was followed. A second player then saw
the first one sit down on the same seat spot.

The container smoke test passes after it was updated to the current protocol version and the new
stand position (the seat exit point).

## Open questions / blockers

- None.
