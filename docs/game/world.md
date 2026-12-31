# 02 — World and Neighborhood

> **Status:** living
> **Owner:** game-design
> **Last reviewed:** 2026-12-29
> **Source of truth:** `packages/game-config/src/world.ts`
> **Related spec:** `docs/specs/TASK-001-completion.md`, `docs/specs/TASK-003-visual-upgrade.md`, `docs/specs/TASK-004-documentation-system.md`, `docs/specs/TASK-009-interaction-system.md`, `docs/specs/TASK-011-remote-emotes-and-action-motion.md`, `docs/specs/TASK-016-visual-fidelity.md`, `docs/specs/TASK-017-prop-fidelity.md`, `docs/specs/TASK-019-glb-foliage-props.md`, `docs/specs/TASK-041-life-sim-realism.md`, `docs/specs/TASK-055-needs-system.md`
> **Related code:** `apps/web/src/game/scene/PlazaScene.tsx`, `apps/web/src/game/scene/Ground.tsx`, `apps/web/src/game/scene/StreetFurniture.tsx`, `apps/web/src/game/scene/Characters.tsx`, `apps/web/src/game/scene/DistantScene.tsx`, `apps/web/src/game/scene/TrafficCars.tsx`, `apps/web/src/game/scene/Nature.tsx`, `apps/web/src/game/scene/Foliage.tsx`, `apps/web/src/game/scene/glbModels.ts`, `apps/web/src/game/scene/GLBFoliage.tsx`, `apps/web/src/game/scene/GLBProps.tsx`, `apps/web/src/game/scene/InstancedGLB.tsx`, `apps/web/src/game/scene/Cafe.tsx`, `apps/web/src/game/scene/Residence.tsx`, `apps/web/src/game/scene/House.tsx`, `apps/web/src/game/scene/Fountain.tsx`, `apps/web/src/game/scene/Playground.tsx`, `apps/web/src/game/scene/propMaterials.ts`, `apps/web/src/game/scene/geometryUV.ts`, `apps/web/src/game/scene/NeighborhoodDecor.tsx`, `apps/web/src/game/scene/PlazaEdge.tsx`, `apps/web/src/game/scene/MarketFront.tsx`, `apps/web/src/game/scene/plazaDetailGeometry.ts`, `apps/web/src/game/scene/mall/MallAtmosphere.tsx`

> **Player question:** Where can I go, what is around me, and what is walkable?

> **In this build:** The plaza is one bounded outdoor space with a central fountain, a café to the
> northwest, an apartment residence to the northeast, a small house to the southwest, a playground
> to the southeast, trees, flower beds, benches, lamps, paved paths, and a decorative neighborhood
> beyond the walkable edge. The visuals use PBR materials, a 1K HDRI, and validated CC0 GLBs from
> 3DAssets.dev. The nine trees and seven bushes use the realistic GLB cherry/broadleaf/shrub models at
> Medium/High/Ultra near, while mid/far/loading/error placements keep the existing instanced leaf-card
> foliage over opaque cores; Low stays entirely procedural. The four lamps, swing set, and seesaw use
> matching City Park GLBs on Medium+ with local procedural fallbacks. Four octagonal timber raised beds
> replace the old circular flower-bed models and stay inside the original colliders. The fountain has
> merged curved water streams from Medium up. A bus shelter, bicycles, bins, flower boxes and two
> benches decorate the non-walkable outer edge; no static people are added. Roads, brighter plaza
> pavement, the three hero walls, bark, leaf cards, car paint, roofs, wood/trim, mineral masonry,
> brushed metal, fabric, soil, playground sand, and the opaque leaf surface use the TASK-016/TASK-017
> photographic PBR sets with the existing palette tints. Benches, lamps, flower beds, café tables and
> chairs, the menu board, and bushes are solid; walking players cannot pass through them, and a seated
> player blocks other walkers.

## The plaza at a glance

