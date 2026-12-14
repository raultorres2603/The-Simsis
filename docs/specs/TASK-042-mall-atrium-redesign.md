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

## 14. Documentation impact

- **Documentation required:** yes
- **Reason:** the ground-floor layout, the fixture catalog and the mall look changed.
- **Game Codex:** `docs/game/world.md`, `art-bible.md` — update
- **Engineering Manual:** `docs/technical/testing.md` — update (mall probe)
- **ADRs:** none — no stack, cost or security-model change
- **Templates/governance:** none
