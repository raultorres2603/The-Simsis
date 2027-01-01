# The Simsis — Neighborhood Codex

> **Status:** living
> **Owner:** game-design
> **Last reviewed:** 2026-12-13
> **Source of truth:** `packages/game-config/src/i18n.ts`, `apps/web/src/ui/Hud.tsx`
> **Related spec:** `docs/specs/TASK-001-completion.md`, `docs/specs/TASK-003-character-selection.md`, `docs/specs/TASK-003-visual-upgrade.md`, `docs/specs/TASK-004-documentation-system.md`, `docs/specs/TASK-009-interaction-system.md`
> **Related code:** `apps/web/src/game/scene/PlazaScene.tsx`, `apps/web/src/game/scene/Characters.tsx`, `apps/web/src/game/interactions/actionExecutor.ts`, `apps/web/src/ui/data.ts`

> **THE SIMSIS · NEIGHBORHOOD CODEX · BUILD 0.1 · PROTOTYPE**

The Neighborhood Codex is the player-facing field guide to the local prototype. It explains the
plaza you can walk through today, the neighbors you meet there, the systems that actually work, and
the parts that are still sketches. It is written like a game manual because that is the easiest way
to explain a game, but it is explanatory documentation: it is not a runtime contract, a roadmap
commitment, or a second translation source.

> **Player promise:** A small, sunlit neighborhood you can enter from a browser tab with a short
> account sign-in, shape one avatar to your taste, walk around without a tutorial, meet neighbors and
> other players, and chat in Spanish or English — with no purchase and no pressure to optimize
> anything. This is the experience the prototype is trying to deliver, not a contractual guarantee.

## How to read this codex

Each chapter answers one player question in plain language. The in-world details are separated from
the plans:

- **In this build** means you can observe it in the current local prototype.
- **Prototype only** means the screen is a fixture. It does not save, spend, unlock, or travel.
- **Next season** is the next planned phase. It is not in the current build.
- **Future season** is later or unscheduled work. There is no date promise.

Exact values live in code and shared configuration. When a chapter shows a compact table of bounds,
limits, or option counts, the linked source wins if the two ever disagree. The interfaces quote
player-facing copy only to explain it; the translation dictionary in
[`i18n.ts`](../../packages/game-config/src/i18n.ts) remains the only copy source.

## Chapters

| Chapter                                    | Player question                                                     | Status        |
| ------------------------------------------ | ------------------------------------------------------------------- | ------------- |
| [01 — Vision and Pillars](vision.md)       | Why does this neighborhood exist, and what will it never become?    | In this build |
| [02 — World and Neighborhood](world.md)    | Where can I go, what is around me, and what is walkable?            | In this build |
| [03 — Characters](characters.md)           | Who lives here, what can I customize, and what do the neighbors do? | In this build |
| [04 — Systems](systems.md)                 | What can I actually do today, and what is only a mock?              | In this build |
| [05 — Controls](controls.md)               | How do I move, zoom, chat, and close panels?                        | In this build |
| [06 — HUD](hud.md)                         | What does every screen element mean, and when is it live?           | In this build |
| [07 — Art Bible](art-bible.md)             | What does the game look and feel like, and what must not be copied? | In this build |
| [08 — Content and Voice](content-voice.md) | How do we write player-facing copy in Spanish and English?          | In this build |
| [09 — Roadmap](roadmap.md)                 | What is shipped, what is next, and what is not promised?            | In this build |

## Status labels

| Label            | Meaning                                                                 |
| ---------------- | ----------------------------------------------------------------------- |
| `IN THIS BUILD`  | Implemented and observable in the current local prototype.              |
| `PROTOTYPE ONLY` | A UI or data fixture; not a real backend, economy, or persistence path. |
| `NEXT SEASON`    | The next planned phase. Not implemented yet.                            |
| `FUTURE SEASON`  | Later or unscheduled work. No date promise.                             |
| `DECISION`       | An approved constraint or decision. Link to the ADR or handbook.        |

`DECISION` items are explained by the [architecture handbook](../LIFE_SIMULATOR_AI_ARCHITECTURE.md)
and the [zero-cost ADR](../adr/ADR-0001-zero-cost-stack.md).

## In this build