| Landmark             | Where it sits                                      | What it is for                                                           | Current state                                                                                                                                  |
| -------------------- | -------------------------------------------------- | ------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Fountain             | Center at `(0, 0)`, radius `3.5`                   | The visual anchor of the walkable space                                  | Photographic mineral masonry with animated water and ripple normals                                                                            |
| Café                 | Northwest, around `(-9.4, -7.05)`                  | A social landmark with terrace tables and an awning                      | Photographic walls, roof, stone, wood trim, fabric awning, glass, and metal hardware                                                           |
| Residence            | Northeast, around `(10.2, -8.0)`                   | A four-storey apartment building with a MARKET shop front                | Photographic walls, lit `MERCADO`/`MARKET` fascia, striped awnings, produce crates, balconies, rooftop pergola, HVAC, and glass                |
| House                | Southwest, around `(-11.3, 8.1)`, facing the plaza | A small home with a porch and garden fence                               | Photographic roof, mineral foundation, wood shutters/fence, metal mailbox, glass, and lens                                                     |
| Playground           | Southeast, around `(10.1, 7.5)`                    | Swings, a seesaw and a slide tower on a sand circle                      | Photographic sand, timber border, picket enclosure on the road side, swing set and seesaw GLBs, procedural slide tower; existing collider      |
| Flower beds          | Four beds around the central ring                  | Color and texture in the plaza                                           | Octagonal timber beds with photographic wood/soil, petalled flowers and leaf clusters on every tier; original solid colliders                  |
| Trees and bushes     | Nine trees and seven bushes around the edge        | Shade, cherry-blossom accents, and skyline framing                       | Near GLB cherry/broadleaf/shrub models on Medium+; procedural cards/cores at Low/mid/far/fallback; bushes collide; trees sit beyond the bounds |
| Outer decoration     | Bus shelter, bikes, bins, boxes and benches        | A lived-in neighborhood edge beyond the walkable square                  | Procedural geometry with photographic wood/metal/masonry/glass; no people and no new gameplay blockers                                         |
| Benches and lamps    | Three benches and four lamp posts                  | Rest points and street detail                                            | UV-correct `bench.glb` wood, metal legs/hardware, and park-lamp GLBs with textured emissive lenses and unchanged point lights                  |
| Paved paths          | Café, house, playground, and plaza entrances       | Connect the landmarks and read as walkable routes                        | Photographic pavement with the procedural set as fallback                                                                                      |
| Distant neighborhood | Beyond the plaza, around ±25 units                 | Roads, crosswalks, houses, and moving cars that make the edge feel alive | Detailed cottages (trim, door, chimney) in a west and north row facing the plaza behind picket fences and hedges; four decorative hatchbacks   |
| Edge and lawns       | Plaza rim, south road side, notice board           | Frames the plaza like the reference                                      | `PlazaEdge`: picket fences, clipped hedges, walkable lawn patches with flowers, notice board; no new colliders                                 |

## Decorative traffic and foliage

The four cars are **decorative client animation**, not gameplay vehicles. They loop along the two
outer-road lanes on fixed axis/direction/speed/offset definitions, wrap every 74 world units, and
never touch the room protocol, collision set, or server authority. There is no driving, no car
collision, and no network message for them. Each car is one of six instanced draws (paint, glazing,
tires and dark trim, rims, headlights, taillights), so the whole set costs six draw calls at every
tier.

The nine trees and seven bushes keep their original positions, scales, rotations, palette colors,
and colliders. On Medium/High/Ultra, near placements use the two validated realistic GLB trees (the
blossoming cherry for `cherry-west` and `south-center`; the olive and fig trunk models with a
procedural leaf-card composite canopy for the other
seven) and the shrub clump for the seven bushes. Mid, far, loading, and failed placements keep the
existing instanced trunks, branches, opaque canopy cores, and alpha-tested leaf cards. Low stays
entirely procedural and makes zero TASK-019 model requests. The near/mid/far choice follows the
camera's follow target at 4 Hz with two world units of hysteresis, so walking across a threshold does
not flicker. Cherry placements keep their pink identity at mid/far; the other seven remain
broadleaf, never a recolored cherry or conifer. The GLB replacement removes the near placement's old
trunk/branch/core/card instances from both the main and shadow passes, so a placement is never
submitted twice.

The four lamps use the park-lamp GLB on Medium+ with the same four point lights, color, intensity,
distance, decay, Y=3.3 lens alignment, and zero shadow-casting point lights. The four central beds are
now octagonal timber planters built once and shared across all four placements. Their flower counts
are 12/30/52/72 per bed at Low/Medium/High/Ultra, with five-petalled heads from Medium up; the original
2.48 × 2.48 colliders do not move. The three wild patches remain and gain density by tier, while outer
flower boxes add color beyond the walkable square. The playground uses the two-bay swing set (seat
pivots keep the original sine motion) and the static seesaw. Every replaced subsystem keeps its local
procedural subtree during loading and after an error, so a missing model never blanks the plaza.

