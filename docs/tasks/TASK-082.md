# TASK-082 — Home delivery: workers, door, boxes, hand truck and unpacking

## Status

in-review

## Scope

Third of four deliveries of the interior editor: what a player buys for the flat is brought, carried in and unpacked by workers, as
specified in [TASK-082](../specs/TASK-082-home-delivery.md).

## What changed

- **Added:** `home_items.installed_at`, `homes.delivery_arrives_at` and `delivery_started_at`, `home_delivery` and
  `home_delivery_start`; `home-delivery-open` and `home-delivery` (protocol 12); the shared plan of the visit; workers, boxes, hand
  truck, rolled rugs, tape on the floor, the sign over the door and the state in the HUD; hands, back and knees that work on
  things.
- **Changed:** purchases are on order until they are installed; the front door is a leaf in a hole of the wall and opens; the editor
  waits while the workers are inside; nothing can hang in front of the front door.
- **Removed:** nothing.

## Evidence

See [the evidence file](../reviews/TASK-082/evidence.md).

## Review and limitations

Self-reviewed by the author against the diff. No independent review.

- Furniture comes out of its box assembled, and a sofa or a bed unfolds, until delivery 4.
- The player and the workers walk through each other, and a big box brushes the furniture in tight corners.
- On Low the workers are silhouettes, as every character there, so their hands are not seen.

## Documentation impact

Required: yes. Updated the pages listed in section 14 of the spec.
