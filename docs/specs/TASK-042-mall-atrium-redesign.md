# TASK-042 — Mall Atrium Redesign

## 1. Title and task ID

- **Title:** TASK-042 — Mall Atrium Redesign
- **Task ID:** TASK-042
- **Spec path:** `docs/specs/TASK-042-mall-atrium-redesign.md`
- **Status:** implemented on branch `feature/task-042-mall-atrium-redesign`, not merged, not deployed.
- **Dependencies:** TASK-041 (mall catalog, seating, tiered materials).

## 2. Context

The owner called the TASK-041 mall poor and unrealistic and supplied a target render (dense isometric
cutaway). See [TASK-042](../tasks/TASK-042.md).

## 3. Goal

The ground floor (`mall`) reads like the reference: lit dark-fascia storefronts on the north wall, a
glass café pavilion in the north-west, window shops on the west wall, a central sculpture garden, a
fountain, an info desk, a burger kiosk with tables, a fenced playground and plenty of trees, lamp
posts and totems, on a travertine floor with inlay. The first floor shares the pavilion, trees, lamps
and totems.

## 4. Requirements

1. Every new fixture kind is data (`fixtures.ts`), drawn procedurally at Low, Medium, High and Ultra,
   and appears in `mall` or `mall1` (the geometry test requires the kinds seen to equal `FIXTURE_KINDS`).
2. Solid fixtures stay inside their collider footprint (+0.25 m); tree crowns are exempt.
3. The pavilion is drawn only (`solid=false`); its glass is explicit thin colliders with a 3.2 m door
   (`pavilionColliders`), so the door is walkable and the glass is not.
4. The follower pathing sweep and the seating tests still pass (≥30 seats per floor, counters reachable).
5. Lettering that is a proper noun or a universal label (VOLTIO, CASA BRISA, INFO, BURGER, WC) is not
   translated; café names keep their existing i18n keys.
6. Low is a clean reduction of High: same objects, fewer parts, no maps.

## 5. Verification

- `pnpm check` (format, docs, lint, typecheck, test, build).
- New tests: `packages/game-config/src/worlds/mallLayout.test.ts`; extended
  `apps/web/src/game/scene/mall/mallGeometry.test.ts`.
- Visual: `http://localhost:<port>/?mallProbe=1&map=mall|mall1&zoom=24&cx=0&cz=0&view=iso|top`
  (dev server only) and a headless screenshot, compared with the reference.
- Not measured: frame rate on a real GPU.

## 13. Reference-match pass

The owner asked for the shopping centre to look exactly like the reference render, without the people
(they are online players). Changes: floor depth 40 to 43 m (z −20 to 23), café pavilion moved south-west
with a solid back bar, 14 m gate arch lettered SHOPPING CENTER, five themed walk-in window shops on the
west wall, a 10 m burger restaurant facing the east aisle, decorative `escalatorWell` fixtures, a
planted terrace, more trees, lamps and totems, blue WC pictograms, `neon` material slots and larger shop
signs (`createSignTexture` now takes a canvas size). Both floors follow the new pavilion and shop bays.
Decision: the five playable shops keep their brand names (gameplay, i18n and the DB seed depend on
them); decorative shops use the reference's category words. Limits: a procedural low-poly scene is not
photoreal, so lighting, floor material and foliage differ from the render; frame rate on a real GPU is
not measured.

## 13.1 Material, lighting and plaza realism follow-up

The owner asked for a closer match to both reference renders, specifically brighter reflective floors,
more convincing lights and materials, and denser foliage and decoration. This follow-up keeps the
existing map geometry, shops, seats, counters and collision rules.

- Mall stone and wood gain procedural relief; the polished floor uses Physical clearcoat and a shared
  soft-box reflection environment. Local light values are restrained to retain color and surface
  detail. Trees add alpha-cut leaf cards over smaller cores, and flower beds gain a third colour.
- La Plaza keeps its layout and receives brighter reflective pavement, shared octagonal timber flower
  beds with tiered petalled flowers, more grass, curved fountain streams, and a bus shelter, bicycles,
  bins, flower boxes and two benches beyond the walkable bounds. The four central beds keep their
  original colliders. No static people are added.
- `MallAtmosphere` and `GraphicsEffects` are shared between gameplay and the no-login `MallProbe`.
  The new no-login `PlazaProbe` uses the same scene lighting and effects, so both previews show the
  real material response without NPCs or avatars.
- `FlowerInstances` and `GrassTufts` refresh matrices after material or geometry changes, fixing the
  staged-PBR batch reconstruction that otherwise reset every flower to the origin.
- Low remains a clean reduction: no maps or leaf cards, simple flower heads and central jet, and fewer
  plants and decorative details. No dependency, asset download, protocol or gameplay-rule change is
  introduced. The scenes remain procedural interpretations, not pixel-identical photoreal renders.

## 14. Documentation impact

- **Documentation required:** yes
- **Reason:** the ground-floor layout, the fixture catalog and the mall look changed.
- **Game Codex:** `docs/game/world.md`, `art-bible.md` — update
- **Engineering Manual:** `docs/technical/testing.md` — update (mall/plaza probes and focused checks);
  `docs/technical/rendering-performance.md` — update (lighting, materials, geometry and staging)
- **ADRs:** none — no stack, cost or security-model change
- **Templates/governance:** none
