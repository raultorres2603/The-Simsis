# Task: TASK-010 — Smooth Object Animation Transitions

## Summary

Fix two animation transition bugs when interacting with objects:

1. Character teleports onto bench and collides with it during sit-down animation
2. Character teleports away from bench before stand-up animation completes

## Status

specified — READY for implementation

## Goal

Implement smooth position interpolation during sit-down and stand-up animations using transition states, easing functions, and animation-driven motion. Eliminate teleportation and visual collisions.

## Scope

### In Scope

- Add transition states (`sitting-down`, `standing-up`) to the action state machine
- Implement position interpolation with ease-in-out cubic easing
- Query animation clip durations and use them for transition timing
- Handle interruptions gracefully (cancel sit-down, queue stand-up movement)
- Add tests for transition states, interpolation, and easing
- Update documentation

### Out of Scope

- Changes to animation clips themselves
- Changes to bench/seat positioning
- New action types or interaction patterns

## Constraints

- Must use existing Mixamo animation clips (no new animations)
- Must maintain server-authoritative validation
- Must not break existing action system (Wave, Talk, etc.)
- Must handle edge cases (interruptions, rapid inputs)
- Must pass all existing tests plus new transition tests

## Dependencies

- TASK-009 (Interaction System) — must be completed first
- Animation clips from TASK-009 (SitDown, StandUp)

## Spec

See [`docs/specs/TASK-010-smooth-object-animations.md`](../specs/TASK-010-smooth-object-animations.md)

## Documentation impact

See spec §14 for required documentation updates.

## Implementation

Pending spec approval.

## Review

Pending.

## Verification

Pending.
