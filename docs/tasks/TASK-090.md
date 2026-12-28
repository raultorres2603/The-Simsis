# TASK-090 — Fluid animation: walking again, hands that work and meals at a table

## Status

in-review

## Scope

What the owner asked for on 2026-12-28, after looking at TASK-089: cooking still looked stiff, a single click made
people jog, and eating at a table was broken. Specified in [TASK-090](../specs/TASK-090-fluid-animation.md). It is on
the branch of TASK-089, as asked.

## What changed

- **Added:** the way of a hand (`handPath.ts`), how a body bends (`posture.ts`), shoulders, wrists and a head that go
  with the hands, Shift to jog with the keys, a camera that follows who works on the test page, and a test that plays
  every recipe and errand with the bones of both bodies.
- **Changed:** a click walks at 1.6 m/s and a double click jogs at 3.4; every act of the kitchen, the table and the
  washing up; how cutlery is held and how people lean over a plate; the paces between two pieces of furniture; the
  shares of the first three steps of a recipe (9.5, 7.5 and 10 s instead of 8, 8 and 11: the total is the same).
- **Fixed:** other players were put at each reported place ten times a second instead of moving there, so they
  jerked and their legs did a slow walk at any speed; a double click on the very same point did not jog; people who
  walk could stop for good at the corner of a prop.
- **Removed:** the speed of 5.8 m/s. The server accepts 3.4 at most.

## Evidence

See [the evidence file](../reviews/TASK-090/evidence.md).

## Review and limitations

Self-reviewed; no independent review was made. Known limits are at the end of the evidence file.

## Documentation impact

As listed in section 14 of the specification.
