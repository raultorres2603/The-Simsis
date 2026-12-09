# TASK-018: Approved asset-source registry and agent-native (MCP) asset intake

## Status

approved — Reviewer round 1 **APPROVED** (2026-12-09, `qwen3.7-plus#high`, `docs/reviews/TASK-018/review.md`
`4268b4e`): all 16 ACs, zero Critical/High/Medium; two informational Lows. Full gate, verifier,
live REST smoke, and `opencode mcp list` (`3dassets connected`) independently re-run by the
Reviewer; config delta verified as a pure 5-line addition with Mixamo byte-preserved. Branch
pushed; **MERGED** — PR #6 (`58bead2`), 2026-12-09; the `3dassets` MCP hook is live and the registry
is the canonical source policy for future asset tasks. Worktree removed post-merge. — originally: gate cleared 2026-12-09: TASK-017 merged (`15562ba`, PR #5); branch
`docs/asset-source-registry` rebased cleanly onto post-merge `main`; all spec assumptions verified
at the rebase — ADR-0005 exists (numbering free for ADR-0006) and the asset baseline is exactly
68 files / 16,253,850 B with `verify-assets.mjs` green. Spec **READY**, approved by Orchestrator
2026-12-08 after independent verification of its OpenCode-V2 MCP config claims against the official
docs (`mcp.servers` layout, remote `type/url/oauth:false`, no `enabled` field, Mixamo preserved):
`docs/specs/TASK-018-asset-source-registry.md`, 16 acceptance criteria, 5 test scenarios.
Implementer dispatched 2026-12-09 (`deepseek-v4.1-flash#high`). Intake background: Orchestrator
verified the user-nominated sources 2026-12-08. The user supplied a
ChatGPT Deep-Research session (`https://chatgpt.com/share/6b186186-3ec4-83eb-931b-444c020e9662`,
read as untrusted input) listing realistic asset sites and asked to add them as sources to the
project's AI/agent framework. All licenses were independently re-verified on 2026-12-08 (table in
Dependencies/notes); the user locked three decisions: (1) account-gated **free** sources are
allowed (login OK, payment never), (2) 3DAssets.dev is to be **wired as an MCP server** for agents
(explicit tooling approval), (3) the work lands on this branch `docs/asset-source-registry`
(cut from `main` 39e1cde) with repo edits applied **after TASK-017 merges** to avoid
`assets-licensing.md`/ADR collisions.

## Goal

Turn today's ad-hoc provider rules (Poly Haven/ambientCG scripted-CC0, ShareTextures manual-only
via ADR-0005) into a durable, classified **asset-source registry**: a provider table in
`docs/technical/assets-licensing.md` + a new **ADR-0006** generalizing intake classes and
per-asset verification, and an **MCP/HTTP agent hook for 3DAssets.dev** so future tasks (and the
agent team itself) can discover CC0 GLB props/models without re-researching sources per task.

## Scope

- Registry with intake classes: `scripted-cc0` (Poly Haven, ambientCG — license recheck at
  download), `manual-browser` (ShareTextures per ADR-0005), `per-asset-verified` (Sketchfab CC0
  filter; Smithsonian Open-Access items; NASA media with insignia caveats), `agent-api`
  (3DAssets.dev), plus an explicit `rejected` list with reasons.
- Verified findings (2026-12-08, fetched directly):
  - **3DAssets.dev** — CC0, no account for reads; REST `https://3dassets.dev/api/v1`
    (`/assets?q=...`, `/packs`), Streamable-HTTP MCP `https://3dassets.dev/mcp`, agent guide
    `https://3dassets.dev/skill.md`; preserve `license.attributionText` when present; documented
    rate limits (10k reads/min); `openapi.json` published.
  - **CGBookcase** — homepage claims "100% free, no restrictions"; no resolvable license/terms
    page today → allowlist per-set only with intake-time license capture.
  - **3DTextures.me** — free PBR sets advertised; license page not resolvable at expected paths →
    per-set intake verification.
  - **Sketchfab** — per-model licenses (CC0/CC-BY/NC/ND/Editorial/paid) confirmed on
    `sketchfab.com/licenses`; login required to download; Editorial is non-commercial → only CC0
    assets admitted, CC-BY only with recorded attribution; NC/ND/Editorial/paid rejected.
  - **Smithsonian** — Open Access program covers only some items; site rate-gated (403 observed)
    → per-asset verification, manual intake.
  - **NASA** — mostly public-domain media; insignia/trademark restrictions → per-asset, niche.
- Rejected (violate zero-cost/no-payment non-negotiables): **SceneCrate** credit packs
  ($9–$1000 confirmed on site), **Fab/Quixel Megascans** (Epic account + non-CC0 EULA + paid
  listings), **3DTexel** AI credits/billing (free library may stay per-asset-verified), **Mint.gg**
  sign-in + paid generation tiers (candidate for later if free-CC0 items are provable).
  GPT-suggested KTX2/Basis/Draco/meshopt/8K workflows are rejected (fixed stack, 1K/512 budget).

