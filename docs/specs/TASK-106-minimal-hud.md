# TASK-106 — Minimal HUD

## 1. Title and task ID

- **Title:** TASK-106 — Minimal HUD
- **Task ID:** TASK-106
- **Spec path:** `docs/specs/TASK-106-minimal-hud.md`
- **Status:** implemented, waiting for the owner's review
- **Inspected state:** 2027-01-01, `main` at `788cb3b`, [the old HUD](../reviews/TASK-074/screenshots/desktop-hud.jpg)
- **Dependencies:** none
- **Readiness:** the values of section 13 are for the owner to confirm in the pull request

## 2. Context

The HUD had over twenty controls at once along the four edges. Some were there twice (map, avatar, connection), some were demo data
that looked real (level, XP, two counters of `3`, neighbours) and some were hardly ever needed (latency, players online, key help).

## 3. Goal

While playing, the player sees the world. The screen has what is needed at that moment and the rest is two presses away at most.
It is a change of the interface: the server, the economy and what the actions do stay the same.

## 4. Functional requirements

### 4.1 At rest

- Five things at most: needs, money, chat, gesture and menu. At home, one more button edits the flat.

### 4.2 Only when it matters

- A need that is not Normal says its name and its state. Any need opens a card with the five values and advice.
- A new message shows over the chat icon and goes; the count stays until the chat opens. The chat starts closed.
- What is going on shows in one capsule, the one that matters most in front, with a counter for the others.
- Eat, drink, wake up and get up have a button beside the capsule only while they can be used.
- A failing connection has a notice while it lasts. A change of money is marked for a moment.
- The help with the controls shows on the first visits and goes once the character walks. Settings always has it.

### 4.3 Menu

- Home, Character, Work, Shop, Friends, Map, Missions, Notices, Account and Settings; gems; zoom, centre and full screen.
- Only what is real has a number: unread messages, a pending delivery and having no job.
- Panels that are still an example say so inside. Character keeps taking the player to the wardrobe.

### 4.4 Input

- The wheel and two fingers zoom, and so do `+` and `-`. `Enter` opens the chat and `Esc` closes it. No shortcut fires while typing.

### 4.5 One place for activities

- `ongoingActivities.ts` is the only place where an activity is registered.