The four cars keep their six instanced draws. Paint stays photographic; glazing, tires/dark trim,
rims/chrome, headlights, and taillights are textured with the existing palette and emissive values.

The exact positions, scales, and materials live in the scene components under
[`apps/web/src/game/scene`](../../apps/web/src/game/scene). If this table and the scene disagree, the
scene is correct.

## What is walkable

The walkable world is a 27 × 27 unit square. The visible grass plane and the distant neighborhood
extend far beyond it, which is why the horizon looks larger than the play area. The player radius is
`0.34`, so the avatar's center can move between `-13.16` and `13.16` on each axis.

The server and the client share the same rules:

| Rule                       | Value or behavior                                                                      |
| -------------------------- | -------------------------------------------------------------------------------------- |
| World bounds               | `minX: -13.5`, `maxX: 13.5`, `minZ: -13.5`, `maxZ: 13.5`                               |
| Player radius              | `0.34`                                                                                 |
| Fountain blocker           | Circle at `(0, 0)` with radius `3.5`, plus the player radius                           |
| Building blockers          | Four axis-aligned rectangles, listed below                                             |
| Diagonal movement          | Moves one axis at a time, so a blocked diagonal slides along a wall                    |
| Server position validation | Clamped to bounds, then checked with the same collision and fountain rules             |
| Solid prop blockers        | Benches, lamps, flower beds, café tables/chairs, the menu board, and bushes            |
| Seated players             | A body circle plus a forward leg circle around each seated player; only seated players |
| Non-blocking decoration    | NPCs, grass tufts, and the tree canopies beyond the play bounds                        |

Every solid prop has an axis-aligned collider in `COLLIDERS`. Rotated props (the third bench and
the menu board) use their axis-aligned bounding box, and café table boxes cover the tabletop and all
three chairs. The same predicate is used by client prediction, server validation, and the A\* grid;
there is no visual-only collision.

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

### Solid prop blockers

The prop colliders are intentionally simple axis-aligned boxes:

| Prop group       | Placement / footprint                                                                                |
| ---------------- | ---------------------------------------------------------------------------------------------------- |
| Benches (3)      | `(0.2, 7.7)` facing π, `(7.6, 1.9)` facing −π/2, `(-4.9, 6.5)` facing 2.5; 2.0 × 0.5 boxes.          |
| Street lamps (4) | `(±8.8, ±8.8)`; 0.6 × 0.6 bases.                                                                     |
| Flower beds (4)  | `(±4.8, ±4.8)`; 2.48 × 2.48 boxes.                                                                   |
| Café furniture   | Tables at `(-7.4, -1.6)` and `(-10.7, -0.9)`, each with its three solid chairs.                      |
| Menu board       | `(-5.9, -2.6)` rotated 0.35 rad, expanded to its axis-aligned box.                                   |
| Bushes (7)       | `(-5.2,-3.7)`, `(-12.6,3.2)`, `(6.2,4.1)`, `(13.9,4.6)`, `(-7.4,11.6)`, `(4.8,12.9)`, `(12.4,-2.6)`. |

The benches are the only interactable props today. Their transforms live in
[`world.ts`](../../packages/game-config/src/world.ts); `COLLIDERS` derives each bench AABB for
non-walkability consumers, while `isWalkable` uses each bench's **oriented footprint** so the
rotated bench front can be reached without the AABB over-blocking it. The scene renders the same
transforms. Moving a bench therefore cannot desynchronise the visual, collider, seats, or hit
testing.

Each object/action pair declares its approach rule, contact distance, and maximum settle distance,
and each seat declares its local offset, facing rotation, surface height, and Hip clearance. The
contact is the object front face plus the measured shin depth (about `0.34` units from the seat
centre), so the clip starts only when the shins touch. The resolved seat/action pair carries that
anchor into the client transition. Validation rejects duplicate ids/indices, missing action or
release definitions, reversed or out-of-range phase windows, negative geometry, unwalkable contacts,
settles over `0.35` units, and peak settle speed over the `3.4` walk speed. Bench-2 seat 2 is marked
unsittable because its front is fully blocked; the action fails with the existing typed error.

