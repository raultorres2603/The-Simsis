# 08 — Content and Voice

> **Status:** living
> **Owner:** game-design
> **Last reviewed:** 2027-01-01
> **Source of truth:** `packages/game-config/src/i18n.ts`
> **Related spec:** `docs/specs/TASK-001-completion.md`, `docs/specs/TASK-004-documentation-system.md`, `docs/specs/TASK-015-fullscreen-and-contextmenu.md`, `docs/specs/TASK-106-minimal-hud.md`
> **Related code:** `apps/web/src/state/useGameStore.ts`, `apps/web/src/App.tsx`, `apps/web/src/ui/hud/CameraTools.tsx`

> **Player question:** How do we write player-facing copy in Spanish and English?

> **In this build:** Every player-facing HUD string is a key in one shared dictionary. Spanish is the
> default locale; English is complete. The codex explains the voice but is not a translation source.

## The language policy

- **Spanish is the default.** `DEFAULT_LOCALE` is `es`, and the app title, document language, and
  HUD copy start in Spanish.
- **English is complete.** The English dictionary is typed as a full record of every Spanish key, so
  a missing English string is a type error rather than a silent fallback.
- **One dictionary.** Player-facing copy lives only in
  [`packages/game-config/src/i18n.ts`](../../packages/game-config/src/i18n.ts). Do not add a second
  dictionary in a component, a panel, a scene, or this codex.
- **Keys at the boundary.** Components call `useTranslation()` or `translate()` with a
  `MessageKey`. The key is checked by TypeScript, so a typo in a key is a build error.
- **Locale synchronization.** The app sets `document.documentElement.lang` and the document title
  from the active locale, so the page does not claim to be Spanish while showing English.
- **English artifacts.** Code identifiers, comments, specs, tests, documentation, reports, and
  commit messages stay in English. In-game copy is the localized exception.

```
Player-facing route:  i18n.ts key -> useTranslation()/translate() -> rendered string
Artifact route:       English source, comments, tests, specs, docs, reports
```

## Words on the play screen

At rest the HUD has icons and one figure, no words (TASK-106). Words come with a reason:

- **The name of each icon** is for screen readers, hover and focus: one or two words. In the menu it is always written.
- **A state is a word, not only a colour:** “Sed · Crítico” / “Thirst · Critical”.
- **A notice says what happens and what to do:** “Se ha perdido la conexión. Reconectando…”. When all is well it says nothing.
- **A number is always real.** What is an example says so inside its panel, with the badge and one sentence on what it does not do.

## Tone

The neighborhood voice is friendly, concrete, and brief. It sounds like a neighbor explaining
something, not a brand campaign.

- Address the player directly. Spanish uses informal **tú**, matching the existing copy.
- Use present tense for what exists and future/phase language only for approved plans.
- Prefer short sentences and specific nouns: “café”, “plaza”, “fountain”, “chat”.
- Keep the warmth in the world and the clarity in the interface.
- Do not use superlatives (“best”, “revolutionary”), fake scarcity, or growth-hack urgency.
- Do not invent lore, residents, events, dates, rewards, or features to make a screen feel fuller.
- Do not promise uptime, capacity, free-tier permanence, or a launch date.

## Mechanics

| Rule               | Guidance                                                                                                                |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------- |
| Interpolation      | Use named placeholders such as `{name}`, `{count}`, `{level}`, and `{ms}`; never concatenate translated fragments.      |
| Capitalization     | Sentence case for labels, headings, buttons, and body copy. Proper nouns keep their spelling.                           |
| Punctuation        | Use the ellipsis character `…`, Spanish opening marks `¿` and `¡`, and the typographic style already in the dictionary. |
| Numbers            | Format visible numbers with `Intl.NumberFormat(locale)` where the value is a count or amount.                           |
| Emoji              | A small garnish in fixed seed lines, NPC bubbles, and café signage. Never the only carrier of meaning.                  |
| Names              | Keep NPC and place names as proper nouns: Laura, Carlos, Marta, Sofía, Diego, The Simsis, Plaza central, Cafetería.     |
| Locale codes       | `ES` and `EN` are locale codes, not translated words.                                                                   |
| Accessibility text | Accessible names come from the same keys; do not add an English-only `aria-label`.                                      |
| Fixture copy       | Mark the screen as a prototype in the panel, not by hiding the fixture nature in small print.                           |

The café sign in the 3D scene is environmental signage. It is an allowed exception, not a reason to
hardcode other Spanish prose in scene components.

## Sample lines

These are actual current strings, quoted to show the voice. Edit the dictionary, not this table, when
copy changes.

Fullscreen copy names the action, not a toggle state: `hud.fullscreen` is the windowed action and
`hud.exitFullscreen` is the fullscreen action. The failure line `hud.fullscreenUnavailable` stays
plain and non-blaming; it explains the context, not the user’s device or permissions. Camera reset
keeps its own `hud.resetView` label and is never described as fullscreen.

