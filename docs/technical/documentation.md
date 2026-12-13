# Documentation Governance

> **Status:** living
> **Owner:** docs
> **Last reviewed:** 2026-12-13
> **Source of truth:** `docs/README.md`, `docs/templates/`, `scripts/check-docs.mjs`
> **Related spec:** `docs/specs/TASK-004-documentation-system.md`
> **Related code:** `scripts/check-docs.mjs`, `package.json`, `.github/workflows/ci.yml`

## Purpose

This document is the detailed rulebook for documentation in The Simsis. It defines the two-track
model, metadata, ownership, change impact, lifecycle, review cadence, ADR process, and validation.
The [documentation portal](../README.md) is the reader's entry point; this document is the
maintainer's reference.

The canonical architecture handbook remains
[`docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md`](../LIFE_SIMULATOR_AI_ARCHITECTURE.md). This document must
not duplicate it, and no docs process may override it without explicit user approval.

## Two-track model

The repository has two maintained documentation tracks plus durable decision records:

| Track                         | Location            | Audience                      | What it answers                                                                                     | Authority                                                                                  |
| ----------------------------- | ------------------- | ----------------------------- | --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Game Codex                    | `docs/game/**`      | Players, game design, product | What the neighborhood is, what is in this build, what is planned, and why it feels the way it does. | Non-runtime explanation. It defers to code/config for exact values and to specs for scope. |
| Engineering Manual            | `docs/technical/**` | Engineers, agents, reviewers  | How the system works, how to develop and verify it, and which limits and failure modes apply.       | Current technical reference. It defers to code, config, CI, and the canonical handbook.    |
| Architecture Decision Records | `docs/adr/**`       | Engineers, product, agents    | Which durable decisions were made, why, and what they rule out.                                     | Accepted ADRs record decisions; they do not override the handbook without approval.        |

The [Game Codex cover](../game/README.md) explains its build labels. The
[Engineering Manual index](../technical/README.md) lists its reading paths. The
[ADR index](../adr/README.md) lists every decision record.

## Source-of-truth precedence

