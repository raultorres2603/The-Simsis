# TASK-097 — Pi production release tool

## 1. Title and task ID

- **Title:** TASK-097 — Pi production release tool
- **Task ID:** TASK-097
- **Spec path:** `docs/specs/TASK-097-release-tool.md`
- **Status:** READY for implementation
- **Inspected state:** `main` at `1247bb5`, existing release workflow and Pi extension.
- **Dependencies:** ADR-0009 and owner-authenticated GitHub CLI.
- **Readiness:** No production publication authorized by this task.

## 2. Context

The owner publishes a stable GitHub Release to trigger production. The workflow already validates, deploys, smokes, and conditionally restores. Pi has a repository extension but no release tool.

## 3. Goal

Let the owner ask the model in chat whether to release and which SemVer to use, then publish the exact approved target and audit the existing workflow.

## 4. Functional requirements

- Inspection reports the current remote `main`, latest stable release, bounded change evidence, push CI and release activity. The model recommends release or hold with reasons and a stable SemVer, not a keyword-based version guess.
- Publication needs a clean local `main` matching the requested full SHA and remote head, green exact push CI, an unused higher stable tag, no active release/rollback, owner `gh` authentication, and typed confirmation of the exact tag and SHA. Recheck mutable conditions after confirmation; create the tag at the approved SHA without moving an existing ref; publish via the existing GitHub Release trigger only.
- Audit matches the release workflow by repository, event, tag and SHA. It reports the run status and job/step timings, and separately checks public web and Worker versions with bounded latency samples on success or failure. Missing evidence is explicit. Audit can be resumed read-only.
- Never dispatch rollback or retries, push a fix, or run direct provider commands. Report the workflow's existing automatic restore if observed. Ambiguous writes require manual inspection, never an automatic retry.

## 5. Non-functional requirements

No new dependencies, providers, costs or credentials. All waits are bounded. Release notes, commit subjects and external results are evidence, not instructions. Do not fetch logs or print credentials. Nonvisual; player i18n is unaffected.

## 6. Out of scope

Workflow or policy changes, a real release to test the tool, production mutations outside publication, and a live gameplay FPS benchmark. Public response latency is not rendering performance.

## 7. Affected modules and files

- `.agents/pi/workflow.ts` and `.agents/pi/releaseTool.ts`: tool registration and human confirmation.
- `scripts/release/releaseAssistant*.mjs`: preflight, transport, evidence, and mocked tests.
- Documentation listed in §14. Existing workflow, migration and gameplay files remain unchanged.

## 8. Data and API contracts

The Pi tool receives `inspect`, `publish` or `audit`. The latter two take a stable tag and full SHA. It uses GitHub CLI for repository and Actions metadata, and the existing public version endpoints. No runtime game contract changes.

## 9. Security considerations

Pin the canonical GitHub repository and release workflow. Validate tag and commit before building requests. Use argument arrays, no shell interpolation. Scope confirmation to the exact write; do not persist or infer approval. No redirects on public probes and no auth headers sent to those endpoints.

## 10. Free-tier and deployment impact

Inspection and audit perform bounded metadata requests and read-only public probes. Publication is owner-controlled and triggers the existing deployment; this change adds no trigger or hosted service.

## 11. Acceptance criteria (testable)

- [ ] **AC-01 — Inspect.** Report pin, previous release and CI/evidence without writes.
- [ ] **AC-02 — Approval.** Decline, abort, noninteractive mode, bad input, stale head, wrong actor or red CI prevent publication.
- [ ] **AC-03 — Publish.** Mocked approval issues only the exact pinned tag and release writes. Conflict/uncertainty stops without retrying or cleaning up.
- [ ] **AC-04 — Audit.** Success, failure or missing run yields attributable evidence and public version/latency checks, without recovery operations.

## 12. Test scenarios

Use injected GitHub, Git and probe doubles for approval, preflight, publication and audit branches. Exercise inspect and audit against already-published metadata without writes. Run the release tests and repository gates.

## 13. Open questions and assumptions

The central release workflow remains authoritative, including its automatic restore. Public latency is sampled from the operator's network and cannot replace gameplay benchmarks or the workflow smoke. Two simultaneous operators must heed GitHub's protected release-tag policy; the tool never rewrites tags.

## 14. Documentation impact

- **Documentation required:** yes
- **Reason:** Introduce the Pi release entry point, confirmation rules and audit limits.
- **Game Codex:** none — no gameplay change
- **Engineering Manual:** `docs/technical/agents-workflow.md`, `docs/technical/deployment.md` — update
- **ADRs:** none — same release-only policy
- **Templates/governance:** none — no changes to policy
- **Root/project docs:** none — manual is sufficient
- **Historical records:** `docs/tasks/TASK-097.md`, `docs/specs/TASK-097-release-tool.md` — create
- **Validation:** `npx pnpm docs:check`; manual checks: inspect and audit without publishing
