# 06 — HUD

> **Status:** living
> **Owner:** game-design
> **Last reviewed:** 2026-12-05
> **Source of truth:** `apps/web/src/ui/Hud.tsx`
> **Related spec:** `docs/specs/TASK-001-completion.md`, `docs/specs/TASK-004-documentation-system.md`
> **Related code:** `apps/web/src/ui/data.ts`, `apps/web/src/ui/panels/PanelHost.tsx`

> **Player question:** What does every screen element mean, and when is it live?

> **In this build:** The HUD is a Spanish-first shell over the 3D plaza: a profile and currency bar,
> four navigation buttons, a chat dock, three dock cards, zoom controls, a toast, and eight modal
> panels. Some elements are live; several are clearly labeled fixtures.

## HUD regions

| Region          | Where it is                  | What it contains                                                                              |
| --------------- | ---------------------------- | --------------------------------------------------------------------------------------------- |
| Top bar         | Across the top               | Profile chip, XP, coins, gems, connection status, latency, notifications, messages, settings. |
| Left navigation | Under the profile, left edge | Missions, friends, shop, and map buttons with icons, labels, and badges.                      |
| Chat dock       | Lower-left, above the dock   | Title, status, live or demo transcript, composer, send button, close button.                  |
| Bottom dock     | Across the bottom            | Home, avatar, and neighborhood cards with illustrations and meta lines.                       |
| Zoom stack      | Right edge above the dock    | Zoom in, zoom out, reset camera, and the keyboard hint.                                       |
| Toast           | Near the lower edge          | Short status messages such as a rate-limit warning or a saved style.                          |
| Panel host      | Top layer over the scene     | One native dialog at a time, rendered from the active panel ID.                               |

The HUD layer is pointer-transparent by default and restores pointer events on its controls. The
scene layer is presentational and hidden from assistive technology; the HUD is the control surface.

## Top bar details

| Element            | Meaning                                                                | State                                              |
| ------------------ | ---------------------------------------------------------------------- | -------------------------------------------------- |
| Profile chip       | Your name, prototype badge, level, and XP bar. Opens the avatar panel. | Live for the local profile; level/XP are fixtures. |
| Coins              | A formatted coin count.                                                | `PROTOTYPE ONLY`; a display constant.              |
| Gems               | A formatted gem count.                                                 | `PROTOTYPE ONLY`; a display constant.              |
| Status chip        | Room connection state and player count.                                | Live.                                              |
| Latency            | Round-trip time when online and available.                             | Live when the room reports it.                     |
| Notifications bell | Opens the notifications panel; shows a static `3` badge.               | Fixture panel; badge is a constant.                |
| Messages button    | Shows or hides the chat dock.                                          | Live.                                              |
| Settings gear      | Opens the settings panel.                                              | Live.                                              |

The profile chip's level, XP, coin, and gem values come from shared constants in
[`gameplay.ts`](../../packages/game-config/src/gameplay.ts). They are not a wallet, a level system, or
a progression record. The bell badge is the same story: it is a static count, not unread state.

### Status mapping

| Room state     | Top bar and chat label                            | Notes                                                              |
| -------------- | ------------------------------------------------- | ------------------------------------------------------------------ |
| `offline`      | `chat.connection.offline` (“Local demo”)          | Multiplayer is disabled or the client closed the socket.           |
| `connecting`   | `chat.connection.connecting`                      | First connection attempt.                                          |
| `online`       | `top.online` with the roster count                | The count includes you because the roster includes self.           |
| `reconnecting` | `chat.connection.reconnecting`                    | An unexpected close triggered the backoff loop.                    |
| `error`        | `chat.connection.full` or `chat.connection.error` | `full` when `lastError` is `room-full`; otherwise a generic error. |

Latency is shown only when the room is online and a value is available. The same mapping is shared
by the top bar, the chat header, and the settings panel through
[`data.ts`](../../apps/web/src/ui/data.ts).

## The eight panels

| Panel         | What it shows                                                          | Status           | What is live                                        |
| ------------- | ---------------------------------------------------------------------- | ---------------- | --------------------------------------------------- |
| Missions      | Three mission cards with progress bars and reward chips.               | `PROTOTYPE ONLY` | Nothing; claim is disabled.                         |
| Friends       | Demo neighbors merged with connected guests, with location and status. | Hybrid           | Guest rows and the online count; invites are local. |
| Shop          | Six items across clothing, furniture, and accessories.                 | `PROTOTYPE ONLY` | Nothing; no prices or purchase action.              |
| Map           | Schematic map with a player dot and disabled destinations.             | `PROTOTYPE ONLY` | The player dot follows the local position.          |
| Home          | Three illustrated rooms with a warm-light badge.                       | `PROTOTYPE ONLY` | Room tabs only; edit is disabled.                   |
| Avatar        | Six appearance groups, a name field, preview, reset, and save.         | In this build    | Draft editing, saved look, name, and room profile.  |
| Settings      | Language, controls help, camera reset, connection, and about.          | In this build    | Language and camera; connection is read-only.       |
| Notifications | Three read-only update cards.                                          | `PROTOTYPE ONLY` | Nothing; no read state or actions.                  |

