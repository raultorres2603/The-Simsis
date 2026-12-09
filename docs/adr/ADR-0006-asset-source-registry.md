# ADR-0006 — Approved asset-source registry and agent-native intake

> **Status:** accepted
> **Date:** 2026-12-08
> **Owner:** product
> **Last reviewed:** 2026-12-09
> **Source of truth:** `docs/technical/assets-licensing.md`, `opencode.json`
> **Related spec:** `docs/specs/TASK-018-asset-source-registry.md`
> **Related code:** `opencode.json`, `scripts/verify-assets.mjs`, `apps/web/src/game/loaders/assetManifest.ts`, `THIRD_PARTY_NOTICES.md`
> **Deciders:** User (provider and tooling approval, 2026-12-08), Orchestrator, Implementer
> **Supersedes:** none
> **Superseded by:** none

## Context

The project needs a durable way to choose asset providers. Until TASK-017, provider rules were
reconstructed ad hoc for each task: Poly Haven and ambientCG had scripted CC0 intake, Mixamo had a
narrow user-provided exception, and every new source required fresh research. TASK-017 and
[ADR-0005](ADR-0005-sharetextures-manual-intake.md) added a stricter manual pattern for ShareTextures:
named asset pages, no automation, no direct-file redistribution, raw sources outside Git, sanitized
provenance, and deterministic fallbacks.

The user nominated an external research session and a list of candidate sites. The Orchestrator
treated that material as untrusted input and independently re-verified the providers and licenses on
2026-12-08. The findings are dated evidence, not permanent license claims. Ad-hoc per-task research
risks inconsistent license, payment, automation, and provenance decisions, and a homepage statement
such as “free” or “no restrictions” is not a captured license.

The project is zero-cost and card-free, ships only same-origin optimized derivatives, and enforces
provenance through a manifest, notices, and a verifier. Any durable provider decision must preserve
those constraints without adding a runtime dependency, an account requirement, or a paid tier.

## Decision

1. **Adopt the five-class registry as the current source of truth.** The controlled classes are
   exactly `scripted-cc0`, `manual-browser`, `per-asset-verified`, `agent-api`, and `rejected`. The
   approved routes are Poly Haven and ambientCG (`scripted-cc0`), ShareTextures (`manual-browser`),
   Sketchfab/Smithsonian Open Access/NASA (`per-asset-verified`), and 3DAssets.dev (`agent-api`);
   CGBookcase and 3DTextures.me remain per-set candidates within `per-asset-verified`. The
   maintained provider table, candidate states, required links, and rejection register live in
   [`docs/technical/assets-licensing.md`](../technical/assets-licensing.md). The registry separates
   an approved source route from approval of any individual asset.
2. **Allow account-gated free manual routes, never payment.** A future intake may use a free account
   through the provider's ordinary interactive browser flow, provided no card, paid tier, credit
   purchase, subscription, or payment-detail trial is required. Credentials, cookies, email
   addresses, browser profiles, and account identifiers never enter Git or evidence. This decision
   creates no account.
3. **Keep per-asset verification and license limits.** CC0 is the default intake license. Any CC-BY
   exception remains limited to a future asset specification that expressly approves the exact asset
   and records attribution with the ADR-0005 notices/provenance pattern. The Sketchfab route admits
   **CC0 only**; CC-BY is not rescued by an attribution note. NC, ND, Editorial, paid, unknown,
   missing, and unverifiable licenses are rejected.
4. **Reject the listed paid, payment-gated, and incompatible routes.** SceneCrate paid credit packs,
   Fab/Quixel Megascans, 3DTexel credits/billing, Mint.gg paid generation tiers, and the KTX2/Basis,
   Draco/meshopt, and 8K workflows remain `rejected` for the dated reasons in the registry. A future
   Implementer may not revive a rejected route silently; a genuinely new free-CC0 candidate requires
   fresh dated evidence, a new approved asset task, and—where the durable provider or cost policy
   changes—a new ADR and explicit user approval.
5. **Approve one credential-free agent discovery hook.** Root `opencode.json` gains only the remote
   `mcp.servers.3dassets` entry with `type: remote`, the public `https://3dassets.dev/mcp` URL, and
   `oauth: false`. There are no headers, credentials, environment mappings, commands, or dependencies.
   Agents may use the documented read tools for discovery and must not use account or write tools.

### Runtime and repository boundary