| Area         | What you can actually do                                                                                                                                                                                                                                                     |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Neighborhood | Walk a bounded plaza with a PBR-dressed fountain, café, residence, house, playground, vegetation, paths, benches, and a distant skyline.                                                                                                                                     |
| Avatar       | Choose a man or a woman, a hairstyle, facial hair, eye color, and five color groups (63 selectable options), change your display name, and see the rigged 3D character dressed in MakeHuman clothes.                                                                         |
| Neighbors    | Meet five standing NPCs; three have emoji bubbles. Laura, Marta, and Sofía are women; Carlos and Diego are men. See other players in the same room.                                                                                                                          |
| Movement     | Click to walk (double-click to run), or switch to WASD/arrows in Settings; the camera follows and zooms with the wheel, two fingers, `+` and `-`, or the menu.                                                                                                               |
| Rooms        | Join the shared WebSocket room `plaza:001` after sign-in; up to ten players can share it; chat broadcasts to the room.                                                                                                                                                       |
| Chat         | Send up to 200 characters with a 750 ms cooldown; offline, a notice says so and nothing can be sent.                                                                                                                                                                         |
| Interactions | Right-click a bench, or hold a finger on it, to open the radial action menu; hover or focus for tooltips, choose Sit, and walk to the seat approach. Stand with any click or movement key. Up to three players can share one bench on different seats.                       |
| Sit and talk | SitDown, Sitting, StandUp, Talking, and SittingTalking are live; a chat message plays a three-second talk overlay and a seated author uses the seated talk clip.                                                                                                             |
| Collision    | Benches, lamps, flower beds, café tables and chairs, the menu board, and bushes block movement; seated players block other walkers server-authoritatively.                                                                                                                   |
| Speech       | Chat messages appear as glass speech bubbles above the author for five seconds, up to two per player, with a 200 ms fade. The chat log remains the accessible transcript.                                                                                                    |
| HUD          | Five things at rest: needs, money, chat, gesture and menu. The rest shows up when it matters or is in the menu.                                                                                                                                                              |
| Graphics     | Choose Low, Medium, High, or Ultra in Settings; the tier changes DPR, shadows, fog, effects, and character detail, and persists on the device. Choose an adapter preference (Auto, Dedicated GPU, Integrated GPU); the 3D view restarts with the new `powerPreference` hint. |
| Visuals      | The plaza is a hybrid of PBR materials, a 1K HDRI, procedural geometry, and authored GLB characters and benches. TASK-003 Phases 3.2–3.5 and TASK-005 performance optimization are approved by independent review.                                                           |

> **In this build:** An account is required. The login gate sits over the live plaza, and a valid
> session enters the shared room; a signed-in account persists its character, while the room's
> positions and chat stay transient. The build is online since version `v0.1.0`.

## Future season

TASK-003 Phase 3.1 is approved; Phases 3.2–3.5 and the character-selection extension are implemented
on branch `animations-characters` and are approved by independent review. TASK-005 performance
optimization is implemented: the tier table is retuned for real hardware, a graphics-adapter
preference and renderer-detection probe are added, and a zero-dependency benchmark harness records
measured results. The remaining work is optional follow-up, not a new feature phase. Later seasons
cover accounts, persistence, homes, economy, more public spaces, extra character customization,
more emotes, and deployment. None of it is promised on a date. See [09 — Roadmap](roadmap.md).

> **Future season:** The café, residence, house, and playground are visual landmarks today. Playable
> interiors, instance travel, furniture, missions with rewards, a real economy, additional
> hairstyles/outfits, and NPC schedules are not implemented.

## Glossary

| Term              | Meaning in this codex                                                                                                         |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Avatar            | The player-controlled character: a man or woman body, eight appearance indexes, and a display name.                           |
| Character preset  | The closed `remy` (man) / `kate` (woman) appearance choice that selects a fixed body.                                         |
| Codex             | This game-facing explanation. It defers to code for exact values and to specs for scope.                                      |
| Fixture           | Static demo data in the HUD. It looks like a real feature but does not mutate state or call the backend.                      |
| Graphics tier     | The Low/Medium/High/Ultra local quality setting that drives DPR, shadows, fog, effects, and character detail.                 |
| HUD               | The 2D interface layer over the 3D scene: five icons at rest, the menu, one capsule for what is going on, notices and panels. |
| Instance / room   | One Durable Object room with a logical ID such as `plaza:001`. Each room has its own player roster and chat.                  |
| Local / demo mode | The client state when the room is offline, connecting, or reconnecting. A notice says so.                                     |
| Neighborhood      | The social setting: the plaza and its surrounding landmarks, plus the decorative distant houses.                              |
| Panel             | A modal native dialog opened from the HUD; only one panel is open at a time.                                                  |
| Plaza             | The walkable outdoor space at the center of the build, bounded by `WORLD_BOUNDS`.                                             |
| Prototype         | A working local foundation, not a production service. Features can be incomplete, fixture-only, or absent.                    |
| Season            | A planning label for a group of work. It is not a scheduled live-service season and carries no date promise.                  |
| Server authority  | The rule that the room server validates positions, names, appearances, chat, and admission; the browser is not trusted.       |

## Related sources

- [Architecture handbook](../LIFE_SIMULATOR_AI_ARCHITECTURE.md) — canonical vision, stack, and constraints.
- [Art direction](../art-direction.md) — canonical palette, type, lighting, and interface direction.
- [Art reference image](../reference/plaza-style.webp) — the target mood, not a source of protected assets.
- [TASK-001 completion spec](../specs/TASK-001-completion.md) and
  [review](../reviews/TASK-001/final-verification.md).
- [TASK-003 visual upgrade spec](../specs/TASK-003-visual-upgrade.md),
  [TASK-003 character-selection spec](../specs/TASK-003-character-selection.md), and
  [Phase 3.1 review](../reviews/TASK-003/phase-3.1-review.md).
- [TASK-003 task record](../tasks/TASK-003.md) — current phase and review status.
- [Engineering Manual](../technical/README.md) — the current technical companion to this codex.
- [Player copy dictionary](../../packages/game-config/src/i18n.ts) — the only source of player-facing strings.