The character body is measured at runtime with a `THREE.Box3` for both presets. The shared
game-config constants use a two-circle facing-aware standing shape (about `0.22` half-width and
`0.08` walking radius) and a `0.09` contact shin depth. Normal walking always uses static and
seated-player collision. The only collision exemption is the catalog-owned contact settle segment
and the sit-cancellation recovery from inside that object's footprint to its contact, both followed
at normal Walk speed. World bounds, server rules, and normal collision resume immediately. No
player-versus-walking-player collision or new physics solver is introduced.

### Seated players

A seated player is a dynamic obstacle rather than a static collider. The room keeps each seat on the
socket attachment and checks every walking step against the seated **body circle** (`0.28`) and a
forward **leg circle** (`0.56` ahead, radius `0.18`) derived from the measured seated hip → foot
reach. A step that would enter or deepen either circle keeps the previous position and is not
broadcast. The client applies the same check to its prediction. A seated player cannot be pushed,
ignores movement until standing, and is removed from the obstacle list when the seat is released or
the socket closes. Walking players can still pass through each other.

### Walkability grid and pathfinding

The client builds a static walkability grid at 0.5 m resolution (54 × 54 = 2,916 cells) from the
same collider list. Each cell center is tested with `isWalkable` to determine if it is blocked or
open. The grid is used by the A\* pathfinder to compute paths around buildings, the fountain, and
every solid prop when click-to-move is active.

Paths go around (not through) every static collider. If a click target is inside a collider, the
avatar walks to the nearest reachable cell on the perimeter instead. The grid rebuilds automatically
at module load if the collider list changes; no manual cache invalidation is needed. Seat approach
points are snapped to walkable grid cells so a sit request can finish exactly on the approach.

> **Prototype note:** The walkability grid is a client-only UX aid. The server validates every
> movement step independently with the same static collider list and its dynamic seated-player
> check; it does not run A\*. A seated player is not in the static grid, so the follower can stall
> behind one instead of finding a detour.

## Visual upgrade in the current build

The scene rebuild changes how the plaza looks, not where you can go:

- **Ground:** a 96 × 96 grass plane uses the 1K Poly Haven grass PBR set with a `#b4f0c4` tint and a
  `32 × 32` canonical repeat. The pavement circle, path segments, plaza curb rings, path borders,
  and the outer sidewalk ring use the TASK-016 photographic pavement set; long strips and rings use
  geometry-generated UVs so the brick scale stays physical. The small painted ring marker uses the
  masonry set with a low normal scale. The procedural grass/pavement sets remain the local fallbacks.
- **Lighting:** a warm late-afternoon sun comes from the left, so shadows fall to the right over the paving and one side of each
  building is in shade (TASK-083). A photographed sky gives the light of the shade and the reflections on Medium/High/Ultra; Low
  has none.
- **Buildings and props:** every visible non-character surface now uses a typed preset from
  [`propMaterials.ts`](../../apps/web/src/game/scene/propMaterials.ts). Roofs use clay roof courses;
  café/residence/house trim, doors, shutters, fences, and pergola use wood; foundations, fountain
  tiers, chimneys, steps, and planters use mineral masonry; lamps, rails, frames, HVAC, hardware, and
  car trim use brushed metal; awnings and umbrellas use linen; flower beds use soil; and the
  playground uses sand. Glass and lamp lenses reuse the clean TASK-016 car-paint crop. Every part keeps
  its previous color and every subsystem keeps a local procedural/flat fallback.
- **Distant neighborhood:** the twelve houses keep their wall/roof/glass/stoop silhouettes and gain
  facade, roof, glass, and masonry materials only; no geometry or placement changed.
- **Benches:** the three `bench.glb` instances receive a one-time deterministic box-projected UV set
  and a wood material; the procedural fallback has wood and metal. The GLB is not replaced or moved.
