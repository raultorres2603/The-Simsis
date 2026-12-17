# TASK-060 — Equipped Outfits for Remote Players and NPCs, Facial Hair

## Status

proposed (approved as a follow-up of TASK-059; not started)

## Goal

Other players see what a player has equipped from the shop, NPCs can wear catalog garments, and
characters can have facial hair, using the TASK-059 garment, hair-card and secondary-motion runtime.

## Why it is a separate task

TASK-059 was not allowed to widen the network protocol, the persistence schema or the server
without approval. Today the room payload carries only `appearance` (preset plus six indexes), so the
TASK-059 hairstyle reaches everyone, but equipment does not: remote players and NPCs wear the
default garment builds in their palette colours. Facial hair has no field in `AvatarAppearance`.

## Scope (to confirm before starting)

- Protocol: add the equipped item ids (or a compact slot → item index) to the player state the room
  broadcasts; the server validates them against the catalog and the account's owned items.
- NPCs: optional fixed outfits in `characters.ts` (config only).
- Facial hair: a new appearance field (stubble, beard, moustache), schema and validation bump with a
  default for old saves, creator control, hair-card recipes on the jaw.
- Budget: the TASK-059 scheduler already caps simulated characters per tier; outfit builds are
  cached per model, item and tier, so ten players share geometry.

## Out of scope

New shop items, prices or economy changes.

## Constraints

- Needs explicit user approval for the protocol, schema and server changes before work starts.
- No new dependency.

## Dependencies

TASK-059 (wardrobe runtime), TASK-040 (catalog and equipment persistence), TASK-031 (appearance
persistence).

## Spec

- None yet. Write `docs/specs/TASK-060-*.md` before implementation.

## Documentation impact

- Required: yes (when implemented)
- Docs to update then: `docs/technical/networking.md`, `docs/technical/persistence.md`,
  `docs/game/characters.md`, this record.

## Open questions / blockers

- User approval of the protocol and schema change.
