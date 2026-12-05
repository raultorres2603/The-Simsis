# Testing

> **Status:** living
> **Owner:** qa
> **Last reviewed:** 2026-12-05
> **Source of truth:** `package.json`, `turbo.json`
> **Related spec:** `docs/specs/TASK-001-completion.md`, `docs/specs/TASK-004-documentation-system.md`
> **Related code:** `packages/game-config/src/world.test.ts`, `apps/web/src/ui/data.test.ts`

## Purpose

Describe the test layers that exist, the commands that run them, the checks that are still manual,
and what to add when a change touches UI, networking, persistence, rendering, or documentation. A
passing command is evidence; a claim without a command is not.

## Test layers

| Layer                  | What it covers                                                                         | Where it runs                         |
| ---------------------- | -------------------------------------------------------------------------------------- | ------------------------------------- |
| Shared unit tests      | World bounds, collision/slide behavior, move budget, step clamp.                       | Vitest in `packages/game-config`      |
| Validation tests       | Join/move/profile/chat schemas, invalid appearance indexes, malformed server payloads. | Vitest in `packages/validation`       |
| Web data tests         | HUD fixtures, locale parity for mission/shop/friend keys, category coverage, counts.   | Vitest in `apps/web`                  |
| Asset manifest tests   | Path uniqueness, attribution, required clips, texture variant fallback.                | Vitest in `apps/web`                  |
| Type checks            | Strict TypeScript across six workspace packages.                                       | `tsc --noEmit` per package            |
| Production build       | Vite bundle plus `wrangler deploy --dry-run` for both Workers.                         | Turborepo                             |
| Formatting and lint    | Prettier and ESLint across project-owned files.                                        | Root scripts                          |
| Container smoke        | Web root, API health, game-server health, room join over the Compose network.          | `scripts/container-smoke.mjs`         |
| Container gate         | The full `pnpm check` inside the application image.                                    | Compose `check` profile               |
| Documentation check    | Required files, metadata, links, indexes, templates, spec section 14, secrets.         | `scripts/check-docs.mjs` (TASK-004)   |
| Manual visual and a11y | Responsive layout, panels, focus, contrast, reduced motion, locale switching.          | Browser evidence under `docs/reviews` |

## Current suites

| File                                                                             | Focus                                                                 |
| -------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| [`world.test.ts`](../../packages/game-config/src/world.test.ts)                  | Bounds, fountain/building blockers, café wall slide.                  |
| [`gameplay.test.ts`](../../packages/game-config/src/gameplay.test.ts)            | Time-authoritative movement, 10 Hz snapshots, catch-up cap, budget.   |
| [`index.test.ts`](../../packages/validation/src/index.test.ts)                   | Valid join, invalid indexes/blank chat, server message validation.    |
| [`data.test.ts`](../../apps/web/src/ui/data.test.ts)                             | Locale parity, six shop items/three categories, five friends, counts. |
| [`assetManifest.test.ts`](../../apps/web/src/game/loaders/assetManifest.test.ts) | File list, attribution, clips, grass maps, resolution fallback.       |

The number of tests changes as the project grows. Use the command output as the source of truth; do
not treat a count in a document or task record as a permanent contract.

## Commands

### Full host gate

```sh
npx pnpm check
```

The current `check` script runs `format:check`, `docs:check`, `lint`, `typecheck`, `test`, and `build`. Run
the individual commands while iterating:

```sh
npx pnpm format:check
npx pnpm lint
npx pnpm typecheck
npx pnpm test
npx pnpm build
npx pnpm docs:check
```

### Narrow tests

```sh
npx pnpm --filter @the-simsis/game-config exec vitest run src/world.test.ts
npx pnpm --filter @the-simsis/game-config exec vitest run src/gameplay.test.ts
npx pnpm --filter @the-simsis/validation exec vitest run src/index.test.ts
npx pnpm --filter @the-simsis/web exec vitest run src/ui/data.test.ts
npx pnpm --filter @the-simsis/web exec vitest run src/game/loaders/assetManifest.test.ts
```

### Assets and containers

```sh
node scripts/verify-assets.mjs
podman compose --profile test run --rm check
podman compose --profile test run --rm smoke
```

`smoke` expects a running stack with healthy web/API/game-server services and a completed migration.
It is a network smoke test, not a unit test.

### Manual visual and accessibility pass

Use a browser at these viewports and record screenshots or notes under `docs/reviews/`:

