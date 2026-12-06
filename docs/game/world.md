# 02 — World and Neighborhood

> **Status:** living
> **Owner:** game-design
> **Last reviewed:** 2026-12-05
> **Source of truth:** `packages/game-config/src/world.ts`
> **Related spec:** `docs/specs/TASK-001-completion.md`, `docs/specs/TASK-003-visual-upgrade.md`, `docs/specs/TASK-004-documentation-system.md`
> **Related code:** `apps/web/src/game/scene/PlazaScene.tsx`, `apps/web/src/game/scene/Ground.tsx`, `apps/web/src/game/scene/Characters.tsx`

> **Player question:** Where can I go, what is around me, and what is walkable?

> **In this build:** The plaza is one bounded outdoor space with a central fountain, a café to the
> northwest, an apartment residence to the northeast, a small house to the southwest, a playground
> to the southeast, trees, flower beds, benches, lamps, paved paths, and a decorative neighborhood
> beyond the walkable edge. The visuals use PBR materials and a 1K HDRI; the walkable rules are
> unchanged.

## The plaza at a glance

| Landmark             | Where it sits                                | What it is for                                               | Current state                                         |
| -------------------- | -------------------------------------------- | ------------------------------------------------------------ | ----------------------------------------------------- |
| Fountain             | Center at `(0, 0)`, radius `3.5`             | The visual anchor of the walkable space                      | Walk-around scenery with PBR stone and animated water |
| Café                 | Northwest, around `(-9.4, -7.05)`            | A social landmark with terrace tables and an awning          | PBR-enhanced visual landmark, not enterable           |
| Residence            | Northeast, around `(10.2, -8.0)`             | A multi-story apartment building                             | PBR-enhanced visual landmark, not enterable           |
| House                | Southwest, around `(-10.2, 8.1)`             | A small home with a porch and garden fence                   | PBR-enhanced visual landmark, not enterable           |
| Playground           | Southeast, around `(10.1, 7.5)`              | Swings and a seesaw on a sand circle                         | Enhanced scenery that blocks movement                 |
| Flower beds          | Four beds around the central ring            | Color and texture in the plaza                               | Instanced flowers; scenery                            |
| Trees and bushes     | Nine trees and seven bushes around the edge  | Shade, cherry-blossom accents, and skyline framing           | Enhanced procedural canopies; they do not block       |
| Benches and lamps    | Three benches and four lamp posts            | Rest points and street detail                                | `bench.glb` benches; tiered lamp point lights         |
| Paved paths          | Café, house, playground, and plaza entrances | Connect the landmarks and read as walkable routes            | Procedural pavement albedo/normal/roughness           |
| Distant neighborhood | Beyond the plaza, around ±25 units           | Roads, houses, and moving cars that make the edge feel alive | Decorative only                                       |

The exact positions, scales, and materials live in the scene components under
[`apps/web/src/game/scene`](../../apps/web/src/game/scene). If this table and the scene disagree, the
scene is correct.

## What is walkable

The walkable world is a 27 × 27 unit square. The visible grass plane and the distant neighborhood
extend far beyond it, which is why the horizon looks larger than the play area. The player radius is
`0.34`, so the avatar's center can move between `-13.16` and `13.16` on each axis.

The server and the client share the same rules:

| Rule                       | Value or behavior                                                                  |
| -------------------------- | ---------------------------------------------------------------------------------- |
| World bounds               | `minX: -13.5`, `maxX: 13.5`, `minZ: -13.5`, `maxZ: 13.5`                           |
| Player radius              | `0.34`                                                                             |
| Fountain blocker           | Circle at `(0, 0)` with radius `3.5`, plus the player radius                       |
| Building blockers          | Four axis-aligned rectangles, listed below                                         |
| Diagonal movement          | Moves one axis at a time, so a blocked diagonal slides along a wall                |
| Server position validation | Clamped to bounds, then checked with the same collision and fountain rules         |
| Visually solid props       | Benches, lamps, trees, bushes, tables, NPCs, and flower beds do not block movement |

The “visually solid props” row is intentional: only the four building footprints and the fountain
are colliders. Walking through a bench is a known prototype limitation, not a hidden path.

### Building blockers

| Label        | Min X   | Max X  | Min Z   | Max Z  |
| ------------ | ------- | ------ | ------- | ------ |
| `cafe`       | `-13.2` | `-5.6` | `-11.2` | `-3.1` |
| `residence`  | `7.0`   | `13.2` | `-12.2` | `-3.6` |
| `house`      | `-13.2` | `-7.2` | `4.6`   | `10.8` |
| `playground` | `7.3`   | `12.9` | `5.2`   | `9.8`  |

These rectangles are the code contract in
[`world.ts`](../../packages/game-config/src/world.ts). They are also used by the Durable Object, so
a client cannot walk through a wall by editing the browser code.

### Walkability grid and pathfinding

The client builds a static walkability grid at 0.5 m resolution (54 × 54 = 2,916 cells) from the
same collider list. Each cell center is tested with `isWalkable` to determine if it is blocked or
open. The grid is used by the A\* pathfinder to compute paths around buildings and the fountain when
click-to-move is active.

Paths go around (not through) buildings and the fountain. If a click target is inside a collider,
the avatar walks to the nearest reachable cell on the perimeter instead. The grid rebuilds
automatically at module load if the collider list changes; no manual cache invalidation is needed.