The [table of where each thing went](../game/hud.md#where-each-thing-went) is part of these requirements.

## 5. Non-functional requirements

- **Zero cost and no new dependencies.**
- **Performance.** No React state in `useFrame`; the rings repaint every two seconds, as the old bars did.
- **Accessibility.** WCAG 2.2 AA: 44 px targets, text of 12 px or more, 4.5:1 for text and 3:1 for icons, keyboard order, visible
  focus, names for every icon, and reduced motion.
- **i18n.** Every text in Spanish and English through keys.

## 6. Out of scope

- The home editor and the shopping dialogs, except the button of the walls and the place of notices in the editor.
- The server, the database and the actions.

## 7. Affected modules and files

### New files

| Path                                                                          | Purpose                                          |
| ----------------------------------------------------------------------------- | ------------------------------------------------ |
| `apps/web/src/ui/hud/` (rings, card, money, chat icon, notice, hint, capsule) | What is on the screen                            |
| `apps/web/src/ui/hud/hudKeys.ts`, `apps/web/src/game/systems/pinchZoom.ts`    | Keys and two fingers                             |
| `apps/web/src/ui/home/ongoingActivities.ts`                                   | The list of activities and which one is in front |
| `apps/web/src/ui/panels/MenuPanel.tsx`                                        | The menu                                         |

### Modified files

| Path                                        | Change                                                       |
| ------------------------------------------- | ------------------------------------------------------------ |
| `apps/web/src/ui/Hud.tsx`, `styles/hud.css` | New layout                                                   |
| `apps/web/src/ui/home/*Status.tsx`          | Contents of the capsule                                      |
| `apps/web/src/state/useGameStore.ts`        | Menu, needs card, unread count; the chat starts closed       |
| `scripts/*.mjs`                             | The browser checks use the new places; the area check is new |

Removed: `TopBar`, `LeftNav`, `BottomDock`, `ZoomControls`, `NeedsHud`, `HomeIllustration` and the texts only they used.

### Explicitly untouched

| Path / area                                | Reason                  |
| ------------------------------------------ | ----------------------- |
| `apps/api`, `apps/game-server`, `supabase` | It is an interface task |

## 8. Data and API contracts

Unchanged. One new key in `localStorage`, `the-simsis-controls-hint`, counts the visits that showed the help.

## 9. Security considerations

- Nothing new is trusted or sent. Messages and names are rendered as text.

## 10. Free-tier and deployment impact

| Area | Task use     | Free-tier / deployment impact | Guardrail |
| ---- | ------------ | ----------------------------- | --------- |
| Web  | Static files | None                          | None      |

## 11. Acceptance criteria (testable)

- [x] **AC-01 — At rest.** Five things at most, under 4 % at 1440 × 900 and 10 % at 390 × 844, measured by `checkHudAtRest`.
- [x] **AC-02 — Nothing is lost.** Everything in the table can be reached in two presses at most.
- [x] **AC-03 — Nothing overlaps** in the states and sizes of the evidence, apart from the limits it lists.
- [x] **AC-04 — Keyboard and accessibility tree.** Both walks are in the evidence.
- [x] **AC-05 — Old browser checks** use the new places and none is removed.

## 12. Test scenarios

### TS-01 — Somebody writes

1. With the chat closed, another player sends a message.
2. Expected: it shows for six seconds; the icon keeps a `1` until the chat opens.

### TS-02 — Several things at once

1. Cook while a delivery is on its way.
2. Expected: one capsule, for cooking, and `+1` that shows the delivery.

### TS-03 — Two fingers

1. On a touch screen, separate two fingers over the scene.
2. Expected: it zooms in; the character stays and the page does not zoom.

## 13. Open questions and assumptions

### Open questions

Values to confirm. Those of the request:

| Value                        | Now                     |
| ---------------------------- | ----------------------- |
| A new message is visible     | 6 s                     |
| The chat at the start        | Closed                  |
| Time to appear and disappear | 150 ms                  |
| Limit of the screen at rest  | 4 % desktop, 10 % phone |

Chosen while building:

| Value                                    | Now                                                  |
| ---------------------------------------- | ---------------------------------------------------- |
| Connection trouble before the notice     | 1.5 s                                                |
| Visits that show the help                | 3                                                    |
| Step of `+` and `-`                      | 0.12, as the old buttons                             |
| Order of the capsule                     | Own work, waits for the player, others, chores       |
| The menu counts having no job as news    | Yes, `1` until there is a job                        |
| At home there is a sixth element at rest | Edit the flat, as the request asks                   |
| A message that cannot be sent            | Stays written, with a notice; before, it looked sent |

### Assumptions

- Notices of the room (somebody comes in) do not count as unread messages.

### Risks and mitigations

| Risk                                 | Mitigation                                               |
| ------------------------------------ | -------------------------------------------------------- |
| A player does not find something     | One button, names always written, the table in the codex |
| New activities fill the screen again | One list and one capsule                                 |

## 14. Documentation impact

- **Documentation required:** yes
- **Reason:** the HUD, the controls and the visual direction of the interface change
- **Game Codex:** `docs/game/hud.md`, `docs/game/controls.md`, `docs/game/content-voice.md`, `docs/game/README.md`, `docs/game/systems.md`, `docs/game/characters.md` — update
- **Engineering Manual:** `docs/technical/testing.md` — update
- **ADRs:** none — no durable technical decision
- **Templates/governance:** none — the rules do not change
- **Root/project docs:** `docs/art-direction.md`, interface section, as the owner asked — update
- **Historical records:** this spec and `docs/reviews/TASK-106/evidence.md` — create
- **Validation:** `npx pnpm docs:check`; the walks and screenshots of the evidence