The canonical precedence table lives in the portal at
[Source of truth precedence](../README.md#source-of-truth-precedence). Do not copy it into other
documents. In short: executable code, config, migrations, and tests win; the canonical handbook
governs architecture and policy; approved specs and task records govern in-flight scope; `AGENTS.md`
governs repository behavior; art direction governs visuals; notices and the asset manifest govern
licenses; accepted ADRs record durable decisions; the Game Codex and Engineering Manual explain but
do not override those sources; historical records are evidence, not current truth.

If two current documents conflict and neither is code, use the higher row in the portal table. If
the conflict is between the handbook and an accepted ADR, stop and escalate: changing the handbook
requires explicit user approval.

## Metadata contract

Every portal, track index, game chapter, technical document, and ADR starts with an H1 followed by
the metadata block, with no intervening heading, prose, or list. Prettier may place one blank line
between the H1 and the blockquote; the validator accepts that spacing. Each field is one line:

```markdown
> **Status:** living
> **Owner:** docs
> **Last reviewed:** 2026-12-05
> **Source of truth:** `docs/technical/documentation.md`
> **Related spec:** `docs/specs/TASK-004-documentation-system.md`
> **Related code:** `scripts/check-docs.mjs`
```

Rules:

- Values are not empty.
- `Status` uses `draft`, `living`, `frozen`, or `deprecated`. ADRs use `proposed`, `accepted`,
  `rejected`, `superseded`, or `deprecated`.
- `Owner` uses `product`, `game-design`, `engineering`, `art`, `docs`, `agent-workflow`, or `qa`
  and matches the ownership table below.
- `Last reviewed` is a real `YYYY-MM-DD` date. Update it only after the content was actually
  verified; do not bump it mechanically.
- `Source of truth`, `Related spec`, and `Related code` contain one or more repository-relative paths
  in backticks, separated by commas. The paths must exist. No absolute paths, globs, URLs, or
  placeholders. `Related spec` points to a Markdown file under `docs/specs/`.
- This is a visible, line-oriented Markdown block, not YAML front matter.
- Templates, the `docs/adr/template.md` pointer, and historical task/spec/review records are exempt
  from metadata retrofits. ADRs add `Date`, `Deciders`, `Supersedes`, and `Superseded by`.

The validator enforces the fields, statuses, owners, dates, and path existence. The portal and track
indexes must not hide a metadata example inside a fenced block and call it satisfied.

## Ownership

The owner in a document's metadata is accountable for its accuracy and review cadence. Reviewers
remain independent from implementation; for a docs-only change the same agent may not both implement
and approve.

| Area                                                                                                                                                                                                                                                | Owner                                       | Required reviewer                            |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- | -------------------------------------------- |
| `docs/README.md`, `docs/technical/README.md`, `docs/technical/documentation.md`, `docs/templates/**`, `docs/adr/README.md`, `docs/adr/template.md`                                                                                                  | `docs`                                      | Engineering or product, plus Reviewer        |
| `docs/game/README.md`                                                                                                                                                                                                                               | `game-design`                               | Product or docs, plus Reviewer               |
| `docs/game/vision.md`, `docs/game/roadmap.md`                                                                                                                                                                                                       | `product`                                   | Game design, plus Reviewer                   |
| `docs/game/world.md`, `docs/game/characters.md`, `docs/game/systems.md`, `docs/game/controls.md`, `docs/game/hud.md`, `docs/game/content-voice.md`                                                                                                  | `game-design`                               | Engineering where code-facing, plus Reviewer |
| `docs/game/art-bible.md`                                                                                                                                                                                                                            | `art`                                       | Game design, plus Reviewer                   |
| `docs/technical/architecture.md`, `docs/technical/development.md`, `docs/technical/networking.md`, `docs/technical/persistence.md`, `docs/technical/rendering-performance.md`, `docs/technical/assets-licensing.md`, `docs/technical/deployment.md` | `engineering`                               | Docs or QA, plus Reviewer                    |
| `docs/technical/testing.md`                                                                                                                                                                                                                         | `qa`                                        | Engineering, plus Reviewer                   |
| `docs/technical/agents-workflow.md`                                                                                                                                                                                                                 | `agent-workflow`                            | Docs, plus Reviewer                          |
| `docs/adr/ADR-*.md`                                                                                                                                                                                                                                 | Decision owner (`product` or `engineering`) | Docs, plus Reviewer                          |
| `AGENTS.md`                                                                                                                                                                                                                                         | `agent-workflow`                            | Docs and Orchestrator                        |
| `.opencode/agents/{orchestrator,specifier,implementer,reviewer}.md`                                                                                                                                                                                 | `agent-workflow`                            | Orchestrator                                 |
| `CLAUDE.md`, `.claude/agents/{orchestrator,specifier,implementer,reviewer}.md`, `.claude/settings.json`                                                                                                                                             | `agent-workflow`                            | Docs and Orchestrator                        |
| `README.md`                                                                                                                                                                                                                                         | `product`                                   | Docs, plus Reviewer                          |
| `THIRD_PARTY_NOTICES.md`                                                                                                                                                                                                                            | `art`/`engineering`                         | Reviewer                                     |
| `docs/specs/**`, `docs/tasks/**`, `docs/reviews/**`                                                                                                                                                                                                 | Orchestrator                                | Reviewer                                     |
| `docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md`                                                                                                                                                                                                            | Product/engineering                         | Explicit user approval required              |
| `docs/art-direction.md`, `docs/reference/**`                                                                                                                                                                                                        | `art`                                       | Explicit user approval required              |
| `scripts/check-docs.mjs`, `package.json` docs scripts, CI docs step                                                                                                                                                                                 | `engineering`/`docs`                        | Reviewer                                     |

## Change-impact matrix

Use this matrix when writing a specification's `Documentation impact` section. Name exact paths;
conditional updates become required when the change affects that area.

| Change type                                       | Always update/check                                                                                                                                  | Conditional updates                                                                                                     |
| ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| UI, HUD, panels, or copy                          | `docs/game/hud.md`; `docs/game/content-voice.md` when copy/naming changes; `docs/game/systems.md` when behavior changes; `docs/technical/testing.md` | `docs/game/controls.md` for input/focus changes; `docs/technical/architecture.md` for boundaries; `README.md` for setup |
| Auth email templates or account mail copy         | `docs/technical/development.md`; `docs/game/content-voice.md` when copy changes; `docs/technical/testing.md`                                         | `docs/technical/deployment.md` when hosted templates change; an ADR for a sender or provider change                     |
| Account persistence or profile data               | `docs/technical/persistence.md`; `docs/technical/testing.md`; `docs/game/systems.md` when behavior changes                                           | `docs/technical/architecture.md` for trust boundaries; `docs/game/roadmap.md` for scope; an ADR for a data-model change |
| Networking, protocol, or rooms                    | `docs/technical/networking.md`; `docs/technical/architecture.md`; `docs/game/systems.md`                                                             | `docs/game/world.md` for room/instance behavior; `docs/game/roadmap.md` for scope; an ADR for architecture              |
| Database, RLS, or migrations                      | `docs/technical/persistence.md`; `docs/technical/deployment.md` migration runbook; `docs/technical/testing.md`                                       | `docs/technical/architecture.md` for trust boundaries; an ADR for a durable decision                                    |
| Rendering or performance                          | `docs/technical/rendering-performance.md`; `docs/technical/testing.md` performance checks                                                            | `docs/game/art-bible.md` for visual target; `docs/technical/assets-licensing.md` for assets; an ADR                     |
| Assets or licensing                               | `docs/technical/assets-licensing.md`; `THIRD_PARTY_NOTICES.md`; `docs/game/art-bible.md`                                                             | `docs/technical/rendering-performance.md` for budget; an ADR for a provider/license change                              |
| Agents or workflow                                | `docs/technical/agents-workflow.md`; `AGENTS.md`; affected `.opencode/agents/*.md` and `.claude/agents/*.md`; `docs/templates/*` for artifact shape  | `docs/technical/documentation.md` for docs process; `CLAUDE.md` when the Claude entry changes; task record              |
| Deployment or infrastructure                      | `docs/technical/deployment.md`; `docs/technical/development.md`; `README.md`                                                                         | `docs/technical/networking.md` for origins; `docs/technical/persistence.md` for DB; an ADR                              |
| Local services or Compose topology                | `docs/technical/development.md` Local services table; `compose.yaml`; `AGENTS.md` one-start-path rule                                                | `docs/technical/persistence.md` for auth/DB; `docs/technical/documentation.md`; `scripts/check-docs.mjs` guard          |
| Game content (world, characters, missions, voice) | Relevant `docs/game/*`; `docs/game/content-voice.md` for copy; `docs/technical/testing.md` for tests                                                 | `docs/technical/architecture.md` for contracts; an ADR for a new system                                                 |
| Documentation system                              | `docs/README.md`; `docs/technical/documentation.md`; `docs/templates/*`; `scripts/check-docs.mjs`; `AGENTS.md`; affected agent prompts               | `package.json` and CI when the gate changes                                                                             |
| Dependency or provider                            | `docs/technical/architecture.md`; `docs/technical/deployment.md`; `THIRD_PARTY_NOTICES.md`; an ADR                                                   | `docs/technical/assets-licensing.md` for assets; `docs/game/roadmap.md` for product                                     |

## Lifecycle and status

| Status       | Meaning                                                               | Review behavior                                                                 |
| ------------ | --------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `draft`      | Incomplete or unapproved. Not authoritative.                          | Resolve to `living`, `frozen`, or `deprecated` within 14 days.                  |
| `living`     | Maintained, reviewed, and current.                                    | Owner review at least every 90 days and before a roadmap phase gate or release. |
| `frozen`     | Historical snapshot. No content updates except corrections and links. | No calendar review; links are still validated.                                  |
| `deprecated` | Superseded. Keep the file and link to the replacement.                | No calendar review; links are still validated.                                  |

Accepted ADRs use `accepted`; they are reviewed when the decision is revisited or superseded, not on a
calendar. The validator prints a non-blocking warning for `living` docs older than 90 days and
`draft` docs older than 14 days. Warnings are triaged in the quarterly audit; they do not fail CI.

## Documentation workflow

### Creating a document

1. Choose the track: Game Codex, Engineering Manual, ADR, template, or historical record.
2. For behavior or scope work, write or approve the spec first, including section 14.
3. Copy the matching template from [`docs/templates/`](../templates/).
4. Fill the metadata block with a real owner, date, source-of-truth paths, related spec, and related
   code.
5. Write the content; link to the source of truth instead of copying it.
6. Add the document to its track index or ADR index, and to the portal if it is a new entry point.
7. Run `npx pnpm docs:check` and `npx pnpm format:check`.
8. Include the document in the same change as the code or behavior change.

### Updating an existing document

Read the current source of truth first. Update the prose, the `Last reviewed` date, and any indexes or
links that changed. If a value is volatile, link to the provider or config instead of freezing it.
If the update changes ownership or status, update the metadata and the ownership table in the same
change.

### Editorial-only changes

Typo fixes, broken-link repairs, formatting, and other meaning-preserving editorial changes may skip
the Specifier. They still require a task record or an entry in the relevant task record,
`npx pnpm docs:check`, `npx pnpm format:check`, and Reviewer verification. They must not change
documented behavior, ownership, security, cost, or player-facing content.

### Retiring or deprecating

Do not silently delete a page. Mark it `deprecated`, link the replacement, and update the track index.
A `frozen` page is a historical snapshot; keep it in place. Historical specs, tasks, and reviews are
never renamed or rewritten.

### Roles in the workflow

1. **Specifier** reads [`docs/README.md`](../README.md) and this document, then writes section 14 with
   exact repository paths. A spec without a complete section 14 is `BLOCKED`, not `READY`.
2. **Orchestrator** copies the documentation impact into
   `docs/tasks/TASK-<id>.md`, includes the exact docs paths and `npx pnpm docs:check` in the
   Implementer brief, and does not mark the task complete until the docs are updated or verified and
   the Reviewer confirms accuracy.
3. **Implementer** reads section 14, updates every listed document in the same change, runs
   `npx pnpm docs:check`, and reports the exact result. Docs are not deferred to a follow-up task.
4. **Reviewer** independently checks section 14 completeness, every listed doc, metadata, ownership,
   links, indexes, current/prototype/future distinctions, contract accuracy, historical preservation,
   and the docs-check result. The Reviewer does not edit docs to fix findings.

## Documentation impact contract

Every future feature specification ends with `## 14. Documentation impact` using
[`docs/templates/spec.md`](../templates/spec.md). It states whether documentation is required and
names exact paths for the Game Codex, Engineering Manual, ADRs, templates/governance, root/project
docs, and historical records, plus validation. `yes` requires at least one exact path in each
applicable track or a justified `none`; `no` requires a concrete reason and docs-check evidence.
"Update docs as needed," "TBD," or a missing section is not acceptable.

The Orchestrator copies the result into the task record using
[`docs/templates/task.md`](../templates/task.md): required, spec section, docs updated/verified,
evidence, and reviewer result. The Implementer supplies the docs evidence; the Orchestrator records
status; the Reviewer verifies.

## ADR process

Write an ADR when a change affects:

- the approved stack or a provider;
- cost, payment-card, or free-tier assumptions;
- server authority, authentication, authorization, or RLS ownership;
- persistence, data ownership, or migration strategy;
- deployment topology or runtime platform;
- the multiplayer/room model;
- the documentation system itself when it changes tooling or source-of-truth rules;
- any durable decision a future agent could otherwise reverse.

Do not write an ADR for routine bug fixes, copy tweaks, local refactors, or reversible implementation
details.

1. Copy [`docs/templates/adr.md`](../templates/adr.md) and set the status to `proposed`.
2. Record context, decision, consequences, alternatives, and links.
3. On acceptance, set `accepted`, add the record to [`docs/adr/README.md`](../adr/README.md), and link
   it from the affected docs in the same change.
4. Accepted ADRs are immutable except for status, typo fixes, and cross-links. A new decision gets a
   new ADR and supersedes the old one.
5. When superseding, update both records and the index: the old record becomes `superseded`, its
   `Superseded by` points to the new ADR, and the new ADR's `Supersedes` points back.
6. Keep rejected, superseded, and deprecated records; explain the outcome and link the replacement.

## Review cadence

- `living` documents are reviewed by their owner at least every 90 days and before each roadmap phase
  gate or release.
- `draft` documents must become `living`, `frozen`, or `deprecated` within 14 days of creation.
- `frozen` and `deprecated` documents have no periodic content review; `docs:check` still validates
  their links.
- ADRs are reviewed when the decision is revisited or superseded, not on a calendar.
- The docs owner runs a quarterly audit in the first working week of January, April, July, and
  October for `docs:check` warnings, stale `Last reviewed` dates, external links, deprecated docs,
  orphaned pages, ADR supersession, and ownership changes.
- Update `Last reviewed` only after the content is actually verified. Do not bump the date
  mechanically.
- The validator prints a non-blocking warning for `living` docs older than 90 days. Warnings must be
  triaged in the quarterly audit; they do not fail CI.

## Link, don't copy

The repository prefers links over duplicated contracts. Link to exact files, exported functions,
message types, schema objects, commands, and the canonical handbook instead of pasting them.

Do not duplicate:

- the canonical handbook or art direction;
- the i18n dictionary in `packages/game-config/src/i18n.ts`;
- network message shapes from `packages/game-types`;
- validation schemas from `packages/validation`;
- full migration SQL or type definitions.

A summary table may quote a value for readability only if it states that code wins and links the
source. A second copy that can drift is a finding.

## External links

CI never checks external links; no network dependency is allowed. New docs use `https` for external
sources where available; local examples may use `http://localhost`.

External links are manually audited during the quarterly docs review or when a document is updated.
Record the date and result in the review or task notes. Replace a dead external link with the current
official URL or remove it. Do not add external images, badges, or fonts that require network access
for the docs to be readable. Do not state volatile free-tier quotas, prices, or capacities as
permanent facts; link the provider and say "verify before deployment."

## Validation and CI

The zero-dependency validator is [`scripts/check-docs.mjs`](../../scripts/check-docs.mjs). Run it with:

```sh
npx pnpm docs:check
```

It reads the repository relative to the script location, uses only Node built-ins, makes no network
calls, and writes no files. It checks:

1. Required files: portal, both track indexes, every required game/technical/ADR file, all five
   templates, the canonical handbook, the art direction, the reference image, and the preserved
   task/spec/review files.
2. Portal links to both track indexes, the handbook, art direction, ADR index, templates, and the
   historical directories.
3. Track indexes cover every game/technical document and the ADR index covers every ADR.
4. Metadata exists and is valid for maintained docs; paths resolve; statuses and owners are in the
   controlled vocabularies and match the ownership table; `Related spec` points under
   `docs/specs/`.
5. Game docs have numbered H1s, player questions, status callouts, and related sources; the cover
   has its required sections and glossary.
6. Technical docs have `## Purpose`, `## Verification`, and `## Related sources`; the architecture
   doc links the handbook.
7. Templates contain their required sections, and `docs/templates/spec.md` contains section 14.
8. Every future spec (`TASK-004` and later) includes section 14 and the `Documentation required`
   field, ignoring fenced examples.
9. Internal Markdown links and heading fragments resolve, ignoring fenced and inline code. Heading
   fragments use a documented GitHub-style slug approximation; reference-style links are checked
   manually by the Reviewer.
10. Forbidden secret patterns are absent.
11. Staleness produces warnings, not failures.
12. External links are skipped and counted; the validator never fetches them.

`npx pnpm check` runs the documentation check after `format:check` and before lint, typecheck, tests,
and build. CI runs the same command in the existing quality job, with `permissions: contents: read`
and no `continue-on-error`. The Compose `check` service runs the same command and inherits the docs
gate without a new service or dependency. Because the runtime image intentionally excludes docs and
repository metadata, the test-only `check` service read-only mounts them; runtime services remain
source-baked and docs-free, and this is not a hot-reload mechanism.

The validator must not be weakened to make a docs change pass. Fix the document, metadata, or link.

## What not to document

Do not put the following in repository docs:

- Secrets, tokens, passwords, private keys, JWTs, service-role keys, production database URLs, or
  real environment values. Local-only development credentials may be named as local-only, but never
  as reusable production values.
- Volatile free-tier quotas, prices, or capacities as permanent facts. Link the provider's current
  documentation and say "verify before deployment."
- Duplicate API or type definitions. Link to `packages/game-types`, `packages/validation`, and the
  OpenAPI or Worker code.
- A second copy of the canonical handbook, art direction, or i18n dictionary.
- Unapproved architecture decisions presented as settled. Use an ADR or a proposal.
- User data, personal information, browser profiles, machine-specific absolute paths, or test
  credentials.
- Unlicensed assets, copied game content, or links to asset rips.
- Generated build output, `dist`, `node_modules`, or screenshots as documentation pages. Evidence
  belongs in `docs/reviews`.
- Rewritten historical specs, tasks, or reviews. Mark a doc deprecated and link the replacement.

## Historical preservation

`docs/tasks/**`, `docs/specs/**`, and `docs/reviews/**` are evidence of what was decided or verified at
a point in time. They are not current truth and they are not retrofitted with metadata or section 14.
Existing files and paths stay in place. Formatting-only normalization is allowed only when a spec
explicitly authorizes it and must not change wording, status, or technical claims. Review evidence
belongs in `docs/reviews`; do not replace it with a summary that loses the original result.

`docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md`, `docs/art-direction.md`, and `docs/reference/**` are
canonical or reference sources. They are not rewritten as part of routine documentation work.

## Verification

Run:

```sh
npx pnpm docs:check
npx pnpm format:check
```

Manual checks:

- Open the portal and confirm both track indexes and the ADR index are reachable.
- Confirm a newly added document is linked from its track index.
- Confirm metadata paths point to real files and the owner matches the table above.
- Confirm changed behavior is reflected in the relevant game and technical docs.
- Confirm historical files were not rewritten beyond an allowed formatting-only change.

## Related sources

- [Documentation portal](../README.md)
- [Game Codex cover](../game/README.md)
- [Engineering Manual index](../technical/README.md)
- [ADR index](../adr/README.md)
- [Document templates](../templates/)
- [Documentation validator](../../scripts/check-docs.mjs)
- [Repository instructions](../../AGENTS.md)
- [TASK-004 documentation-system specification](../specs/TASK-004-documentation-system.md)