- **Vegetation:** nine trees and seven bushes keep the authored layout. Medium+ near placements use
  the realistic GLB cherry/broadleaf/shrub models; Low/mid/far/fallback keep the photographic bark,
  leaf cards, and opaque leaf-surface cores. Four timber flower beds stay inside their original
  colliders and carry tiered petalled flowers, three wild patches add 52/104/156/208 flowers, and
  120/220/320/420 grass tufts use one instanced draw. Flower/grass/shrub surfaces share the garden leaf
  albedo and foliage data maps, and their instance matrices are refreshed after a staged material
  swaps the batch.
- **Fountain:** mineral masonry rings/tiers and ripple rings. From Medium up the three bowls hold clear water over pale tiles,
  with moving light on the bottom, and curved streams that break up on the way down (TASK-083). Low keeps blue water and the
  simpler central jet.
- **Outer decoration:** a glass-and-metal bus shelter, three bicycles, three bins, three flower boxes
  and two outer benches sit beyond the walkable bounds. They add reference-style detail without new
  collision or interaction rules.
- **Atmosphere:** fog far distance follows the tier (`80`/`100`/`115`/`130`); post-processing adds
  bloom, contact shadows, vignette, smooth edges and ACES tone mapping on the higher tiers, and a faint haze over the far side.

Only the 1K HDRI ships; no 2K HDRI is part of the build (TASK-043 added 2K only for six ground/wall/bark/grass materials on High and Ultra). The seven TASK-019 GLBs are
the only new foliage/prop models; the environment remains authored geometry with photographic
surfaces plus those same-origin staged models. Animated water is the only intentionally procedural
surface path; characters, HUD, HDRI lighting, and the permitted café DOM lettering are documented
exclusions.

> **Prototype note:** The visual upgrade did not add interiors or travel. The solid plaza props now
> have matching colliders, and the buildings and fountain remain landmarks you walk around, not
> through.

## Rooms, instances, and the map

A room is one Durable Object instance with a logical ID. The server accepts these shapes:

| Shape        | Example                  | What exists today                                                                        |
| ------------ | ------------------------ | ---------------------------------------------------------------------------------------- |
| Public plaza | `plaza:001`, `plaza:002` | `plaza:001` is the shipped client's room. `plaza:002` is listed by the prototype API.    |
| Mall         | `mall:001`               | Playable ground floor: five shops, Café Mercat, atrium, lounges, rest garden (TASK-041). |
| Mall floor 1 | `mall1:001`              | Playable first floor, reached by the escalator: Café Terraza, lounges, roof garden.      |
| Café         | `cafe:001`               | The route is accepted by the server; no café scene or travel UI exists.                  |
| Park         | `park:001`               | The route is accepted by the server; no park scene or travel UI exists.                  |
| Street       | `street:001`             | Playable (TASK-073): two apartment buildings per street; `street:002` has the next two.  |
| Private home | `house:<account id>`     | Playable (TASK-073): the inside of your own flat. The server lets nobody else in.        |

The shipped room client connects to `plaza:001` or, after walking through the plaza gate, `mall:001`
and, by the escalator, `mall1:001`. See "The shopping center" above. The map panel follows the map you
are on: it draws the plaza, or the floor plan of the ground or first floor with a "you are here"
marker, marks the current place in the list (plaza, both mall floors, your street, your home), and keeps
the café and park rows disabled as "coming soon". The prototype
API can list two public plaza IDs and return a random matchmaking suggestion, but the web client does
not call those endpoints yet.

> **Future season:** The café and park rooms are not playable destinations. Buying a home and visiting
> others are later roadmap work.

## Your street and your flat (TASK-073)

A gate on the north side of the plaza, next to the one of the shopping centre, leads to **Carrer de les Alzines**.

- **The street** has two apartment buildings of three storeys, a road with parked cars, benches, trees and a small garden.
  Your building always stands in the same place with the same neighbours. A balcony with plants means somebody lives
  there, closed shutters mean the flat is free, and the one with the **orange awning is yours**.
- **The doors.** Only the door of your own building opens; the other one tells you your number. The passage between the
  buildings goes back to the plaza.
