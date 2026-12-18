# 01 — Vision and Pillars

> **Status:** living
> **Owner:** product
> **Last reviewed:** 2026-12-14
> **Source of truth:** `docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md`
> **Related spec:** `docs/specs/TASK-001-completion.md`, `docs/specs/TASK-004-documentation-system.md`, `docs/specs/TASK-041-life-sim-realism.md`
> **Related code:** `packages/game-config/src/gameplay.ts`, `packages/game-config/src/world.ts`

> **Player question:** Why does this neighborhood exist, and what will it never become?

> **Player promise:** A browser-first social sandbox where the first minute is walking into a warm,
> readable plaza and the hundredth minute is still about the people you meet there — not about
> grinding, paying, or learning a second job.

## Why this neighborhood exists

The Simsis exists to test a simple idea: a life-simulator neighborhood can feel social and personal
in a browser tab, without a download, an account wall, or a store. The prototype starts with the
smallest version of that idea — one avatar, one plaza, five neighbors, and a room where guests can
see each other and talk. Everything else in the handbook is a direction for later seasons, not a
claim about today.

The long-term reference is the freedom, customization, home-building, and social activities of
The Sims. The project is independent and is not affiliated with Electronic Arts or The Sims. The art
reference is a target for mood and composition, not a source of protected characters, buildings, or
interface.

## A real-life simulator

From TASK-041 the product direction is stated plainly: The Simsis is a **real-life simulator**.
Places, things and routines should feel like the real ones: a shopping centre with several floors,
soft benches and gardens to rest in, a café where you buy a coffee and sit down to drink it, clothes
and bags with believable cloth, leather, stitching and hardware. The rule that keeps this honest and
playable on any laptop is **realism by tier**:

| Tier        | Look                                                                                       |
| ----------- | ------------------------------------------------------------------------------------------ |
| Low         | Stylized, flat-lit, cheap. Readable first.                                                 |
| Medium      | Physically based materials with weave and grain detail.                                    |
| High, Ultra | Believable surfaces: clearcoat floors, glass, fabric sheen, more props and finer geometry. |

Realism never changes the rules of play or the economy, and a scene must always have a Low version.
It also does not mean photographic people: characters stay stylized rigged models, MakeHuman bodies since TASK-062.

## The four pillars

| Pillar                       | What it means                                                                                                                                     | Where it shows up today                                                  |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| Walk in and belong           | The first screen is the world behind a light account gate; one short sign-in keeps the character and lets the player move, look around, and chat. | The session gate, live plaza backdrop, shared room, and saved character. |
| A readable, believable world | The neighborhood should look warm, specific and lived-in at a glance, and more realistic the better your hardware: plaza, shopping centre, cafés. | The procedural scenes, tiered materials and the approved art direction.  |
| A character that is yours    | A man or woman body plus eight appearance indexes and a display name are enough to make the avatar feel chosen rather than assigned.              | The avatar panel, the 3D avatar, name tags, and room profile broadcasts. |
| Social play without pressure | Seeing other people and chatting is the core loop. There is no score, timer, purchase, or failure state.                                          | The room roster, chat, presence messages, and friendly fixture panels.   |

These pillars summarize the approved vision in the handbook. They are not a new product decision,
and they do not add features beyond the current build or the approved specs.

## Who this is for

- **A curious visitor** who wants to see a browser-native life-sim prototype in under a minute.
- **A social player** who enjoys walking around, changing a look, and talking to neighbors more than
  completing objectives.
- **A builder or reviewer** who needs a clear, honest map of what the prototype actually does before
  extending it.

The prototype is not designed for competitive play, moderation-heavy communities, or production
traffic yet. It is a foundation for learning what the neighborhood should become.

## Anti-pillars: what it will never become