The friends panel is the only hybrid: it always shows five demo neighbors, and it adds real connected
guests (excluding you). The online count reflects the merged rows. Inviting a row toggles a local
label and shows a toast; it sends nothing over the network and stores nothing.

> **Prototype note:** Mission progress, reward amounts, shop ownership, home rooms, map destinations,
> notifications, and the currency values are fixtures. They are not connected to a backend, an
> economy, an inventory, or a persistence layer. The copy may mention later phases; those mentions
> are not launch promises.

## What the settings panel does today

The current settings panel contains:

- a language selector (`ES` / `EN`) that changes the locale immediately;
- a read-only controls list for movement, zoom, and chat;
- a camera reset button;
- a read-only connection block with status and latency;
- an about block with the prototype version and the independence notice.

It does **not** contain the TASK-003 graphics settings block. TASK-003 is **paused after Phase 3.1 by
user instruction**. Phase 3.1 is approved; Phase 3.4 would add a Low/Medium/High/Ultra selector with persisted settings and
i18n labels, but it is not implemented and must not start without explicit approval.

> **Next season:** TASK-003 is paused after Phase 3.1 by user instruction. Graphics settings are not
> live; the current Settings panel has no quality selector, no post-processing toggle, and no HDRI/point-light controls.

## Responsive behavior

| Width            | What changes                                                                                                                        |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| 1440 × 900       | Full top bar, vertical left navigation, chat above the dock, three dock cards, zoom on the right.                                   |
| 1280 px          | Same hierarchy; visible HUD text remains at least 12 px.                                                                            |
| 1024 px          | Fixed widths shrink; chat narrows; dock stays three across.                                                                         |
| 960 px           | Top bar compresses into two columns; the status chip moves to its own row, latency hides, and navigation becomes a horizontal rail. |
| 820 px           | Top bar and chat tighten; panels become bottom sheets; dock cards shrink.                                                           |
| 600 px and below | Profile compresses, currency labels hide but values remain, utilities become icons, dock meta hides, the hint hides.                |

The stylesheet has breakpoints at 1024, 960, 820, and 600 px. The build targets no horizontal
overflow at 390 × 844 and respects safe-area insets. It is a responsive desktop HUD, not a mobile
control scheme; see [05 — Controls](controls.md).

## Accessibility

- Native modal dialogs with `aria-labelledby` and `aria-describedby`; focus containment and
  restoration come from the browser.
- The chat log is a polite live region; the toast is a polite status region.
- Icon-only controls have i18n-backed accessible names.
- Panel and dock toggles use `aria-pressed`.
- Online/away status is textual; color is supplementary.
- Progress bars expose `role="progressbar"` with min/max/now and a label.
- Touch targets are at least 44 × 44 CSS pixels.
- Reduced-motion rules disable HUD motion and mobile backdrop blur.
- Body and meta text target 4.5:1 contrast on the dark glass; accent controls use a deeper coral
  token that meets the threshold.

## Related sources

- [`Hud.tsx`](../../apps/web/src/ui/Hud.tsx) and the [`hud`](../../apps/web/src/ui/hud) components —
  region composition and controls.
- [`PanelHost.tsx`](../../apps/web/src/ui/panels/PanelHost.tsx) and
  [`PanelShell.tsx`](../../apps/web/src/ui/components/PanelShell.tsx) — panel metadata, sizing, and
  dialog behavior.
- [`data.ts`](../../apps/web/src/ui/data.ts) — status mapping, missions, shop items, friends, and
  fixture counts.
- [`TopBar.tsx`](../../apps/web/src/ui/hud/TopBar.tsx) — profile, currency, status, latency, and
  utility controls.
- [`hud.css`](../../apps/web/src/styles/hud.css) and [`panels.css`](../../apps/web/src/styles/panels.css)
  — layout, breakpoints, touch targets, contrast tokens, and reduced motion.
- [`i18n.ts`](../../packages/game-config/src/i18n.ts) — every HUD label and fixture string.
- [TASK-001 completion spec](../specs/TASK-001-completion.md) — approved HUD anatomy and accessibility.
- [TASK-003 visual upgrade spec](../specs/TASK-003-visual-upgrade.md) — paused graphics settings plan.
