# The-Simsis

The Simsis is a browser-based, isometric **real-life simulator** prototype: believable places, people
and things, aiming to look photorealistic where your hardware allows (texture size and material
fidelity adapt to the quality preset: 512 on Low, 1K on Medium, 2K on High and Ultra). It has a procedural plaza, a two-floor shopping centre, account-only WebSocket
rooms, chat, and a Spanish-first HUD.

## Current prototype

- Walk a bounded plaza with a PBR/HDRI visual pass, a fountain, café, residence, house, playground,
  vegetation, benches, and paths.
- Play as a man or a woman with MakeHuman bodies, hair and clothes, choose five color groups, and edit your display name.
- Meet five NPCs and other players in the `plaza:001` room; chat in Spanish or English.
- Visit the shopping centre: two floors joined by an escalator, shops, lounges with soft benches, rest
  gardens, and two cafés where you buy a coffee and sit to drink it. The neighborhood map follows you
  between the plaza and each floor.
- Try on clothes and accessories (modelled bags, hats and glasses; woven and leather-grain detail).
- Choose Low, Medium, High, or Ultra graphics in Settings; the tier persists on the device. Choose
  an adapter preference (Auto, Dedicated GPU, Integrated GPU); the 3D view restarts with the new
  `powerPreference` hint.

TASK-003 Phase 3.1 is approved. The character-selection extension and Phases 3.2–3.5 are
implemented and approved by independent review. TASK-005 performance optimization is implemented:
the tier table is retuned for real hardware, and a graphics-adapter preference, renderer detection,
and benchmark harness are added.

## Documentation

- [Documentation portal](docs/README.md) — entry point, source-of-truth precedence, and status labels.
- [Game Codex](docs/game/README.md) — player-facing design and content explanation.
- [Engineering Manual](docs/technical/README.md) — current technical and operational reference.
- [Canonical architecture handbook](docs/LIFE_SIMULATOR_AI_ARCHITECTURE.md) — approved architecture,
  stack, and policy.

Validate the documentation with `npx pnpm docs:check`; the full quality gate is `npx pnpm check`.

## Development

Host and container setup, run, test, and troubleshooting commands live in
[Development](docs/technical/development.md).
