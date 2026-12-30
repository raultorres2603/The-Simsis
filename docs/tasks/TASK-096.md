# TASK-096 — Loose clothes and curtains that move as cloth

## Status

Implemented and verified on its branch; not merged or deployed.

## Scope

[Specification](../specs/TASK-096-cloth-simulation.md) · [Evidence](../reviews/TASK-096/evidence.md)

- **Added:** an XPBD cloth solver, 80 garments that use it, curtains and carried clothes as cloth, the generator of their simple meshes, and a test page.
- **Changed:** the motion scheduler has a budget for cloth; skin under loose clothes is drawn.
- **Removed:** the Verlet skirt of TASK-059.

Next: TASK-098 uses the sheet for the blanket and the solver for the pyjamas.
