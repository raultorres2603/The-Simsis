# TASK-080 — Security audit

## 1. Title and task ID

- **Title:** TASK-080 — Security audit
- **Task ID:** TASK-080
- **Spec path:** `docs/specs/TASK-080-security-audit.md`
- **Status:** implemented on branch `fix/task-080-security-audit`, not merged, not deployed.
- **Dependencies:** TASK-079 (its pull request goes first).
- **Readiness:** the findings S-08 to S-11 of the report wait for the owner.

## 2. Context

The owner asked (2026-12-24) for an audit of the project to find vulnerabilities and correct them.

## 3. Goal

What was found can be reproduced, is fixed, and has a test that fails if it comes back. What is not fixed is written down with its
reason.

## 4. Functional requirements

- **Door:** a socket without a valid token is refused, also when the server cannot verify tokens. Only `ALLOW_GUESTS=1` lets it in,
  and only the local containers set it.
- **Places:** three connections for each account and room. A connection silent for 75 seconds gives way to a new one when there is
  no place left.
- **Pace:** 120 messages at once and then 60 a second, or the connection is closed. Changes of name or look are repeated to the room
  10 at once and then one a second.
- **Keys:** the server looks for a new signing key at most every 30 seconds.
- **Storage:** an appearance has 2 KB at most, and a name nothing hidden.
- **Dependencies:** no known advisory.

## 5. Non-functional requirements

- Somebody who plays, with up to three windows in the same room, notices nothing.
- No new dependency; the version of one that was already there is raised.

## 6. Out of scope

Moderation, the settings of a hosted project and the findings S-08 to S-11.

## 7. Affected modules and files

| Path                                                         | Change                                     |
| ------------------------------------------------------------ | ------------------------------------------ |
| `apps/game-server/src/auth/`, `index.ts`, `env.ts`           | Door and keys                              |
| `apps/game-server/src/rooms/connections.ts`, `PlazaRoom.ts`  | Places and pace                            |
| `packages/game-config/src/gameplay.ts`                       | The limits                                 |
| `supabase/migrations/20261228000100_bounded_player_text.sql` | Storage                                    |
| `compose.yaml`, `.containerignore`, `pnpm-workspace.yaml`    | Guests of the smoke job, ignore file, glob |

## 8. Data and API contracts

No message changes. See [the limits of a room](../technical/networking.md) and
[RLS, grants, and ownership](../technical/persistence.md#rls-grants-and-ownership).

## 9. Security considerations

The whole task. The [report](../reviews/TASK-080/security-report.md) has the findings, the evidence and what was not covered.

## 10. Free-tier and deployment impact

A flood costs less of the free quota than before. Migrate, then deploy the server. The migration puts back the default look of a
character over 2 KB and names `Vecino` whoever has hidden characters in their name; the game never wrote either. **The game server
needs `SUPABASE_URL`: without it nobody enters.**

## 11. Acceptance criteria (testable)

- [x] **AC-01 — Door.** `socketAuth.test.ts`, and the attack S-01.
- [x] **AC-02 — Places and pace.** `flood.test.ts`, and the attacks S-02 and S-03.
- [x] **AC-03 — Keys.** `verifySupabaseToken.test.ts`, and the attack S-05.
- [x] **AC-04 — Storage.** `verify.sql`, and the attacks S-04 and S-06.
- [x] **AC-05 — Dependencies.** `pnpm audit` finds nothing.
- [x] **AC-06 — Playing.** Trips, reloads, walking and three windows work; the fourth waits and enters when one is closed (live).

## 12. Test scenarios

### TS-01 — As a deployed server

1. Start with `ALLOW_GUESTS=0 pnpm local:up` and open a socket to `ws://localhost:8788/rooms/plaza:001` without a token. Expected:
   `401`.
2. Play with an account. Expected: everything as usual.

## 13. Open questions and assumptions

- Three windows in one room are enough for a player who also tests with several.
- S-08 to S-11 of the report need a decision.

## 14. Documentation impact

- **Documentation required:** yes
- **Game Codex:** `docs/game/systems.md` — no guests.
- **Engineering Manual:** `docs/technical/networking.md`, `architecture.md`, `persistence.md`, `development.md`, `testing.md` — updated.
- **ADRs:** none.
- **Templates/governance:** `AGENTS.md` — the door and the limits.
- **Root/project docs:** none.
- **Historical records:** `docs/tasks/TASK-080.md`, `docs/reviews/TASK-080/security-report.md` — created.
- **Validation:** `npx pnpm docs:check`.
