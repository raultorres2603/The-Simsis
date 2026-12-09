# TASK-018 — Review round 1

Independent review of the implementation commit `ab856b8` on branch
`docs/asset-source-registry` (rebased onto `main 15562ba`). Worktree:
`/var/home/raultorraco/.local/share/opencode/worktree/4b30af/task018-source-registry`. Reviewer:
`qwen3.7-plus` (Reviewer role). Review date: 2026-12-09.

## Outcome

**APPROVED**

All 16 acceptance criteria pass, no blocking findings, no High/Medium issues. Two Low findings are
recorded and do not block approval.

## Scope assertions

`git diff --name-only main...HEAD` returns exactly:

- `docs/adr/ADR-0006-asset-source-registry.md` (new, 137 lines)
- `docs/adr/README.md` (one new row plus `Last reviewed` refresh)
- `docs/reviews/TASK-018/evidence.md` (new, 313 lines)
- `docs/specs/TASK-018-asset-source-registry.md` (new, 696 lines — spec + Orchestrator record)
- `docs/tasks/TASK-018.md` (new, 134 lines — Orchestrator-owned record)
- `docs/technical/assets-licensing.md` (+192 lines: registry, rejection, agent guide, metadata)
- `opencode.json` (+5 lines: the single approved `mcp.servers.3dassets` object)

`AGENTS.md`, the canonical handbook, art direction, reference, Game Codex, templates, ADR-0001
through ADR-0005, role prompts, `apps/**`, `packages/**`, `scripts/**`, `supabase/**`,
`THIRD_PARTY_NOTICES.md`, `apps/web/public/assets/**`, package/lock files, Compose, Containerfiles,
CI, and deployment configuration are untouched. No asset was downloaded or changed; the verifier
still reports 68 files / 16,253,850 B / 20,524,092 B absolute cap.

## Acceptance criteria checklist

