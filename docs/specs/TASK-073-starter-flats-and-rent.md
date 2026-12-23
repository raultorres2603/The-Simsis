# TASK-073 — Starter flats, streets and rent

## 1. Title and task ID

- **Title:** TASK-073 — Starter flats, streets and rent
- **Task ID:** TASK-073
- **Spec path:** `docs/specs/TASK-073-starter-flats-and-rent.md`
- **Status:** implemented on branch `feature/task-072-073-gem-promotions-and-homes`, not merged, not deployed.
- **Dependencies:** TASK-071 (salaries), TASK-072 (same branch), TASK-041 and TASK-055 (map catalog, beds).
- **Readiness:** no open decisions.

## 2. Context

Phase 2 of the [neighbourhoods and homes](../game/roadmap.md#neighbourhoods-and-homes) plan. The owner asked that every
player starts renting a 65 m² flat with a basic kitchen and bathroom, in buildings that appear by themselves, hold five
players at most and always stay in the same place. Salaries had no fixed cost to pay until now.

## 3. Goal

Every account has a fixed address, a flat it can walk into, neighbours, and a rent taken from its payslips. It is not a
furniture editor, a housing market or a way to visit others.

## 4. Functional requirements

### 4.1 Addresses

- An account gets the first free flat when its profile is created; earlier accounts got one in the migration, oldest
  first. A building has five flats: two on the first floor, two on the second and one on the third.
- A new building starts when all the others are full. Nobody moves. Only the flat of a deleted account is reused.

### 4.2 The street

- Each street has two buildings and its own room, so its ten residents fit in the ten places of a room.
- A gate in the plaza leads to the player's own street. Only the door of the own building opens; the other one explains
  which number is the player's.
- The balcony shows the state of each flat: plants when somebody lives there, closed shutters when free, and an orange
  awning on the player's own.

### 4.3 The flat

- 10 × 6.5 m: living room, kitchen, bathroom and bedroom, the same for everyone. The bed, the sofa and the table work as
  in the shopping centre; kitchen and bathroom are furniture only.
- Its room is private to the account.
- Leaving puts the player in front of their building.

### 4.4 Rent

- 890 € per game month, taken on the payday from the salary, and never more than the salary.
- Without a job there is no payday and no rent.
- The payslip dialog and the payslip list show the rent.

### 4.5 Home panel

- Address, size, rent, buttons to go in and to the street from anywhere, and the residents of both buildings.

### The rent

The Generalitat publishes the average rent of the contracts signed in Barcelona by district
([first half of 2026](https://habitatge.gencat.cat/ca/dades/indicadors_estadistiques/estadistiques_de_construccio_i_mercat_immobiliari/mercat_de_lloguer/lloguers-barcelona-per-districtes-i-barris/),
read on 2026-12-22). The cheapest district is Nou Barris, at 13.69 €/m²: 65 m² make 889.85 €, rounded to 890 €. The most
expensive one, Sarrià-Sant Gervasi, is at 19.07 €/m². The lowest salary is 1,400 €, so at least 510 € are left.

## 5. Non-functional requirements

- **Zero cost and no new dependencies or assets.** Procedural geometry and the photographic textures already shipped.
- **Performance.** Budgets of the graphics tiers; results in the [evidence](../reviews/TASK-073/evidence.md).
- **Reliability.** If the address cannot be read, the street and home doors say so and ask for it again.
- **Accessibility.** Native dialog and buttons, 44 px targets, text for every state shown by colour.
- **i18n.** Spanish and English complete. The street name is a proper noun.
- **Security.** Section 9.

## 6. Out of scope

Furniture editing, buying homes, mortgages, plots, visits, and using the kitchen or the bathroom.

## 7. Affected modules and files

| Path                                                                                                             | Change                                   |
| ---------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| `supabase/migrations/20261223000200_homes_and_rent.sql`                                                          | `homes`, addresses, residents, rent      |
| `packages/game-config/src/homes.ts`, `maps.ts`, `worlds/street.ts`, `worlds/house.ts`                            | Rules, map ids and both worlds           |
| `apps/game-server/src/auth/roomAccess.ts`, `index.ts`                                                            | Street rooms and private homes           |
| `apps/web/src/home/`, `game/world/homeTravel.ts`, `travel.ts`                                                    | Reading the home; which door leads where |
| `apps/web/src/game/scene/home/`                                                                                  | Street, building, flat and furniture     |
| `apps/web/src/ui/panels/HomePanel.tsx`, `MapPanel.tsx`, `ui/PayslipDialog.tsx`, `ui/illustrations/WorldPlan.tsx` | Interface                                |

`MallPlan.tsx` is now `WorldPlan.tsx`, which draws every map but the plaza. `WorldDefinition.cameraZoom` brings the camera
closer in the flat.

## 8. Data and API contracts

See [Homes and rent](../technical/persistence.md#homes-and-rent-task-073) and
[Room ID grammar](../technical/networking.md#room-id-grammar). Protocol 8, shared with TASK-072: `payslip.rentCoins`.

## 9. Security considerations

- The browser cannot choose or change an address or a rent: `homes` is `SELECT`-only and `assign_home` has no grant.
- `house:<account id>` is checked against the verified token before the upgrade reaches the room; others get `403`.
- `street_residents` returns names, already public in every room, for the caller's street only, and no account id.

## 10. Free-tier and deployment impact

One row per account; one more room per open home and per active street, both idle without players. Migrate, then deploy
the server and the web; open tabs must reload.

## 11. Acceptance criteria (testable)

- [x] **AC-01 — Addresses.** Buildings fill up in order with five flats, a freed flat is reused and nobody else moves
      (`verify.sql`); simultaneous sign-ups never share a flat ([evidence](../reviews/TASK-073/evidence.md)).
- [x] **AC-02 — Rent.** The payday pays salary minus rent, never less than zero (`verify.sql`).
- [x] **AC-03 — Authority.** The browser cannot write homes or call `assign_home` (`verify-local-supabase.sh`).
- [x] **AC-04 — Privacy.** Another account cannot join a home (`roomAccess.test.ts`, and live).
- [x] **AC-05 — Doors.** Own building only, and home leads back to it (`homeTravel.test.ts`, and live).
- [x] **AC-06 — Worlds.** Every seat and door can be reached on foot from every entry (`homeWorlds.test.ts`).
- [x] **AC-07 — Interface.** Street, flat, panels and payslip on desktop and mobile
      ([evidence](../reviews/TASK-073/evidence.md)).

## 12. Test scenarios

### TS-01 — First evening at home

1. Create an account and go through the plaza gate **Ir a tu calle**.
2. Try the door of the other building. Expected: a notice with your number.
3. Enter your building, sleep in the bed, and leave. Expected: you are in front of your building.

## 13. Open questions and assumptions

### Assumptions

- "Always in the same place" is per street: building N is always on the same street and side.
- One flat model for everyone; sizes and prices of other flats come with phase 4.

### Risks and mitigations

| Risk                                                   | Mitigation                                                 |
| ------------------------------------------------------ | ---------------------------------------------------------- |
| An account without a job lives for free                | Accepted: it also earns nothing.                           |
| `assign_home` reads every address for each new account | One indexed scan per sign-up; revisit with many thousands. |

## 14. Documentation impact

- **Documentation required:** yes
- **Game Codex:** `docs/game/world.md`, `systems.md`, `hud.md`, `roadmap.md` — updated.
- **Engineering Manual:** `docs/technical/persistence.md`, `networking.md`, `testing.md` — updated.
- **ADRs:** none — `house:<user_id>` rooms are the ones the architecture handbook already planned.
- **Templates/governance:** `AGENTS.md` — economy tables.
- **Root/project docs:** none — no new asset or command.
- **Historical records:** `docs/tasks/TASK-073.md`, `docs/reviews/TASK-073/evidence.md` — created.
- **Validation:** `npx pnpm docs:check`.
