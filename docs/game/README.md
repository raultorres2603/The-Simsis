# The Simsis — Neighborhood Codex

> **Status:** living
> **Owner:** game-design
> **Last reviewed:** 2026-12-05
> **Source of truth:** `packages/game-config/src/i18n.ts`, `apps/web/src/ui/Hud.tsx`
> **Related spec:** `docs/specs/TASK-001-completion.md`, `docs/specs/TASK-004-documentation-system.md`
> **Related code:** `apps/web/src/game/scene/PlazaScene.tsx`, `apps/web/src/ui/data.ts`

> **THE SIMSIS · NEIGHBORHOOD CODEX · BUILD 0.1 · PROTOTYPE**

The Neighborhood Codex is the player-facing field guide to the local prototype. It explains the
plaza you can walk through today, the neighbors you meet there, the systems that actually work, and
the parts that are still sketches. It is written like a game manual because that is the easiest way
to explain a game, but it is explanatory documentation: it is not a runtime contract, a roadmap
commitment, or a second translation source.

> **Player promise:** A small, sunlit neighborhood you can enter from a browser tab, shape one
> avatar to your taste, walk around without a tutorial, meet neighbors and other guests, and chat in
> Spanish or English — with no account, no purchase, and no pressure to optimize anything. This is
> the experience the prototype is trying to deliver, not a contractual guarantee.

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

| Area         | What you can actually do                                                                                                                              |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Neighborhood | Walk a bounded plaza with a fountain, café, residence, house, playground, vegetation, and a distant skyline.                                          |
| Avatar       | Choose among 36 options across six appearance fields, change your display name, and see the look in 3D.                                               |
| Neighbors    | Meet five standing NPCs with name tags; three have emoji bubbles. See other guests in the same room.                                                  |
| Movement     | Move with WASD or the arrow keys; the camera follows and zooms with the wheel or the on-screen controls.                                              |
| Rooms        | Join the guest WebSocket room `plaza:001`; up to ten players can share it; chat broadcasts to the room.                                               |
| Chat         | Send up to 200 characters with a 750 ms cooldown; a local demo transcript appears when the room is offline.                                           |
| HUD          | Use the top bar, left navigation, chat dock, three-card bottom dock, zoom stack, toast, and eight panels.                                             |
| Visuals      | The live plaza is procedural. The TASK-003 Phase 3.1 asset pipeline and dev-only probe exist; TASK-003 is paused after Phase 3.1 by user instruction. |

> **In this build:** The prototype is a local, guest-only foundation. There is no account, no
> purchased item, no persisted position, and no deployment. Free-tier services are not active.

## Future season

TASK-003 is **paused after Phase 3.1 by user instruction**. Phase 3.1 (the CC0 asset pipeline and
dev-only probe) is approved. Phases 3.2–3.5 — the PBR scene rebuild, Mixamo character integration,
graphics settings, and performance work — are not implemented and must not start without explicit
approval. Later seasons cover accounts, persistence, homes, economy, more public spaces, and
deployment. None of it is promised on a date. See [09 — Roadmap](roadmap.md).

> **Future season:** TASK-003 is paused after Phase 3.1 by user instruction; Phases 3.2–3.5 are not
> implemented. The café, residence, house, and playground are visual landmarks today. Playable
> interiors, instance travel, furniture, missions with rewards, and a real economy are not
> implemented.

## Glossary

| Term              | Meaning in this codex                                                                                                   |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Avatar            | The player-controlled character: six appearance indexes plus a display name.                                            |
| Codex             | This game-facing explanation. It defers to code for exact values and to specs for scope.                                |
| Fixture           | Static demo data in the HUD. It looks like a real feature but does not mutate state or call the backend.                |
| HUD               | The 2D interface layer over the 3D scene: top bar, navigation, chat, dock, zoom, toasts, and panels.                    |
| Instance / room   | One Durable Object room with a logical ID such as `plaza:001`. Each room has its own player roster and chat.            |
| Local / demo mode | The client state when the room is offline, connecting, or reconnecting. A sample chat transcript is shown.              |
| Neighborhood      | The social setting: the plaza and its surrounding landmarks, plus the decorative distant houses.                        |
| Panel             | A modal native dialog opened from the HUD; only one panel is open at a time.                                            |
| Plaza             | The walkable outdoor space at the center of the build, bounded by `WORLD_BOUNDS`.                                       |
| Prototype         | A working local foundation, not a production service. Features can be incomplete, fixture-only, or absent.              |
| Season            | A planning label for a group of work. It is not a scheduled live-service season and carries no date promise.            |
| Server authority  | The rule that the room server validates positions, names, appearances, chat, and admission; the browser is not trusted. |

## Related sources

- [Architecture handbook](../LIFE_SIMULATOR_AI_ARCHITECTURE.md) — canonical vision, stack, and constraints.
- [Art direction](../art-direction.md) — canonical palette, type, lighting, and interface direction.
- [Art reference image](../reference/plaza-style.webp) — the target mood, not a source of protected assets.
- [TASK-001 completion spec](../specs/TASK-001-completion.md) and
  [review](../reviews/TASK-001/final-verification.md).
- [TASK-003 visual upgrade spec](../specs/TASK-003-visual-upgrade.md),
  [Phase 3.1 review](../reviews/TASK-003/phase-3.1-review.md), and
  [Mixamo asset review](../reviews/TASK-003/mixamo-assets-review.md).
- [Engineering Manual](../technical/README.md) — the current technical companion to this codex.
- [Player copy dictionary](../../packages/game-config/src/i18n.ts) — the only source of player-facing strings.
