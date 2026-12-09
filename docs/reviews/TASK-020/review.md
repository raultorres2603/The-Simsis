# TASK-020 Review Report — Agent framework model lineup refresh

> **Reviewer:** Reviewer role subagent, `opencode-go/qwen3.8-flash#xhigh` (the new default Reviewer
> pin), independent of the Implementer (`opencode-go/minimax-m4#high`).
> **Target:** `da249e0` + `84971b7` on `feature/agent-model-refresh`, base `main` = `84855a8`.
> **Date:** 2026-12-09.

## Overall outcome: **APPROVED**

All fifteen acceptance criteria are met and independently reproduced. Findings are Low/Info only —
none blocks approval. Per the Reviewer role no files were committed by the Reviewer; this report was
returned as text and persisted by the Orchestrator.

## Acceptance criteria checklist

| AC    | Result | Evidence (commands run by the Reviewer)                                                                                                                                                                                                                                                                                                                                                                                      |
| ----- | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AC-01 | PASS   | `sed -n '4p'` + exact `test` equality on all four role files: specifier/implementer = `model: opencode-go/minimax-m4#high`, reviewer/orchestrator = `model: opencode-go/qwen3.8-flash#xhigh`; all four `test`s exit 0.                                                                                                                                                                                                       |
| AC-02 | PASS   | Per-file diffs show a single line-4 `model:` change in the three role prompts; whole-file-minus-line-4 md5-identical to base (specifier `64b888b9`, implementer `e8a00901`, reviewer `d80ef5eb`). Orchestrator frontmatter (incl. all `permissions`) md5-identical (`ff688372…`); its diff is exactly one hunk `@@ -123,27 +123,65 @@` confined to `## Model effort policy`.                                                 |
| AC-03 | PASS   | `diff -u` of the spec §4.4 literal six lines vs `AGENTS.md` → byte-exact. Intro sentence now says "pins a model and default reasoning effort"; orchestrator policy link retained; no universal-high claim remains (grep exit 1).                                                                                                                                                                                             |
| AC-04 | PASS   | `diff -u` of §4.3 table vs orchestrator.md → byte-exact. All four override strings present and correctly attributed, including the explicit sentence that the named Kimi fallback **takes precedence** over generic MiniMax `#max` for ambiguous/knowledge-heavy specs; `subagent` override mechanism retained.                                                                                                              |
| AC-05 | PASS   | Four variant ladders byte-exact vs §4.1; "no `high` rung" stated twice (line 128; lines 157–158); `rg 'Every agent defaults to high\|Reviews keep `high`\|qwen3\.8-flash#high' AGENTS.md .opencode/agents` → empty; Reviewer rows assign only `xhigh`.                                                                                                                                                                       |
| AC-06 | PASS   | ADR-0007: exact H1, `Status: accepted`, Date/Last reviewed 2026-12-09, Owner engineering, Related spec path, Deciders, `Supersedes: none`, all template sections; decision and ladder tables byte-exact vs §4.1; dated-evidence framing; privacy rejection of contributor models with anti-silent-relaxation clause; single-provider + six-day maturity risks; re-review **2026-12-23**; no Extra Usage; all required links. |
| AC-07 | PASS   | `diff -u` of the exact §4.5 row vs `docs/adr/README.md:44` → byte-exact, after ADR-0006; ADR-0001…0006 not in the diff; README hunk is a single added line.                                                                                                                                                                                                                                                                  |
| AC-08 | PASS   | Record entered history at `specified` with §14 copied (`da249e0`); `84971b7` (Orchestrator) advanced to `in-review`; no fabricated transitions or review results; 2026-12-23 follow-up preserved.                                                                                                                                                                                                                            |
| AC-09 | PASS   | `docs/technical/**`, `docs/README.md`, `.github/**`, `opencode.json` absent from the diff; `docs/technical/agents-workflow.md` contains zero model-name matches, confirming it needs no change.                                                                                                                                                                                                                              |
| AC-10 | PASS   | `node scripts/check-docs.mjs` → exit 0: `docs:check: OK (102 docs, 826 internal links, 27 external links skipped, 0 warnings)` — reproduces the recorded output exactly.                                                                                                                                                                                                                                                     |
| AC-11 | PASS   | `npx --yes prettier@3.10.2 --check` on exactly the nine files → exit 0, "All matched files use Prettier code style!". Repo-wide `format:check` deferred to CI (AC-15).                                                                                                                                                                                                                                                       |
| AC-12 | PASS   | `git diff --name-only 84855a8..HEAD` = exactly the nine §7 paths; working tree clean.                                                                                                                                                                                                                                                                                                                                        |
| AC-13 | PASS   | TS-05 anchored `^model:` stale-pin audit with frozen-history exclusions → no output; negated AGENTS old-row search succeeds; current-file Kimi `#high` occurrences are all approved-fallback usage; old-default prose appears only as dated decision evidence in TASK-020/ADR-0007.                                                                                                                                          |
| AC-14 | PASS   | Forbidden-path grep (apps, packages, supabase, scripts, .github, .agents, opencode.json, lockfiles, compose, docs/technical, canonical handbook, art-direction, reference, reviews, TASK-001…018) → zero matches. Historical model mentions untouched.                                                                                                                                                                       |
| AC-15 | PASS   | Record's Implementation/Verification sections match what the Reviewer reproduced; the AC-15 blocker is honest and verified (`node_modules` absent, Node v24.23.0 present); recorded `9 files, 1059+/21−` matches `git show --shortstat da249e0`; `84971b7` is a 1-file, +6/−1 record advance.                                                                                                                                |