| Viewport   | What to check                                                                       |
| ---------- | ----------------------------------------------------------------------------------- |
| 1440 × 900 | Full HUD, all eight panels, chat, dock, zoom, focus-visible, no console errors.     |
| 1280 px    | Visible HUD text is at least 12 px; labels do not clip.                             |
| 820 px     | Navigation rail, bottom-sheet panels, chat strip, no overflow.                      |
| 600 px     | Compact profile/currencies/utilities, dock meta hidden, hint hidden, 44 px targets. |
| 390 × 844  | No horizontal scroll, safe areas, readable chat, usable zoom and panels.            |

Also check:

- both `ES` and `EN` locales, including long Spanish labels;
- opening and closing every panel with the close button, `Escape`, and a backdrop click;
- focus restoration to the opener;
- movement disabled while a panel is open and while typing in a field;
- the local/demo transcript when the room server is stopped;
- online join and chat with two browser tabs when the stack is running;
- `prefers-reduced-motion` removes HUD motion and mobile backdrop blur;
- online/away status is textual, not color-only;
- contrast and focus rings at the target sizes.

## What is not automated

- No React component tests and no browser E2E suite. HUD behavior is verified manually and through
  data-level tests.
- No Durable Object unit harness. Room admission, movement, chat, and close behavior are verified by
  the container smoke and by focused protocol probes recorded in review evidence.
- No automated database/RLS test in `pnpm test`. The local migration container runs `verify.sql`;
  hosted Supabase verification is a future deployment step.
- No automated performance benchmark or frame-rate assertion. Headless screenshots prove layout and
  composition, not GPU performance.
- No automated accessibility audit. Contrast, focus, live regions, and reduced motion are manual.
- No external-link check in CI. The docs validator never uses the network; external links are audited
  manually.
- No deployment smoke test. There is no deployment pipeline.

## What to add for a change

| Change                       | Minimum evidence                                                                                             |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------ |
| World rules or movement      | Update `world.test.ts` or `gameplay.test.ts`; run the shared suite.                                          |
| Protocol or validation       | Update `validation` tests and the message schemas; run the game-server typecheck/build and smoke.            |
| Room admission, chat, limits | Add or update the relevant server tests if a harness exists; otherwise run the protocol probe and record it. |
| HUD data, fixtures, or copy  | Update `data.test.ts`; check both locales manually; run the web test and build.                              |
| Assets or loaders            | Update `assetManifest.test.ts`; run `node scripts/verify-assets.mjs` and the web build.                      |
| Database or RLS              | Update `verify.sql` / migration tests; reset the volume and run the migration container.                     |
| Rendering or performance     | Record a browser profile at the target viewports; run the web typecheck/build and asset verifier.            |
| Documentation                | Run `npx pnpm docs:check` and `npx pnpm format:check`; verify every changed link.                            |

Do not weaken a test, remove a test, or add `--passWithNoTests` to make a gate pass. If a test is
genuinely obsolete, explain why in the task record and replace its coverage.

## Evidence rules

- Report the exact command and the observed result, not a paraphrase.
- Date-stamp any count or performance number and state that the command is the source of truth.
- Put screenshots and machine-readable evidence under `docs/reviews/TASK-<id>/`; do not use generated
  build output as a documentation page.
- Do not claim a deployment, capacity, or GPU result that was not measured.
- The Reviewer must be able to reproduce the claim from the linked file or command.

## Verification

This document is verified by running the commands it lists:

```sh
npx pnpm test
npx pnpm docs:check
npx pnpm check
```

If a suite or script is unavailable, record the exact blocker instead of claiming it passed.

## Related sources

- [`package.json`](../../package.json) — scripts, engines, and workspace tooling.
- [`turbo.json`](../../turbo.json) — task graph and caching.
- [`world.test.ts`](../../packages/game-config/src/world.test.ts),
  [`gameplay.test.ts`](../../packages/game-config/src/gameplay.test.ts),
  [`index.test.ts`](../../packages/validation/src/index.test.ts),
  [`data.test.ts`](../../apps/web/src/ui/data.test.ts), and
  [`assetManifest.test.ts`](../../apps/web/src/game/loaders/assetManifest.test.ts) — current suites.
- [`container-smoke.mjs`](../../scripts/container-smoke.mjs) and
  [`verify-assets.mjs`](../../scripts/verify-assets.mjs) — container and asset checks.
- [TASK-001 final verification](../reviews/TASK-001/final-verification.md) — host, container, smoke,
  protocol, migration, and visual evidence.
- [TASK-003 Phase 3.1 evidence](../reviews/TASK-003/phase-3.1-evidence.md) — asset and build evidence.
- [Development](development.md) — prerequisites and container commands.
