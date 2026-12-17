# TASK-060 — Equipped Outfits for Remote Players and NPCs, Facial Hair

## Status

in-review (protocol, persistence and server changes approved by the owner on 2026-12-17; same
branch and pull request as TASK-059)

## Goal

Other players see what a player has equipped from the shop, NPCs can wear catalog garments, and
characters can have facial hair, using the TASK-059 garment, hair-card and secondary-motion runtime.

## Why it is a separate task

TASK-059 was not allowed to widen the network protocol, the persistence schema or the server
without approval. Today the room payload carries only `appearance` (preset plus six indexes), so the
TASK-059 hairstyle reaches everyone, but equipment does not: remote players and NPCs wear the
default garment builds in their palette colours. Facial hair has no field in `AvatarAppearance`.

## Scope (to confirm before starting)

- Protocol: add the equipped item ids to the player state the room broadcasts. The server reads the
  account's stored equipment itself; the browser sends no item ids.
- NPCs: optional fixed outfits in `characters.ts` (config only).
- Facial hair: a new appearance field (stubble, beard, moustache), schema and validation bump with a
  default for old saves, creator control, hair-card recipes on the jaw.
- Budget: the TASK-059 scheduler already caps simulated characters per tier; outfit builds are
  cached per model, item and tier, so ten players share geometry.

## Out of scope

New shop items, prices or economy changes.

## Constraints

- Protocol, schema and server changes approved (2026-12-17). No deploy or merge.
- No new dependency.

## Dependencies

TASK-059 (wardrobe runtime), TASK-040 (catalog and equipment persistence), TASK-031 (appearance
persistence).

## Spec

- [TASK-060 spec](../specs/TASK-060-outfit-sync-facial-hair.md)

## Documentation impact

- Required: yes
- Updated: `docs/technical/networking.md`, `docs/technical/persistence.md`,
  `docs/technical/architecture.md`, `docs/technical/testing.md`, `docs/game/characters.md`,
  `docs/game/README.md`, `docs/game/hud.md`, `docs/game/vision.md`, this record.

## Verification

- See [evidence](../reviews/TASK-060/evidence.md) for the live two-account session, screenshots,
  the interleaved benchmark and the independent review.
- `npx pnpm check` passes (format, docs check, lint, typecheck, all tests, build).
- Not run: a live deployment, the discrete GPU, the mall map benchmark, a phone.

## Open questions / blockers

- None.