- **The flat** measures 65 m²: a living room with a sofa, a television and a table for two; a kitchen; a bathroom with a
  shower; and a bedroom. You can sleep in the bed, sit on the sofa and eat at the table what you bring from a café. You
  [cook in the kitchen](systems.md#cooking-task-087) and change at [the wardrobe](systems.md#the-wardrobe-task-087) (TASK-087), and
  [the bathroom](systems.md#the-bathroom-task-091) has a toilet and a shower that work (TASK-091).
- Everyone starts with the same furniture, left by the landlord. You change it in
  [the home editor](systems.md#the-home-editor-task-076), its inner walls, paint and floors included (TASK-077). The
  map of the flat shows your own walls, and names each room after its furniture. What you buy is brought to your front door by
  [workers](systems.md#home-delivery-task-082), and the door opens for them (TASK-082). They put the furniture together, or you do
  (TASK-084).
- **The inner walls** (TASK-074) are drawn as you prefer: only the skirting, half walls or full walls. The bathroom and the
  bedroom have doors in the last two, which open as you come near, unless somebody is washing behind them. Full walls fade little by little where they would hide
  you and come back when you leave; the skirting and the door frames always stay. The two outer walls at the front are
  never raised. You choose in [the Home panel or with a button at home](hud.md#home-panel-task-073), and your account
  remembers it.

- **The terrace** (TASK-086) is 5.5 × 1.75 m, over the street, the same in every flat. A glazed door in the bedroom, opposite the
  one from the living room, opens as you come near. While you are outside, the wall between both and the awning go away so
  that you can see it, and a click on the wall from inside takes you up to it. You
  [furnish it](systems.md#the-home-editor-task-076) like the rest of the home. Its clay floor, its railing and that wall stay as
  they are.

  This is a rule for every home the game will have: a terrace or balcony that can be seen can be walked on, and furnished when it
  is at least 1.25 m deep, which is a chair and room to walk past it. Its door is where terraces have it: in the living room, the main
  bedroom, or both.

- **What is around it** (TASK-078) is the real place of your flat, dark and out of focus: the storey you live on, cut open at
  your height.
  - **Behind the windows, the street:** your terrace, the orange awning over the wall, and the road, trees and cars below. The higher your floor, the further down they are.
  - **At the back, the courtyard:** the rear windows and galleries of the floors below, the washing and the yards.
  - **At the sides, the rest of the storey:** the landing with the lift and the stairs behind your front door, and the flats
    next door, furnished when somebody lives there and empty when not. Which side they are on depends on your door and on your
    building, and so does the passage to the plaza.
  - Every flat there is now has its windows to the street, as the façades show. No flat has windows only to the courtyard.

The street is `STREET_WORLD` and the flat `HOUSE_WORLD` in `packages/game-config/src/worlds`; the scenes live in
`apps/web/src/game/scene/home`. As in the shopping centre, seats, colliders and drawings come from the same list.

## The shopping center

A real-life style shopping center with **two floors**, added in TASK-040 (ground floor) and rebuilt
in TASK-041 after a real Barcelona mall as the reference for feel (names, logos and layout are
invented). Both floors are procedural interiors (no downloaded assets) sharing one 72 by 40 unit
footprint (x −36 to 36, z −20 to 23), so the escalators line up. They are `MALL_WORLD` (map `mall`,
ground floor) and `MALL1_WORLD` (map `mall1`, first floor) in
[`packages/game-config/src/worlds/`](../../packages/game-config/src/worlds/); the plan, the seating and
the fixtures come from one shared catalog (`mallLayout.ts`, `seating.ts`, `fixtures.ts`), and the
scene, the colliders and the pathfinding grid are all built from it, so a seat you see is a seat you
can use and a table you see blocks you.

```
        x -36   -30   -20   -10    0     10    20     30   36
 z=-20  ┌─────┬─────┬─────┬─────┬─────┬─────┬─────┬───────┐
        │west │ five playable shops, north wall │escalator│
 z=-12  └─────┴─────┴─────┴─────┴─────┴─────┴─────┴───────┘
        lounge · sculpture garden · info desk · burger court · playground
        café pavilion (SW) · fountain · rest garden
 z= 23                  [exit gate arch, ground floor]
```

### Ground floor (`mall`)

| Shop (invented brand) | Counter x | Clerk | Notes                                                      |
| --------------------- | --------- | ----- | ---------------------------------------------------------- |
| Kinetik               | −20       | Vera  | Clothing shop: training studio, graphite and signal orange |
| Stride Lab            | −10       | Nico  | Clothing shop: sneaker bar, white and electric blue        |
| Atelier Norte         | 0         | Iris  | Clothing shop: tailor, sage walls, walnut and bronze       |
| Ola Street            | 10        | Bruno | Clothing shop: streetwear, concrete, violet and hot pink   |
| Barbería Marea        | 20        | Lola  | Barber (hair colours, hairstyles): teal, chequer and red   |

- Five 10-unit-wide shop units line the back wall, each with a counter (z −16), a clerk (z −17.1),
  a sign, a lit header strip and door jambs. Since TASK-069 each unit has its own identity (below).
- **Shop identities (TASK-069).** The counter spot, the clerk, the approach point and the entrance are
  the same everywhere, so the dialog, click-to-move and the server's `shop-exit` rule do not change.
  What differs is the floor plan, the colours, the floor and the lighting:
  - **Kinetik** (training studio): a wide pro-shop counter, a garment rail on each wall, two tee tables
    up front, mannequins at the back. Graphite walls, orange trim, black rubber floor with lane lines
    and a start line in the doorway, track lights.
  - **Stride Lab** (sneaker bar): a compact counter, a double-sided shoe gondola on each side, two try-on
    benches, hero-sneaker plinths and a shoe wall of four backlit bays. White resin floor with a blue
    runway from the door, ceiling LED panels.
  - **Atelier Norte** (tailor): two fitting cabins with curtains on the west wall, a rail on the east wall,
    a cutting table, a counter with a return and two dress forms. Sage walls with a brass-framed mirror and
    pictures, warm oak floor with a woven entrance runner (the only unit that keeps the planks), brass pendants.
  - **Ola Street** (streetwear): the widest counter, a rail on the west wall, a skate ramp with decks on
    the east wall, crates, a mannequin and a row of decks and a neon bolt on the back wall. Concrete floor
    with painted colour blocks, violet and pink palette, bare bulbs on cords.
  - **Barbería Marea** (barber): a reception desk, two red leather cutting stations facing lit mirrors, a
    backwash basin, a waiting bench and a barber pole by the door. Teal walls, cream trim, black and white
    chequer floor, globe pendants.
    Each plan lives in `packages/game-config/src/worlds/shopLayouts.ts` and feeds the colliders, so every
    piece you see blocks you. The palettes and floor treatments are in
    `apps/web/src/game/scene/mall/shopPalette.ts`.
- **Café Mercat** is a glass-walled pavilion in the south-west (x −23.5 to −8.5, z 10.5 to 18.5): glass
  on three sides, a solid dark back bar on the north, the door in the south glass, a counter, a menu
  board and four tables inside plus three on the terrace in front (TASK-042 reference-match pass).
- The **sculpture garden** (planted bed, two shade trees, a chrome ring on a plinth, soft benches on all
  four sides) sits in the middle, framed by an inlaid floor band. Around it: a **fountain pool** with jets,
  a round **info desk**, a 10 m **burger restaurant** with red roof and tables on the east side, three
  white **tech demo islands**, five walk-in **window shops** on the west wall (TOYS, HOME & LIVING, TECH,
  FASHION, BOOKS, each with themed interior), a **fenced playground** in the south-east corner, two
  **sofa lounges**, a planted terrace, a **rest garden**, large tree planters, lamp posts and directory
  totems. Two **escalator wells** (glass balustrade, decorative) flank the hall, and restroom doors (WC)
  carry blue pictograms.
- The **exit gate** is a 14 m glass-and-steel arch lettered SHOPPING CENTER on the south wall; it leads
  back to the plaza.
- The **escalator hall** at the east end leads to the first floor.

### First floor (`mall1`)

- **Café Terraza** in the west wing with its own counter and terrace.
- **Casa Lumbre**, the west storefront, is an open furniture showroom (TASK-055) with three single
  beds you can sleep in without changing, one sleeper per bed.
- Four decorative storefronts (display windows only, no entry; invented names such as Libreria Alba).
- An open **atrium void** with a railing and viewing sofas, five sofa lounges, and the roof garden
  **Jardín Mirador** in the east wing. TASK-044 made the floor denser: thirteen tree planters, garden
  and terrace beds, a four-island market kiosk block, runner rugs, lamp posts and directory totems, all
  kept clear of the escalator approach. The escalator hall leads back down.

### Seating and fixtures

| Seat kind     | Where                                       |
| ------------- | ------------------------------------------- |
| `sofa`        | Lounges (two per lounge)                    |
| `armchair`    | Lounges (one at each short end)             |
| `softBench`   | Atrium rim, viewing sofas on the railing    |
| `chair`       | Café terraces (one at each side of a table) |
| `gardenBench` | Rest gardens                                |

Chairs that face a café table also have a place setting: the dine action puts the plate there. The
table's own cup stands to one side to leave room for it.

Every seat uses the same sit and stand flow as the plaza benches (right click, walk to the approach point,
sit, stand). The server only accepts a seat on the map that owns it. Non-seat props are fixtures:
café tables, coffee tables, planters, garden beds, the atrium void, display units, the escalator, café
counters and rugs, plus the TASK-042 dressing: pavilion, sculpture, info desk, fountain pool, food kiosk,
tech island, playground, tree planter, lamp post, totem, window shop and escalator well.

### Moving around

- **Travel.** Portals are the exit gate, the escalator up and the escalator down (plus the plaza's
  "Ir al centro comercial" gate between the café and the residence, portal `mall-gate`). Right-clicking a
  portal walks the avatar to its approach point, then fades to black, reconnects to the other map's
  room and arrives at the entry spawn. The fade is instant under `prefers-reduced-motion`.
- **Shops.** Right-clicking a counter (or its clerk) walks the avatar to the counter's approach point
  (`counter z + 1.6`) and opens the shop dialog: shop name, clerk name, a greeting, "Try on clothes"
  (clothing shops) or "Try on hair" (Barbería Marea) and "Leave". Leave asks the server to teleport the
  player to the shop's exit anchor on the concourse (z −10.8); Escape only dismisses the dialog.
- **Cafés.** Right-clicking a café counter walks to it and opens the café menu: a Drinks tab (eight
  drinks, 1.60 to 4.50 €) and a Food tab (sandwich, croissant, salad). Paying debits money on the
  server and puts the item in your hand for ten minutes; you can then sit at a terrace table, or
  stay standing, and drink or eat it, or put it on the table and eat there. See [04 — Systems](systems.md).
- **Fitting room (slice 40D).** "Try on clothes" fades to black and opens a full-screen studio: the
  character on a rotating stage, category tabs, the shop's catalogue, and a cart. Selecting an item
  previews it on the character; adding it puts one entry per slot in the cart. Checkout shows a
  receipt (price per line, total, balance before and after) and Pay sends the cart to the
  `purchase_items` RPC with an idempotency key, the shown total and `equip=true`, so the server
  debits the wallet, grants ownership and equips in one transaction. "Go out" fades to black, closes
  the room and uses the same server-validated `shop-exit` teleport as Leave; Escape does the same.
  Owned items bought here appear at once in "Mi armario". Reduced motion cuts the fades. At the
  barber the same room is the salon ("Peluquería" / "Salon"), with hair colours and hairstyles under
  their own headings; hairstyles are the procedural hairpieces from slice 40C, because no CC0 rigid
  hair mesh passed intake in 40E.
- The camera follows closer than in the plaza (`cameraFollow` 0.9 against 0.32) so the interior fills
  the screen.
- The plaza assets are not purged when entering the mall (they stay cached
  for the way back).

### How realistic it looks

Texture size follows the graphics preset (TASK-043): Low 512, Medium 1K, High and Ultra 2K for the
road, pavement, facade, stucco, bark and grass sets; mall canvas textures and signs are drawn at 2×
pixel size on High and Ultra. Characters stay stylized.

The mall adapts to the graphics tier ([07 — Art Bible](art-bible.md), [rendering](../technical/rendering-performance.md)):
Low is flat-lit and stylized, Medium adds PBR surfaces with tile, plank, weave and grain detail, and
High and Ultra add clearcoat polished floors, glass, fabric sheen, reflections and finer furniture
(cushion piping, stitching, legs, planter foliage, more props). Stone and wood now have subtle relief,
trees have lumpy crowns covered in leaves, hedges and shrubs too, and planted beds have photographic grass with purple, pink
and yellow flowers. The pool has clear water over pale tiles. Indoor light combines a warm hemisphere and skylight-style sun with a shared procedural
soft-box environment and tier-capped local lights; the no-login probe uses that same lighting and
post-processing path, so its screenshots show the real material response.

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
