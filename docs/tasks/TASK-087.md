# TASK-087 — Using the furniture: right click, the wardrobe and the kitchen

## Status

in-review

## Scope

The owner asked for furniture that is used: the right click acts and the left one walks, the character is changed only at a wardrobe, and the
kitchen cooks in the way of The Sims 4, with every step seen and the plates to wash. Specified in
[TASK-087](../specs/TASK-087-home-kitchen-and-wardrobe.md).

## What changed

- **Added:** eight recipes that need their furniture, paid by the serving; cooking step by step, with doors, food that is cut, hob and oven that
  light up; servings from the worktop or the fridge; food that goes off with the time connected; dirty plates, washed at the sink or in the
  dishwasher; the kitchen panel and a bar over the scene; protocol 15 and one migration, which also replaces `consume_order`.
- **Changed:** in every map the left click only walks, and the right click or a held finger uses seats, beds, counters, doors and
  boxes. The avatar card and the profile chip take the character to the wardrobe, whose doors open before the editor.
- **Removed:** opening the character editor from anywhere.

## Evidence

See [the evidence file](../reviews/TASK-087/evidence.md).

## Review and limitations

Self-reviewed by the author against the diff, so not independent. Limits are in the evidence.

## Documentation impact

Required: yes. Updated the pages listed in section 14 of the spec, and `docs/game/README.md` and `docs/technical/testing.md`, which described the
left click.
