# TASK-042 — Mall Atrium Redesign: A Denser, More Realistic Ground Floor

## Status

Implemented on branch `feature/task-042-mall-atrium-redesign` (from `feature/task-041-life-sim-realism`),
uncommitted at the time of writing. Not merged, not deployed. Spec:
[`docs/specs/TASK-042-mall-atrium-redesign.md`](../specs/TASK-042-mall-atrium-redesign.md).

## Goal

The owner found the TASK-041 mall sparse and unrealistic and supplied a reference render: a dense
cutaway mall with lit storefronts, a glass café pavilion, a sculpture garden, an info desk, a fountain,
a burger food court, a fenced playground, trees, lamp posts and directory totems on cream stone floors.
This task rebuilds the ground floor to that look and brings the first floor in line.

## Scope delivered

- New fixture kinds: `pavilion`, `sculpture`, `infoDesk`, `fountainPool`, `foodKiosk`, `kioskIsland`,
  `playground`, `treePlanter`, `lampPost`, `totem`, `shopWindow`, each built procedurally at all four
  detail levels (`fixtureGeometry.ts`).
- Glass-walled Café Mercat pavilion (and Terraza on floor 1) with a 3.2 m door and glass colliders.
- Atrium sculpture garden (chrome ring, shade trees, clipped hedge), round info desk, fountain pool,
  burger kiosk with tables, tech demo islands, window-shop fronts (invented brands Voltio and Casa
  Brisa), fenced playground, large trees, lamp posts and directory totems.
- Travertine floor texture, inlay bands and brass hairlines, slab-edge fascia, lit storefront strips,
  jambs, brass thresholds, restroom doors, atrium lettering (`AtriumSigns`).
- New material slots `chrome`, `water`, `red`, `taupe`.
- Dev-only `?mallProbe=1` static view for screenshots (no login).
- Unchanged: the five shops, both cafés, drink ordering, seating server rules, stack and costs.

## Decisions

- Layout stays data-first: scene and colliders come from the same fixture catalog.
- Tree crowns may overhang their planter collider; the geometry test checks trunk and planter only.
- Obstacles near the pathfinding sweep stay small (tree planters 0.75 half-extent), because the
  follower test is fragile around square corners.
- No NPC crowd was added by this task.

## Not verified here

Frame rate per tier on a real GPU; the first-floor storefronts got only light-touch consistency
changes; the neighbourhood plan shows the new pavilion rect but no zones for the new decor.

## Documentation impact

- Required: yes
- Docs updated: this record, the spec, `docs/game/world.md`, `docs/game/art-bible.md`,
  `docs/technical/testing.md`, and the TASK-041 status line.
