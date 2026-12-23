# TASK-076 — Home editor: furniture, grid and ticket

## Status

in-review

## Scope

First of four deliveries of the interior editor: every account has its own furniture, edits it on a grid and pays for the
changes with one ticket, as specified in [TASK-076](../specs/TASK-076-home-editor.md).

## What changed

- **Added:** `furniture_items`, `home_items`, `home_orders`, `home_layout` and `home_commit`; four `home-` messages (protocol 9);
  the editor with catalog, storage, undo and ticket; 34 products, among them a modular kitchen, appliances, a double bed and
  lamps.
- **Changed:** the room walks by the furniture of each home; the inner walls stand on lines of the grid; the furniture of the
  flat is one mesh per material.
- **Removed:** the kitchen in one piece, replaced by units.

## Evidence

See [the evidence file](../reviews/TASK-076/evidence.md).

## Review and limitations

Self-reviewed by the author against the diff. No independent review.

- Furniture arrives assembled: delivery and assembly are deliveries 3 and 4.
- Appliances cannot be opened or used yet; only their cells are kept free.
- A bed can be used from one long side only.
- With the WebGPU trial the catalog shows icons instead of pictures.

## Documentation impact

Required: yes. Updated the pages listed in section 14 of the spec.