## Findings

1. **Low-1** — `.opencode/agents/orchestrator.md` (re-review guideline): "may drop to `high`/`low` …
   only to a variant the selected model actually supports" still names `high` as a drop target even
   though the Reviewer default model has no `high` rung. Mitigated by the same sentence's qualifier,
   the Reviewer bullet, and the ladder table; the AC-05 literal grep (`qwen3.8-flash#high`) stays
   clean. Advisory fix: reword to "may drop to a lower supported rung (see the variant ladders)".
2. **Low-2** — `docs/adr/ADR-0007-agent-model-lineup.md`: "and its `high` rung does not fit the new
   ladder policy" is ambiguous — `qwen3.7-plus` does have a `high` rung; what fails is the new lineup
   standard. Not false, but invites misreading. Advisory fix: "…and the new lineup standardizes the
   Reviewer on `qwen3.8-flash#xhigh` with a Kimi fallback."
3. **Low-3** — `docs/tasks/TASK-020.md` status paragraph: the `in-review` advance stitched onto the
   prior text with an inline "— originally:" clause, producing one 163-char line. Cosmetic only
   (Prettier passes with `proseWrap: preserve`). Advisory fix on next record touch.
4. **Info-1** — The `implementing` status was never itself committed; compliant with spec §4.6
   (transitions are Orchestrator-owned), noted for process visibility.
5. **Info-2** — Pre-handoff workflow claims (spec approved before implementation; Implementer ran on
   `minimax-m4#high`) are not git-reproducible because spec and record were untracked at base;
   consistent evidence exists and nothing contradicts them.
6. **Info-3** — The reported Prettier whitespace deviation on the record's own new table cannot be
   diff-verified (added file); it touched no tracked content and the scoped nine-file gate passes, so
   it is acceptable as scoped. The AC-15 no-`node_modules` blocker is real and independently verified.

## Documentation impact assessment (spec §14)

- **Updated as required:** `AGENTS.md` (Four-role workflow table + adjacent override prose only), the
  four `.opencode/agents/*.md` files (three line-4 pins; orchestrator `## Model effort policy` only),
  new `docs/adr/ADR-0007-agent-model-lineup.md` per template, `docs/adr/README.md` (exact index row
  after ADR-0006), the spec, and the TASK-020 record with §14 copied and real evidence.
- **Verified unchanged:** ADR-0001…0006, `docs/technical/**` (incl. `agents-workflow.md`, confirmed
  model-name-free), `docs/README.md`, `README.md`, `THIRD_PARTY_NOTICES.md`, `opencode.json`,
  `.github/**`, templates, canonical handbook, art-direction, reference, skills, all TASK-001…018
  tasks/specs, and all `docs/reviews/**`.
- **Accuracy:** the record's documentation claims match the actual diff; they are accurate. Model
  pins live only in role frontmatter; tables elsewhere are approved decision summaries; no duplicate
  source of truth was introduced.

## Security assessment

No trust-boundary changes: server authority, validation, RLS, auth, and WebSocket contracts are
untouched (verified by diff scope). Role permissions byte-identical — model selection expanded no
edit/shell/subagent/push/deploy/secret capability (md5-verified). Secret scan of added lines: prose
matches only; no keys, tokens, or env values. The privacy rejection of contributor/free models is
durably recorded in ADR-0007 with an explicit anti-silent-relaxation clause.

## Zero-cost and free-tier assessment

Markdown-only change; no dependency, manifest, lockfile, CI, container, or provider configuration
touched. No new plan, card, paid trial, Extra Usage, or credits path; ADR-0007 and the orchestrator
policy codify shared-allowance discipline with dated figures framed as evidence, not quotas.
Verification used only free tooling and the existing subscription; no model invocations were made to
"test" pins (spec §6 respected).

## Required follow-up (none blocking approval)

1. Orchestrator persists this report under `docs/reviews/` and keeps `format:check` green.
2. Push + PR against `main`; full `npx pnpm check` must run and pass in PR CI before the PR is
   reported ready.
3. Low-1/Low-2/Low-3 wording nits fold into the 2026-12-23 re-review change or a later docs touch;
   no re-implementation round.
4. MiniMax M4 monitored trial re-review is mandatory on **2026-12-23** (owner: Orchestrator/user,
   real session evidence).

## Could not verify

- Intermediate pre-commit workflow states (record/spec untracked at base) — see Info-2.
- Repo-wide `pnpm format:check`/`lint`/`typecheck`/`test`/`build` — impossible in the dependency-free
  worktree; scoped checks reproduce green; full gate deferred to CI per spec §5/AC-15.
- Live catalog drift after 2026-12-09 — re-review material by design (spec §13).