| AC    | Result | Evidence                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ----- | ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AC-01 | PASS   | Rebased on `main 15562ba` (post-TASK-017, PR #5). ADR-0005 present and indexed in `docs/adr/README.md` at line 42. `docs/technical/assets-licensing.md` reports **68 files / 16,253,850 bytes / cap 20,524,092 B** at line 210 and line 659. The 44-file / 16,329,788-byte values appear only as the TASK-016 baseline at line 213, clearly historical. ShareTextures manual-intake policy intact at lines 28–32 and ADR-0005 cross-links.                                                                                                                                                                                                                                                                                                                                                    |
| AC-02 | PASS   | Registry contains all nine providers: Poly Haven, ambientCG, ShareTextures, Sketchfab, Smithsonian Open Access, NASA, 3DAssets.dev, CGBookcase, 3DTextures.me (`assets-licensing.md` lines 111–123). The exact required-provider-links table is at lines 125–140. All required columns (class, dated license basis, access, automation, intake verification, attribution, verifier/notices) are present and populated per row.                                                                                                                                                                                                                                                                                                                                                                |
| AC-03 | PASS   | Classes at `assets-licensing.md` lines 57–69 are exactly `scripted-cc0`, `manual-browser`, `per-asset-verified`, `agent-api`, `rejected`; “candidate” is explicitly a state within `per-asset-verified` (line 60). Poly Haven/ambientCG → `scripted-cc0`; ShareTextures → `manual-browser`; Sketchfab/Smithsonian/NASA → `per-asset-verified`; 3DAssets.dev → `agent-api`; CGBookcase and 3DTextures.me → `per-asset-verified` with explicit “**candidate only; not blanket-approved**” labels at lines 122–123.                                                                                                                                                                                                                                                                              |
| AC-04 | PASS   | All provider license findings are labeled **verified 2026-12-08** (line 51). Recheck-at-intake rule at lines 52–55. Account-gated free routes only through manual flows (lines 78–82, no card/payment). Sketchfab row admits **CC0 only** and rejects CC-BY/NC/ND/Editorial/paid (line 118). The CC-BY exception preserved at lines 73–76 is restricted to a future task expressly approving an exact asset and using the ADR-0005 attribution pattern.                                                                                                                                                                                                                                                                                                                                       |
| AC-05 | PASS   | Rejection register at `assets-licensing.md` lines 142–155 covers all seven: SceneCrate paid packs, Fab/Quixel, 3DTexel credits, Mint.gg paid tiers, KTX2/Basis, Draco/meshopt, 8K. All are tagged `rejected` with dated reasons and explicit permanent guardrails. Lines 157–159 forbid silent revival and require fresh dated evidence plus an approved asset task plus a new ADR if the durable policy changes.                                                                                                                                                                                                                                                                                                                                                                             |
| AC-06 | PASS   | `docs/adr/ADR-0006-asset-source-registry.md` uses the template structure (Status accepted / Date 2026-12-08 / Owner product / Last reviewed 2026-12-09 / Source of truth / Related spec / Related code / Deciders / Supersedes none / Superseded by none). Sections: Context (lines 14–31, includes untrusted research and independent 2026-12-08 verification), Decision (lines 33–62, all five points including rejection register and MCP hook), Runtime and repository boundary (lines 64–70), Compliance (lines 72–79, explicitly complies with and does not supersede ADR-0001 and ADR-0005), Consequences (lines 81–113), Alternatives considered (lines 115–125, seven rejected alternatives), Links (lines 127–137). Indexed in `docs/adr/README.md` at line 43.                     |
| AC-07 | PASS   | `opencode.json` parses; `mcp.servers.3dassets` is exactly `{"type":"remote","url":"https://3dassets.dev/mcp","oauth":false}`. Structural assertions confirmed: `$schema` unchanged, `default_agent` unchanged, Mixamo object byte-identical to the `main` version, only `mcp.servers.3dassets` added; no `headers`/`environment`/`command`/`disabled` keys; no `.opencode/opencode.json(c)`; no dependency. The `git diff main -- opencode.json` is a pure 5-line addition (confirmed in evidence at lines 131–144).                                                                                                                                                                                                                                                                          |
| AC-08 | PASS   | Agent guide in `assets-licensing.md` at lines 161–206 documents read-only allowed tools (line 171), search contract and `data` envelopes (lines 176–181), no-invented-data rule (lines 182–186), per-asset CC0 and verbatim `license.attributionText` preservation (lines 187–189), no-runtime third-party rule (lines 190–194), dated rate limits and 429/Retry-After/-32029 behavior (lines 195–201), failure/rollback (lines 202–206). Linked to `opencode.json`, ADR-0006, `skill.md`, MCP guide, and `/api/v1/openapi.json`.                                                                                                                                                                                                                                                             |
| AC-09 | PASS   | Independent Reviewer re-ran the credential-free REST smoke on 2026-12-09: `GET https://3dassets.dev/api/v1/assets?q=bench&limit=1` returned HTTP 200 with `ratelimit-limit: 10000`, `ratelimit-remaining: 9999`, `ratelimit-reset: 32`; response `data` is an array; the single returned item had `status: published`, `license.slug: cc0-1.0`, `license.name: CC0 1.0 Universal`, and no `attributionText` (not invented). A follow-up detail call returned HTTP 200 with `data` as an object and the same CC0 evidence. `opencode mcp list` run from the worktree reports `3dassets connected`. The `No MCP servers configured` transient is disclosed in the evidence (lines 161–164) and the Streamable-HTTP JSON-RPC fallback is described in the evidence at lines 183–196 and 200–207. |
| AC-10 | PASS   | `git diff --name-only main...HEAD` shows no change under `apps/**`, `packages/**`, `scripts/**`, `supabase/**`, asset files, manifests, notices, package/lock files, Compose, Containerfiles, CI, or deployment configuration. `node scripts/verify-assets.mjs` exits 0 with `68 files, 16253850 bytes total (cap 20524092 B)`. No asset was downloaded by this change; no asset file was modified.                                                                                                                                                                                                                                                                                                                                                                                           |
| AC-11 | PASS   | `assets-licensing.md` lines 86–90 state raw sources never enter Git/evidence/container and the bundle/build/CI/containers/deployed services never call a provider API/CDN. ADR-0006 lines 64–70 restate the same boundary. Both documents link the rule to the same invariant.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| AC-12 | PASS   | `git diff main -- AGENTS.md` is empty; ADR-0001 through ADR-0005, `.opencode/agents/**`, `docs/technical/agents-workflow.md`, the canonical handbook, art direction, `docs/reference/**`, Game Codex, and templates are untouched. The new registry is linked from the existing assets page (`assets-licensing.md`) and the ADR index, with the reason for not editing `AGENTS.md` documented in `assets-licensing.md` lines 167–169 and ADR-0006 Neutral consequences line 111–113.                                                                                                                                                                                                                                                                                                          |
| AC-13 | PASS   | `corepack pnpm docs:check` exits 0: `docs:check: OK (98 docs, 818 internal links, 27 external links skipped, 0 warnings)`. All internal links in the new/modified files resolve on disk (verified: ADR-0006 → ADR-0001, ADR-0005, assets-licensing, handbook, opencode.json, spec, evidence, verify-assets.mjs; assets-licensing → ADR-0005, ADR-0006, opencode.json, spec, evidence). Portal and Engineering Manual routes remain reachable.                                                                                                                                                                                                                                                                                                                                                 |
| AC-14 | PASS   | Evidence lines 244–270 list every external link checked on 2026-12-09 with its HTTP status; 15/16 return 200; the Smithsonian `https://www.si.edu/openaccess` returns 403, which is honestly disclosed as provider rate-gating (not retried or bypassed, not used to promote the source) and recorded as consistent with the 2026-12-08 research observation. The CGBookcase and 3DTextures.me homepages return 200 but remain candidates (no promotion). The 2026-12-08 research date and the 2026-12-09 link-check date are distinguished in evidence lines 245–246.                                                                                                                                                                                                                        |
| AC-15 | PASS   | `corepack pnpm format:check` exits 0 (`All matched files use Prettier code style!`). `corepack pnpm check` exits 0, running format, docs, lint, typecheck (6 successful), tests (1+24+7 files / 21+265+77 tests passing), and build (3 successful). Reviewer re-ran both gates independently and observed the same results. Diff and config parse find no secret, authorization value, token, personal account data, raw source, or prohibited runtime reference. No rule or check was weakened.                                                                                                                                                                                                                                                                                              |
| AC-16 | PASS   | `docs/reviews/TASK-018/evidence.md` contains actual command results for rebase baseline, docs/format/full checks, verifier, config parse, `opencode mcp list`, MCP and REST smoke, external-link audit, changed-file scope, and negative secret/runtime checks. Reviewer wrote this checklist in `docs/reviews/TASK-018/review.md` (this file). `docs/tasks/TASK-018.md` was updated by the Orchestrator with spec/docs/evidence/review links and current status without rewriting locked decisions.                                                                                                                                                                                                                                                                                          |

## Commands executed and their results

| Command                                                                          | Result (Reviewer run)                                                                                                                                                       |
| -------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `cd <worktree> && git status && git log --oneline -5`                            | clean; tip `ab856b8`, base `15562ba`                                                                                                                                        |
| `git diff --name-only main...HEAD`                                               | 7 files (5 deliverables + spec + task record), no product/runtime/asset file                                                                                                |
| `git diff main -- AGENTS.md`                                                     | empty (untouched)                                                                                                                                                           |
| `python3` structural assertions on `opencode.json`                               | PASS: `$schema`/`default_agent`/Mixamo unchanged; 3dassets exact `{type:remote, url:https://3dassets.dev/mcp, oauth:false}`; no forbidden keys                              |
| `git diff main -- opencode.json`                                                 | pure 5-line addition at end of `servers`                                                                                                                                    |
| `corepack pnpm docs:check`                                                       | exit 0; `docs:check: OK (98 docs, 818 internal links, 27 external links skipped, 0 warnings)`                                                                               |
| `corepack pnpm format:check`                                                     | exit 0; `All matched files use Prettier code style!`                                                                                                                        |
| `corepack pnpm check`                                                            | exit 0; all 6 tasks successful (format, docs, lint, typecheck, test, build)                                                                                                 |
| `node scripts/verify-assets.mjs`                                                 | exit 0; `68 files, 16253850 bytes total (cap 20524092 B; net +1992632 B of 4 MiB) … All checks passed.`                                                                     |
| `curl https://3dassets.dev/api/v1/assets?q=bench&limit=1`                        | HTTP 200; `ratelimit-limit: 10000`, `ratelimit-remaining: 9999`, `ratelimit-reset: 32`; `data` is array; `license.slug: cc0-1.0`, `status: published`, no `attributionText` |
| `curl https://3dassets.dev/api/v1/assets/<slug>` (follow-up detail)              | HTTP 200; `data` object; `license.slug: cc0-1.0`, `license.url: https://creativecommons.org/publicdomain/zero/1.0/`, `status: published`, full stats returned               |
| `opencode mcp list`                                                              | `3dassets connected` (no auth/key/OAuth required)                                                                                                                           |
| Internal link existence checks on all new links in ADR-0006 and assets-licensing | all resolve                                                                                                                                                                 |
| `git diff main -- docs/technical/assets-licensing.md \| wc -l`                   | 232 (additive only; existing TASK-017 inventory lines preserved)                                                                                                            |

All results match the Implementer's evidence file.

## Security assessment

- No secret, authorization value, token, OAuth client field, cookie, or credential was introduced. The committed config has exactly three fields (`type`, `url`, `oauth: false`).
- All external responses (MCP and REST) are treated as untrusted input in the registry and ADR; repository policy wins over catalogue prose, loader snippets, or URLs.
- Raw source never enters Git/evidence/container; only optimized derivatives ship; the bundle/build/CI/containers never call a provider API or CDN.
- Read-only agent policy; write/account tools are forbidden by project policy even though advertised; no account is created.
- Rate-limit and 429/Retry-After handling is explicit and forbids looped retries, parallel evasion, or key/IP distribution.
- Server authority, client-input validation, user-owned tables, and RLS are unchanged.

## Zero-cost and free-tier assessment

- No paid service, card-required trial, or credit/billing path is introduced or approved.
- Rejection register documents seven permanently rejected routes; none is silently relabeled approved.
- MCP/REST reads are credential-free; the existing free-tier quotas are dated observations, not guarantees.
- No new npm dependency, local process, or supply-chain surface.

## Documentation impact assessment

- `## 14. Documentation impact` is present and complete in the spec (lines 624–696).
- Every doc listed as affected is updated in the same change:
  - `docs/technical/assets-licensing.md` (registry, rejection, agent guide, metadata refresh)
  - `docs/adr/ADR-0006-asset-source-registry.md` (new, accepted)
  - `docs/adr/README.md` (ADR-0006 indexed)
  - `opencode.json` (single MCP entry)
  - `docs/reviews/TASK-018/evidence.md` (new)
  - `docs/reviews/TASK-018/review.md` (this file)
- Docs listed as **none** are confirmed untouched: `AGENTS.md`, role prompts, handbook, art direction, Game Codex, templates, ADR-0001 through ADR-0005, `docs/README.md`, `docs/technical/README.md`, `docs/technical/agents-workflow.md`, rendering-performance, architecture/development/deployment/networking/persistence/testing/documentation.md, README.md, THIRD_PARTY_NOTICES.md, package.json, pnpm-lock.yaml, .gitignore, .containerignore, and Compose/Containerfiles/CI.
- `npx pnpm docs:check` passes (98 docs, 818 internal links, 27 external links skipped, 0 warnings).
- No canonical handbook, API/type definition, or i18n source was duplicated as a second source of truth.
- The reason for keeping the provider-specific guide in the Engineering Manual instead of `AGENTS.md` or role prompts is documented (assets-licensing.md lines 167–169; ADR-0006 Neutral consequences lines 111–113).

## Findings

### Critical

None.

### High

None.

### Medium

None.

### Low

- **L1 — Evidence mentions `opencode mcp list` returned `mixamo connected` but does not discuss the other connected MCPs.** The list shows brevo/browse/context7/github/render/supabase alongside mixamo and 3dassets. This is informational — those are the global user-level MCPs, not part of the project config under review. Not a defect; flag for completeness only.
- **L2 — `Last reviewed: 2026-12-09` in both `assets-licensing.md` and `docs/adr/README.md` uses the implementation date rather than the provider-research date.** This is consistent with the metadata-refresh convention used elsewhere in the repo (the review date of the document, not the research date of its contents; contents carry their own 2026-12-08 verification). Not a defect.

## Required follow-up actions

None blocking. The Orchestrator may proceed with the push + PR flow per `AGENTS.md`. The user performs the final review and merge.

## Declaration

This review was performed independently from the Implementer. No code, documentation, or config was edited during the review. All commands were re-run and their output was read; no green-build claim was accepted without verification.