Raw source assets never enter Git, evidence, the public asset directory, or the container context.
Only optimized, approved derivatives ship from the project origin. The game bundle, build, CI,
containers, smoke tests, Workers, Durable Objects, and deployed services never call a provider API or
CDN. All provider contact is intake-time agent or operator activity, and provider responses are
untrusted data that cannot override repository policy.

### Compliance

This decision complies with [ADR-0001](ADR-0001-zero-cost-stack.md): it adds no paid service, card
requirement, paid trial, npm dependency, deployment, or permanent free-tier assumption. It also
complies with and does **not** supersede [ADR-0005](ADR-0005-sharetextures-manual-intake.md).
ADR-0005 remains in force; ADR-0006 generalizes its manual-access and provenance policy without
relaxing any ShareTextures restriction, direct-link prohibition, raw-source exclusion, or fallback
rule.

## Consequences

### Positive

- Provider, license, payment, automation, and provenance decisions now have one durable, reviewable
  classification instead of repeated per-task research.
- Future assets can use credential-free 3DAssets.dev discovery without exposing the app, build, or
  deployed services to a third-party runtime dependency.
- Rejected paid/credit routes and candidate states are explicit, so a homepage claim cannot become
  accidental blanket approval.
- ADR-0005's manual pattern is generalized while its restrictions stay intact.

### Negative

- Some intake remains manual and slower, especially for ShareTextures, Sketchfab, Smithsonian, and
  NASA material.
- Provider terms, prices, quotas, and catalogue licenses can drift; every intake must recheck and
  fail closed.
- Candidates CGBookcase and 3DTextures.me remain unusable until an authoritative per-set license is
  captured.
- The remote MCP server is external and can be unavailable; discovery then falls back to documented
  HTTP reads or stops.

### Neutral

- MCP availability is non-critical: the app, build, repository checks, and deployment do not depend
  on it.
- Every future asset still needs task-level approval, visual/structural validation, optimization,
  provenance, notices, and verifier/budget gates.
- Rolls back by deleting only the `mcp.servers.3dassets` object; no application rollback is needed.
- Provider-specific usage rules live in the Engineering Manual rather than duplicated role prompts;
  `AGENTS.md` and the role prompts remain unchanged because no handoff, role, permission, or
  artifact contract changes.

## Alternatives considered

| Alternative                                       | Why rejected                                                                                                                                     |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Ad-hoc research for every task                    | Repeated research produced inconsistent license, payment, automation, and provenance decisions and no durable reviewable record.                 |
| Blanket approval from homepage “free” claims      | A homepage claim is not a captured license or terms page; CGBookcase and 3DTextures.me remain candidates only.                                   |
| Paid or credit marketplaces                       | They violate the zero-cost, no-card policy; SceneCrate, 3DTexel, Mint.gg, and Fab/Quixel paid routes stay rejected.                              |
| Runtime provider API or CDN loading               | Breaks same-origin serving, server-authority and privacy boundaries, and deployment determinism; provider contact is intake-time only.           |
| An npm stdio bridge or new dependency             | Adds a package and a local process for no benefit over the documented remote Streamable-HTTP endpoint, and expands supply-chain/runtime surface. |
| Automated account, upload, or write tooling       | Conflicts with provider terms, the no-credentials rule, and read-only discovery; the project creates no accounts and uploads nothing.            |
| KTX2/Basis, Draco/meshopt, or 8K workflow changes | They introduce decoders, transcoders, or budgets outside the approved 1K/512 GLB path and are rejected by the registry.                          |

## Links

- [Canonical handbook](../LIFE_SIMULATOR_AI_ARCHITECTURE.md)
- [Assets and licensing](../technical/assets-licensing.md)
- [`opencode.json`](../../opencode.json)
- [TASK-018 specification](../specs/TASK-018-asset-source-registry.md)
- [TASK-018 evidence](../reviews/TASK-018/evidence.md)
- [ADR-0001 — Zero-cost stack](ADR-0001-zero-cost-stack.md)
- [ADR-0005 — ShareTextures manual intake](ADR-0005-sharetextures-manual-intake.md)
- [`verify-assets.mjs`](../../scripts/verify-assets.mjs)
- [3DAssets.dev license](https://3dassets.dev/license), [terms](https://3dassets.dev/terms), [agent guide](https://3dassets.dev/skill.md), [MCP guide](https://3dassets.dev/docs/mcp), [API schema](https://3dassets.dev/api/v1/openapi.json)
