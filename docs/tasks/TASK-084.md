# TASK-084 — Furniture assembly, piece by piece, and the rest of the catalog

## Status

in-review

## Scope

Last of four deliveries of the interior editor: furniture comes in parts and is put together step by step, by workers for a fee or by the
player, as specified in [TASK-084](../specs/TASK-084-furniture-assembly.md). Fourteen everyday pieces complete the catalog.

## What changed

- **Added:** steps and fee of each piece; the assembly service on the ticket; boxes that wait at home; the player who builds, stops and
  goes on; workers called later; `home-assembly` and `home-assembly-call` (protocol 13); furniture modelled in parts; 14 products.
- **Changed:** wardrobe, cabinets, tables, beds and sofas are made of boards instead of blocks, with the same look; the crew counts the
  time of assembly; the bar of the workers shares its place with the one of the boxes.
- **Removed:** furniture bought from now on no longer unfolds from its box. What was on order before still does.

## Evidence

See [the evidence file](../reviews/TASK-084/evidence.md).

## Review and limitations

Self-reviewed by the author against the diff. The parent agent and the owner review next. Limits are in the evidence.

## Documentation impact

Required: yes. Updated the pages listed in section 14 of the spec.