> **Prototype note:** The walkability grid is a client-only UX aid. The server validates every
> movement step independently and does not use the grid.

## Visual upgrade in the current build

The scene rebuild changes how the plaza looks, not where you can go:

- **Ground:** a 96 × 96 grass plane uses the 1K Poly Haven grass PBR set with a `#b4f0c4` tint and a
  `32 × 32` repeat; the pavement circle, rings, and five path segments use procedural
  albedo/normal/roughness maps. The procedural grass texture remains the fallback.
- **Lighting:** a 1K late-afternoon HDRI provides ambient light on Medium/High/Ultra. Low disables the
  HDRI and keeps ambient `0.16` + hemisphere `0.32`; the `0.85` hemisphere fallback only appears while
  an enabled HDRI is loading or fails. The warm sun, cool fill, ambient, and shadow map follow the
  graphics tier.
- **Buildings and props:** the café, residence, house, and playground use procedural plaster, stone,
  and shingle material sets; three benches use `bench.glb` with a procedural fallback.
- **Vegetation:** nine trees and seven bushes use layered procedural canopies; four flower beds add
  60 instanced flowers, three wild patches add 52 more, and 160 grass tufts use one instanced draw.
- **Fountain:** PBR stone rings and an animated water normal map replace the flat water look.
- **Atmosphere:** fog far distance follows the tier (`80`/`100`/`115`/`130`); post-processing adds
  bloom, SSAO, vignette, and ACES tone mapping on the higher tiers.

Only the 1K HDRI ships. The 2K variant is not part of the current build. No building or tree GLB was
added beyond the bench and the character models; the environment remains a hybrid of procedural
geometry and PBR materials.

> **Prototype note:** The visual upgrade does not add interiors, travel, or new colliders. The café,
> residence, house, and playground remain visual landmarks you walk around, not through.

## Rooms, instances, and the map

A room is one Durable Object instance with a logical ID. The server accepts these shapes:

| Shape        | Example                                      | What exists today                                                                     |
| ------------ | -------------------------------------------- | ------------------------------------------------------------------------------------- |
| Public plaza | `plaza:001`, `plaza:002`                     | `plaza:001` is the shipped client's room. `plaza:002` is listed by the prototype API. |
| Café         | `cafe:001`                                   | The route is accepted by the server; no café scene or travel UI exists.               |
| Park         | `park:001`                                   | The route is accepted by the server; no park scene or travel UI exists.               |
| Private home | `house:11111111-2222-3333-4444-555555555555` | The route is accepted by the server; no home instance or permission flow exists.      |

The shipped room client connects to `plaza:001` only. The map panel draws the plaza, café, park, and
home as a diagram, marks the plaza as current, and disables the other destinations. The prototype
API can list two public plaza IDs and return a random matchmaking suggestion, but the web client does
not call those endpoints yet.

> **Future season:** Café, park, and home interiors are not playable destinations. Instance travel,
> home ownership, and visit permissions are later roadmap work. The current map is a fixture.

## The neighborhood beyond the fence

The distant scene places twelve simplified houses along two roads, sidewalks, lane markings, and
four cars that loop past the plaza. It is deliberately outside the walkable bounds. Its job is to
make the plaza feel embedded in a larger neighborhood without pretending that the streets are
playable. Fog and the orthographic framing soften the edge rather than asking the renderer to draw a
full city.

> **Prototype note:** The plaza is a single outdoor room shared by guests. “Neighborhood” describes
> the visual setting; it is not a second playable zone, a map-travel system, or a persistent world.

## Related sources

- [`world.ts`](../../packages/game-config/src/world.ts) — bounds, colliders, fountain, and movement
  rules. Code wins.
- [`PlazaScene.tsx`](../../apps/web/src/game/scene/PlazaScene.tsx) — scene composition.
- [`Ground.tsx`](../../apps/web/src/game/scene/Ground.tsx),
  [`Fountain.tsx`](../../apps/web/src/game/scene/Fountain.tsx),
  [`Cafe.tsx`](../../apps/web/src/game/scene/Cafe.tsx),
  [`Residence.tsx`](../../apps/web/src/game/scene/Residence.tsx),
  [`House.tsx`](../../apps/web/src/game/scene/House.tsx), and
  [`Playground.tsx`](../../apps/web/src/game/scene/Playground.tsx) — landmark geometry and materials.
- [`Lighting.tsx`](../../apps/web/src/game/scene/Lighting.tsx) — HDRI, sun, fill, and shadow setup.
- [`Nature.tsx`](../../apps/web/src/game/scene/Nature.tsx) and
  [`StreetFurniture.tsx`](../../apps/web/src/game/scene/StreetFurniture.tsx) — vegetation, benches,
  lamps, and flower beds.
- [`DistantScene.tsx`](../../apps/web/src/game/scene/DistantScene.tsx) — the distant neighborhood.
- [`game-server` room routing](../../apps/game-server/src/index.ts) and
  [`api` instances endpoint](../../apps/api/src/index.ts) — room ID grammar and the prototype
  instance list.
- [`MapPanel.tsx`](../../apps/web/src/ui/panels/MapPanel.tsx) — the current map fixture.
- [TASK-001 completion spec](../specs/TASK-001-completion.md) — approved world scope.
- [TASK-003 visual upgrade spec](../specs/TASK-003-visual-upgrade.md) — scene-rebuild scope.