| Anti-pillar                               | Why it is excluded                                                                                                                                                 |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| A photoreal or horror-adjacent Sims clone | Environments and items scale up to physically based realism on High and Ultra; characters stay readable and expressive, in a warm mood, never uncanny.             |
| A paid or card-required service           | The project must stay at zero cost with no payment card. Free tiers are quotas, not guarantees.                                                                    |
| A copy of another game's identity         | No protected characters, logos, buildings, UI, models, fonts, or assets may be copied or traced.                                                                   |
| One enormous shared world                 | The design uses independent instances with logical room IDs, not one global map.                                                                                   |
| A competitive or pay-to-win loop          | Progression and economy are future, server-validated ideas. The current build has no scoring, purchasing, or reward economy; mission rewards are display fixtures. |
| A finished live service                   | This is a local prototype. There is no deployment, uptime promise, account system, or production security.                                                         |

> **DECISION:** The zero-cost, no-card boundary and the stylized visual direction are approved
> constraints. They are recorded in the [handbook](../LIFE_SIMULATOR_AI_ARCHITECTURE.md) and the
> [zero-cost ADR](../adr/ADR-0001-zero-cost-stack.md); changing either requires explicit user approval.

## The current prototype boundary

| In this build                                                                                                                            | Not in this build                                                                           |
| ---------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| A stylized isometric plaza with PBR materials, HDRI lighting, five NPCs, and rigged man/woman player avatars.                            | Home instances, instance travel, and persisted room positions.                              |
| Account-authenticated WebSocket movement, chat, presence, and reconnection in `plaza:001`, plus Low/Medium/High/Ultra graphics settings. | Additional animations (sit/wave), more presets, outfits, faces, and accessories.            |
| A Spanish-first HUD with eight panels, most of them labeled fixtures, plus post-processing on the higher tiers.                          | A real shop, inventory, currency ledger, mission rewards, furniture placement, or travel.   |
| Eight optimized character/animation GLBs with attribution and verification.                                                              | A deployment, production URLs, load-tested capacity, or a public beta.                      |
| Local containers, host commands, tests, CI quality gates, and docs.                                                                      | A finished live-service product with guaranteed uptime or performance on specific hardware. |

> **In this build:** The prototype is deliberately small. Its most important property is that the
> local loop is real: you can move, see other players, and chat through the Durable Object.

> **Future season:** TASK-003 Phases 3.1–3.5 and the Remy/Kate character-selection extension are
> implemented and approved by independent review (2026-12-05). The approved long-term direction also includes avatar
> creation, additional animations, public neighborhoods, private homes, decoration, clothing,
> collectibles, currency, shops, missions, jobs, activities, progression, and deployment. Those are
> goals, not current features.

## Long-term goals, without dates

- **Accounts and persistence:** a Supabase-backed profile and character that survive a reload and a
  different device.
- **More places:** enterable café and home interiors plus a park scene, with travel between them.
  Today only the plaza is playable: the café, residence, house, and playground are visual landmarks,
  and the park is only a routable room ID and map fixture, not a scene.
- **A social home:** placeable furniture, visits, and permissions that the server enforces.
- **A fair progression loop:** missions, jobs, activities, and a currency ledger validated on the
  server, with no purchase path that bypasses it.
- **A deployed prototype:** a free-tier-hosted build that can be opened by someone who has not
  installed anything.

The handbook's roadmap describes these as implementation phases, not calendar commitments. See
[09 — Roadmap](roadmap.md) for the current mapping.

## Related sources

- [Architecture handbook](../LIFE_SIMULATOR_AI_ARCHITECTURE.md) — canonical vision, product decisions,
  stack, and roadmap phases.
- [TASK-001 completion spec](../specs/TASK-001-completion.md) — the approved scope of the playable
  foundation.
- [TASK-003 visual upgrade spec](../specs/TASK-003-visual-upgrade.md) and
  [character-selection spec](../specs/TASK-003-character-selection.md) — the implemented visual
  upgrade and its phase boundaries.
- [TASK-001 task record](../tasks/TASK-001.md) and
  [round-2 approval](../reviews/TASK-001-review-round-2.md).
- [Art direction](../art-direction.md) — the canonical visual mood and interface tone.
- [Zero-cost ADR](../adr/ADR-0001-zero-cost-stack.md) — the durable cost boundary.
- [Player copy dictionary](../../packages/game-config/src/i18n.ts) — the only source of player-facing
  strings.
