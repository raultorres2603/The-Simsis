# TASK-<id> — <Title>

## 1. Title and task ID

- **Title:** TASK-<id> — <Title>
- **Task ID:** TASK-<id>
- **Spec path:** `docs/specs/TASK-<id>-<slug>.md`
- **Status:** draft | READY for implementation | BLOCKED
- **Inspected state:** <date and evidence inspected>
- **Dependencies:** <tasks, specs, or none>
- **Readiness:** <open decisions or none>

## 2. Context

<Current state, relevant files, constraints, and the problem this task solves.>

## 3. Goal

<One paragraph describing the outcome. State what the result is not.>

## 4. Functional requirements

### 4.1 <Group>

- <Requirement.>

## 5. Non-functional requirements

- **Zero cost and no new dependencies.** <Or the approved exception.>
- **No network.** <If relevant.>
- **Performance.** <Budgets and measurements.>
- **Reliability.** <Failure behavior.>
- **Determinism.** <Ordering and repeatability.>
- **Cross-platform.** <Paths, line endings, and spaces.>
- **Accuracy.** <Current versus future behavior.>
- **Accessibility.** <WCAG and reduced-motion expectations.>
- **i18n.** <English artifacts; Spanish-first player copy through i18n keys.>
- **Security.** <Secrets, validation, and server authority.>
- **Maintainability.** <Ownership and source links.>
- **Reviewability.** <How a reviewer verifies the claims.>

## 6. Out of scope

- <Excluded work.>

## 7. Affected modules and files

### New files

| Path | Purpose |
| ---- | ------- |
|      |         |

### Modified files

| Path | Change |
| ---- | ------ |
|      |        |

### Explicitly untouched

| Path / area | Reason |
| ----------- | ------ |
|             |        |

## 8. Data and API contracts

<Network, database, file, and documentation-system contracts. State that runtime contracts are
unchanged when they are.>

## 9. Security considerations

- <Trust boundaries, validation, secrets, RLS, and zero-cost guardrails.>

## 10. Free-tier and deployment impact

| Area | Task use | Free-tier / deployment impact | Guardrail |
| ---- | -------- | ----------------------------- | --------- |
|      |          |                               |           |

## 11. Acceptance criteria (testable)

- [ ] **AC-01 — <Name>.** <Testable statement.>

## 12. Test scenarios

### TS-01 — <Scenario>

1. <Step.>
2. Expected: <result.>

## 13. Open questions and assumptions

### Open questions

<None blocking, or the decisions needed.>

### Assumptions

- <Assumption and impact if false.>

### Risks and mitigations

| Risk | Mitigation |
| ---- | ---------- |
|      |            |

## 14. Documentation impact

- **Documentation required:** yes | no
- **Reason:** <if no, explain; if yes, summarize>
- **Game Codex:** `docs/game/<file>.md` — create/update/remove, or `none — <reason>`
- **Engineering Manual:** `docs/technical/<file>.md` — create/update/remove, or `none — <reason>`
- **ADRs:** `docs/adr/<file>.md` — new/update/supersede, or `none — <reason>`
- **Templates/governance:** `docs/templates/<file>.md`, `AGENTS.md`, `.opencode/agents/<file>.md` — create/update, or `none — <reason>`
- **Root/project docs:** `README.md`, `THIRD_PARTY_NOTICES.md` — create/update, or `none — <reason>`
- **Historical records:** `docs/tasks/<id>.md`, `docs/specs/<file>.md`, `docs/reviews/<file>.md` — create/update, or `none — <reason>`
- **Validation:** `npx pnpm docs:check`; manual checks: <list or none>
