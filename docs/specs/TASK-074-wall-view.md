# TASK-074 — Wall view and doors in the flat

## 1. Title and task ID

- **Title:** TASK-074 — Wall view and doors in the flat
- **Task ID:** TASK-074
- **Spec path:** `docs/specs/TASK-074-wall-view.md`
- **Status:** implemented on branch `feature/task-074-wall-view`, not merged, not deployed.
- **Dependencies:** TASK-073 (the starter flat).
- **Readiness:** no open decisions.

## 2. Context

The inner walls of the starter flat are always cut at 0.95 m and their doorways are empty gaps. The owner asked to choose
how the walls are drawn, to see the doors, and to keep the choice in the account.

## 3. Goal

The player chooses between skirting only, half walls and full walls; full walls never hide the character; the choice
follows the account to any device. It is not the wall editor of phase 3: no wall can be moved or painted.

## 4. Functional requirements

### 4.1 The three views

| View           | Walls                       | Doors             |
| -------------- | --------------------------- | ----------------- |
| Skirting only  | A skirting board, 9 cm high | None, only a gap  |
| Half (default) | 0.95 m with a cap           | Frames and leaves |
| Full           | 2.7 m, with a lintel        | Frames and leaves |

- The view applies to the inner walls. The two outer walls at the back stay full and the two at the front stay a kerb.
- The skirting and the cap of the half wall end in the door frame, of the same material, so one line follows the wall and
  goes round the door.

### 4.2 Full walls make way

- A wall between the character and the camera fades around the character and comes back behind it, gradually, as the
  character walks. The rest of the wall stays opaque.
- The skirting and the door frames never fade, so the room keeps its outline. A door leaf in the way fades to a ghost,
  never completely, in the half view too.

### 4.3 Doors

- A door opens when the character comes near and closes behind it. Doors are only drawings: they block nobody, and the
  collision and the routes are the ones of TASK-073.

### 4.4 Choosing and keeping the view

- The Home panel has the three options, from anywhere. Inside the flat, a button beside **Wave** goes to the next one.
- The view is saved with the profile, like the language, and restored on sign-in. A new account starts with half walls.

## 5. Non-functional requirements

- **Zero cost and no new dependencies or assets.**
- **Performance.** No React state per frame. The shaders of the three views are compiled on arrival, so changing the view
  links none. Frame rate in the [evidence](../reviews/TASK-074/evidence.md).
- **Accessibility.** Buttons with `aria-pressed`, 44 px targets, a text notice after each change; with reduced motion the
  doors open and close at once.
- **i18n.** Spanish and English complete.

## 6. Out of scope

Editing walls, the view of the outer walls, other maps, locks, and collisions with doors.

## 7. Affected modules and files

| Path                                                                  | Change                                            |
| --------------------------------------------------------------------- | ------------------------------------------------- |
| `supabase/migrations/20261224000100_wall_view.sql`                    | `profiles.wall_view`                              |
| `packages/game-config/src/homes.ts`, `worlds/house.ts`                | The three views; the doorways                     |
| `apps/web/src/game/scene/home/innerWalls.ts`, `HouseWalls.tsx`        | Walls, frames, doors and fading                   |
| `apps/web/src/game/scene/home/houseShell.ts`, `HouseScene.tsx`        | The shell draws the solid part of the chosen view |
| `apps/web/src/account/accountPersistence.ts`, `state/useGameStore.ts` | Load, save and forget the view                    |
| `apps/web/src/ui/panels/HomePanel.tsx`, `ui/hud/ZoomControls.tsx`     | The two controls                                  |

## 8. Data and API contracts

`profiles.wall_view text not null default 'half'`, one of `baseboard`, `half` and `full`. See
[Profiles](../technical/persistence.md#publicprofiles). No protocol change.

## 9. Security considerations

A display preference in a row the owner can already update; the policies of `profiles` cover the new column and the check
constraint refuses other values. An unknown value read by the client becomes the default.

## 10. Free-tier and deployment impact

One short column. **Migrate before deploying the web:** the new client reads the column when it loads the account.
Clients from before the change keep working.

## 11. Acceptance criteria (testable)

- [x] **AC-01 — Views.** Each view draws the walls and doors of the table in 4.1 (`innerWalls.test.ts`, and live).
- [x] **AC-02 — Contour.** Skirting, cap and frame touch without gaps at both doors (`innerWalls.test.ts`, and live).
- [x] **AC-03 — Making way.** In every room, no opaque full wall stands between the character and the camera, and all
      are whole while the character is in the living room (`innerWalls.test.ts`, and live).
- [x] **AC-04 — Account.** The view survives signing out and signing in on another browser, and does not pass to another
      account (`accountPersistence.test.ts`, and live).
- [x] **AC-05 — Database.** Only the three values are accepted and only the owner can change them (`verify.sql`,
      `verify-local-supabase.sh`).
- [x] **AC-06 — Walking.** Seats and doors are still reachable (`homeWorlds.test.ts`).

## 12. Test scenarios

### TS-01 — Three ways to see the flat

1. Go home and press the wall button until the walls are full.
2. Walk into the bathroom and the bedroom. Expected: the doors open, and the walls in front of you fade as you move.
3. Sign out and sign in on another browser. Expected: the walls are still full.

## 13. Open questions and assumptions

### Assumptions

- "The walls" are the inner ones the owner described. Raising the two front walls would hide the whole flat.
- The skirting view has no doors, because the owner asked for them in the other two.

### Risks and mitigations

| Risk                                             | Mitigation                                                      |
| ------------------------------------------------ | --------------------------------------------------------------- |
| The web is deployed before the migration         | The account would not load; section 10 fixes the order.         |
| The tab closes within 1.5 s of changing the view | Accepted: the same debounced save as the name and the language. |

## 14. Documentation impact

- **Documentation required:** yes
- **Game Codex:** `docs/game/world.md`, `hud.md`, `roadmap.md` — updated.
- **Engineering Manual:** `docs/technical/persistence.md` — updated.
- **ADRs:** none — no durable decision beyond this spec.
- **Templates/governance:** none — no rule changes.
- **Root/project docs:** none — no new asset or command.
- **Historical records:** `docs/tasks/TASK-074.md`, `docs/reviews/TASK-074/evidence.md` — created.
- **Validation:** `npx pnpm docs:check`.