| Key                         | Spanish                                                                    | English                                                                 |
| --------------------------- | -------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| `brand.demo`                | `Prototipo`                                                                | `Prototype`                                                             |
| `chat.placeholder`          | `Escribe un mensaje…`                                                      | `Write a message…`                                                      |
| `hud.hint`                  | `WASD o flechas para caminar · Mayús para trotar · Clic derecho para usar` | `WASD or arrows to walk · Shift to jog · Right-click to use`            |
| `connection.reconnecting`   | `Se ha perdido la conexión. Reconectando…`                                 | `The connection was lost. Reconnecting…`                                |
| `missions.demo`             | `Estas misiones son un ejemplo: todavía no dan nada.`                      | `These missions are an example: they give nothing yet.`                 |
| `hud.fullscreen`            | `Pantalla completa`                                                        | `Enter fullscreen`                                                      |
| `hud.exitFullscreen`        | `Salir de pantalla completa`                                               | `Exit fullscreen`                                                       |
| `hud.fullscreenUnavailable` | `La pantalla completa no está disponible en este contexto.`                | `Fullscreen is not available in this context.`                          |
| `avatar.subtitle`           | `Tu estilo, tus reglas.`                                                   | `Your style, your rules.`                                               |
| `chat.empty`                | `Todavía no hay mensajes. Rompe el hielo con un saludo.`                   | `No messages yet. Break the ice with a hello.`                          |
| `toast.invite`              | `Invitación enviada a {name}`                                              | `Invite sent to {name}`                                                 |
| `settings.legal`            | `Proyecto independiente. No afiliado a Electronic Arts ni a The Sims.`     | `Independent project. Not affiliated with Electronic Arts or The Sims.` |

## Do and don't

| Do                                                         | Don't                                                                  |
| ---------------------------------------------------------- | ---------------------------------------------------------------------- |
| “Tu estilo, tus reglas.” / “Your style, your rules.”       | A literal word-for-word mirror that loses the rhythm in one language.  |
| Use a `MessageKey` and pass parameters.                    | Build a sentence by joining two translated pieces.                     |
| Describe the action: “Enviar” / “Send”.                    | Add “now”, “instantly”, or other urgency that is not true.             |
| Keep emoji as a garnish: `¡Dale! 😄`                       | Replace a needed word with an emoji, or put an emoji in an aria-label. |
| Say “Prototipo” / “Prototype” where a screen is a fixture. | Present a fixture as a live reward, wallet, event, or purchase.        |
| Keep the approved phase language in fixture copy.          | Invent a date, a season number, or a feature that is not in the spec.  |
| Keep proper nouns stable.                                  | Translate “The Simsis”, NPC names, or `ES` / `EN`.                     |
| Update both locales in the same change.                    | Add Spanish only and leave English to “fallback”.                      |

> **Prototype note:** Some fixture strings mention a Saturday dance contest,
> or a later phase. They are illustrative panel copy, not a real wallet, event, schedule, or
> commitment.

## Parity review

Before a copy change is considered complete:

1. Add or edit the key in both `es` and `en` in
   [`i18n.ts`](../../packages/game-config/src/i18n.ts).
2. Use the key through `t()` or `translate()`; do not hardcode the string in a component.
3. Run the web tests and typecheck, which exercise the typed dictionary and the HUD data keys:
   `npx pnpm --filter @the-simsis/web test` and `npx pnpm --filter @the-simsis/web typecheck`.
4. Check both locales in the HUD, including long labels at 1280 px and 390 px.
5. If the copy describes a feature, update the relevant game chapter and technical doc in the same
   change.

The shared dictionary is the source of truth. A docs quote that disagrees with it is stale.

> **Future season:** Additional locales are not approved. The architecture supports a locale list,
> but the current product scope is Spanish plus English.

## Related sources

- [`i18n.ts`](../../packages/game-config/src/i18n.ts) — the only player-facing copy source and the
  `MessageKey` type.
- [`useGameStore.ts`](../../apps/web/src/state/useGameStore.ts) — `useTranslation`, locale state, and
  persisted preferences.
- [`App.tsx`](../../apps/web/src/App.tsx) — document language and title synchronization.
- [`ChatDock.tsx`](../../apps/web/src/ui/hud/ChatDock.tsx) and
  [`SettingsPanel.tsx`](../../apps/web/src/ui/panels/SettingsPanel.tsx) — copy use in the HUD.
- [`CameraTools.tsx`](../../apps/web/src/ui/hud/CameraTools.tsx) — dynamic fullscreen/exit labels and
  the localized unavailable toast.
- [`data.test.ts`](../../apps/web/src/ui/data.test.ts) — locale parity checks for HUD data keys.
- [TASK-001 completion spec](../specs/TASK-001-completion.md) — approved i18n policy and key map.
- [TASK-015 fullscreen and context-menu spec](../specs/TASK-015-fullscreen-and-contextmenu.md) —
  approved fullscreen terminology and failure copy.
- [Art direction](../art-direction.md) — interface tone and typography context.