## Out of scope

- Downloading/introducing any specific asset (future tasks pick from the registry).
- Any paid account, card, or credit purchase; redistribution of raw sources.
- Game runtime/loader/bundle changes; no new npm dependencies (MCP hook is agent tooling only).
- Editing `docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md` and `docs/art-direction.md` (canonical).

## Constraints

- Zero cost, no card, no secrets; no credentials needed for the 3DAssets.dev read path; MCP config
  must not embed tokens.
- CC0-only intake for game assets; CC-BY only via per-asset attribution records (ADR-0005
  notices pattern).
- No-automated-access provider rules remain inviolable; account-gated sites use manual-browser
  intake exactly like ShareTextures.
- Rebase this branch onto post-TASK-017 `main` before implementation handoff.
- All artifacts in English; `corepack pnpm docs:check` + `format:check` must pass.

## Dependencies

- TASK-017 merge (its ADR-0005 + assets-licensing rework is the structure ADR-0006 extends).
- User approvals already given 2026-12-08 (account-gated free sources; 3DAssets.dev MCP wiring).

## Spec

`docs/specs/TASK-018-asset-source-registry.md` — **READY**, 16 ACs, 5 TS scenarios (Specifier
2026-12-08, `kimi-k3.1-pro#high`). Locks: five intake classes (`scripted-cc0`, `manual-browser`,
`per-asset-verified`, `agent-api`, `rejected`) with per-provider license basis/access/automation/
verification/attribution/record rules; CGBookcase and 3DTextures.me as candidate-only pending an
authoritative license capture; Sketchfab **CC0-only** (CC-BY explicitly not rescued by attribution
for this project's intake), Smithsonian designated Open-Access items only, NASA with insignia
checks; 3DAssets.dev `agent-api` with mandatory per-asset `license.slug: cc0-1.0` proof (historical
items may differ) and verbatim `attributionText` preservation; rejection register (SceneCrate paid,
Fab/Quixel, 3DTexel credits, Mint.gg paid, KTX2/Basis, Draco/meshopt, 8K); single `opencode.json`
addition `mcp.servers.3dassets = {type: remote, url: https://3dassets.dev/mcp, oauth: false}` with
Mixamo and all unrelated settings byte-preserved; ADR-0006 accepted content; rollback = delete the
one object.

## Documentation impact

- Required: yes
- Spec section: `docs/specs/TASK-018-asset-source-registry.md` §14 (to be written)
- Expected: `docs/technical/assets-licensing.md` (registry section), new
  `docs/adr/ADR-0006-asset-source-registry.md`, `docs/adr/README.md` index, project OpenCode MCP
  config file (exact path per spec), portal check in `docs/README.md` if required
- Spec section 14 required set: `docs/technical/assets-licensing.md` (registry, rejection register,
  agent guide, links), new `docs/adr/ADR-0006-asset-source-registry.md`, `docs/adr/README.md` index,
  `opencode.json` (single `mcp.servers.3dassets` object), `docs/reviews/TASK-018/evidence.md` +
  `review.md`; Orchestrator maintains this record. Game Codex, `AGENTS.md`, role prompts, handbook,
  art direction, `docs/reference/**`, product/runtime code, manifests, CI: **none**.
- Docs updated/verified: `docs/technical/assets-licensing.md` (registry, rejections, agent guide),
  `docs/adr/ADR-0006-asset-source-registry.md`, `docs/adr/README.md`, `opencode.json`,
  `docs/reviews/TASK-018/{evidence,review}.md` — Reviewer re-verified all
- Evidence: `corepack pnpm check` exit 0 (re-run by Reviewer); `docs:check` 98 docs / 0 warnings;
  verifier unchanged at 68 / 16,253,850 B; live smoke 2026-12-09 recorded
- Reviewer result: **approved** (round 1, 2026-12-09)

## Implementation

In progress (Implementer dispatched 2026-12-09). Worktree: opencode worktree
`task018-source-registry`, branch `docs/asset-source-registry` (rebased onto `main 15562ba`).
Effort note: spec dispatched at default `high`; config-schema claims were verified by the
Orchestrator against official V2 docs, not delegated. Worktree-only: the main checkout runs the
product branches and must not receive these edits.

## Review

Round 1 (2026-12-09): **APPROVED** — 16/16 ACs from independent inspection + re-runs. L1/L2
informational only (global MCP list; review-date metadata convention).

## Verification

Docs + agent-config change: `corepack pnpm docs:check`, `corepack pnpm check`, MCP config load
verification (agents see the 3dassets tools), one live CC0 search smoke request via the documented
read API, and registry-link integrity.

## Open questions / blockers

- Sequencing only: apply after TASK-017 merges.
- CGBookcase / 3DTextures.me license pages unresolved today → the spec must keep them
  per-set-verified rather than blanket-approved providers.
