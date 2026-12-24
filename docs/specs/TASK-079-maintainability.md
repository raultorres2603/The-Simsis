# TASK-079 — Code that is easy to maintain

## 1. Title and task ID

- **Title:** TASK-079 — Code that is easy to maintain
- **Task ID:** TASK-079
- **Spec path:** `docs/specs/TASK-079-maintainability.md`
- **Status:** implemented on branch `feature/task-079-maintainability`, not merged.
- **Dependencies:** TASK-078 (its pull request goes first).
- **Readiness:** no open decisions.

## 2. Context

The owner asked (2026-12-24) for a cleanup of the code, reformatted to be maintainable, and for the skills to say that the code
agents write must be maintainable.

Measured before starting: 0.36 % of the lines were duplicated, but 36 functions were over a complexity of 20. The two worst were
the ones that every room message goes through: 119 in the browser and 92 in the server, with 409 lines.

## 3. Goal

The parts of the code that change most can be read one case at a time, nothing unused is left, and the state reached cannot get
worse without somebody noticing. The game behaves exactly as before.

## 4. Functional requirements

- **Messages:** one function for each message, in the browser and in the server.
- **Home editor:** no function over the limits.
- **Dead code:** files, functions and types that nothing uses are deleted; what only its own file uses is not exported.
- **Limits:** ESLint refuses new functions over a complexity of 20, 120 lines or 4 levels of nesting. The ones there are now are
  counted in `eslint-suppressions.json`.
- **Skill:** `maintainable-code`, linked from `AGENTS.md`, `safe-code-change` and `review-checklist`.
- **Builds:** the container build does not send caches and repository history.

## 5. Non-functional requirements

- No new dependency. No change of behaviour, protocol, data or appearance.

## 6. Out of scope

The 45 or so scene, wardrobe and panel files still over the limits. They are long but isolated, they draw every frame, and many have
no test of what they draw: splitting them needs its own visual and performance checks. The limits stop them from growing.

## 7. Affected modules and files

| Path                                                                     | Change                                             |
| ------------------------------------------------------------------------ | -------------------------------------------------- |
| `apps/web/src/net/`                                                      | `serverMessages.ts` and `remoteActions.ts` are new |
| `apps/game-server/src/rooms/`                                            | `homeSession.ts` and `tokenBucket.ts` are new      |
| `apps/web/src/ui/home/`, `home/`, `game/scene/home/editorPointer.ts`     | Shorter functions and components                   |
| `apps/web/src/game/**`                                                   | Dead code and needless exports                     |
| `eslint.config.mjs`, `eslint-suppressions.json`                          | Limits and what was over them                      |
| `.agents/repo-skills/maintainable-code/`, `.agents/skills/`, `AGENTS.md` | The skill and its links                            |
| `.dockerignore`, `.containerignore`                                      | Smaller build context                              |

## 8. Data and API contracts

None change.

## 9. Security considerations

None. The review of security is TASK-080.

## 10. Free-tier and deployment impact

None.

## 11. Acceptance criteria (testable)

- [x] **AC-01 — Same behaviour.** The messages without a test got one that passed on the old code and passes on the new
      (`serverMessages.test.ts`), and the existing tests did not change what they expect.
- [x] **AC-02 — Limits.** `pnpm lint` passes, and fails for a new function over them.
- [x] **AC-03 — Nothing unused.** No unused file or exported value is left in `apps/web`, `apps/game-server` and `packages`.
- [x] **AC-04 — Skill.** `skill-routing.test.mjs` checks that it exists and is linked.
- [x] **AC-05 — In the game.** The multiplayer smoke passes, and the editor works with mouse and keyboard up to the payment.

## 12. Test scenarios

### TS-01 — The ratchet

1. Write a function with 130 lines. Expected: `pnpm lint` fails.
2. Split one of the files in `eslint-suppressions.json`. Expected: `pnpm lint` asks to run `--prune-suppressions`.

## 13. Open questions and assumptions

- Unused **types** that are exported stay: they document the shape of what a function takes or returns.
- Unused exports are not checked by CI: the tool that finds them, Knip, is a new dependency and needs the owner's approval.

## 14. Documentation impact

- **Documentation required:** yes
- **Game Codex:** none — nothing changes for the player.
- **Engineering Manual:** `docs/technical/networking.md`, `testing.md`, `development.md`, `agents-workflow.md` — updated.
- **ADRs:** none.
- **Templates/governance:** `AGENTS.md`, `.agents/repo-skills/maintainable-code/SKILL.md` — the rule for every agent.
- **Root/project docs:** none.
- **Historical records:** `docs/tasks/TASK-079.md`, `docs/reviews/TASK-079/evidence.md` — created.
- **Validation:** `npx pnpm docs:check`.
