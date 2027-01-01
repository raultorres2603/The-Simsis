# TASK-106 — Evidence

Spec: [`TASK-106-minimal-hud.md`](../../specs/TASK-106-minimal-hud.md). Base: `788cb3b` (`main`). Measured on 2027-01-01 with a local
Supabase stack, a local room server and two test accounts, in headless Chromium 159 with hardware rendering (Intel RPL-S graphics).

## Screen at rest

`checkHudAtRest` in `scripts/browser-interaction-check.mjs` adds up the boxes of what the HUD shows in the plaza.

| Screen     | Share of the screen | Limit |
| ---------- | ------------------- | ----- |
| 1440 × 900 | 1.56 %              | 4 %   |
| 390 × 844  | 6.16 %              | 10 %  |

At home, with the button to edit the flat: 1.69 % and 6.64 %. At 320 × 568 it is 12.02 %; the limit was not set for that size.

## Before and after

Plaza, shopping centre and home; at rest, low need, new message, cooking, no connection and menu open. Cooking only exists at home.
Needs, message, cooking and connection were set in the stores of the page; the real runs are below. The author looked at the sheets.

| Screen                        | Spanish                             | English                             |
| ----------------------------- | ----------------------------------- | ----------------------------------- |
| Desktop 1440 × 900            | [sheet](screenshots/desktop-es.jpg) | [sheet](screenshots/desktop-en.jpg) |
| Tablet upright 768 × 1024     | [sheet](screenshots/tablet-es.jpg)  | [sheet](screenshots/tablet-en.jpg)  |
| Tablet on its side 1024 × 768 | [sheet](screenshots/tabletL-es.jpg) | [sheet](screenshots/tabletL-en.jpg) |
| Phone upright 390 × 844       | [sheet](screenshots/mobile-es.jpg)  | [sheet](screenshots/mobile-en.jpg)  |
| Phone on its side 844 × 390   | [sheet](screenshots/mobileL-es.jpg) | [sheet](screenshots/mobileL-en.jpg) |

## Nothing overlaps

A script compared the boxes of the HUD in nine sizes, from 320 × 568 to 1920 × 1080, in both languages, with everything at once: five
low needs, a balance of seven figures, a long name, a long message, a notice, no connection, three activities, a drink in the hand
and the chat or the needs open. It also looked for controls under 44 px and outside the screen. What is left:

- At 360 × 640 and 320 × 568 a long notice covers the top of the open card of the needs until it goes or is closed.

The action menu was opened at the corners and edges of three sizes: neither it nor its names touch the HUD.

## Keyboard and accessibility tree

- Order of Tab: menu, five needs, chat, gesture. Every one has a name; a need reads "Hunger: 38 of 100, Low".
- Enter opens the chat and writes; Escape closes it and gives the focus to its button. `+` and `-` zoom, and not while writing.
- The menu and its nine panels open with the keyboard, hold the focus and give it back to the menu button.
- A need that turns critical is announced by a live region.
- This was done with the accessibility tree of Chromium. **No real screen reader was used.**

Contrast over pure white, the worst case: text 8.1:1, gold icons 5.6:1, critical icons 5.4:1.

## Touch

Two fingers zoom from 1 to 1.9 without walking, without a menu and without enlarging the page. With a simulated keyboard of 330 px
the box to write stays over it, upright and on its side. **No real phone was used.**

## Ten minutes of play

A script played for ten minutes with two accounts against the real room server, and the author read its log and screenshots. It is
not a person playing. It cooked, ate, paid, went out to the street, waved, walked and sat; the toilet, the shower, a job and a
message between two players were run apart, also against the real server.

What was missed:

- While the character walks to the shower or the fridge, nothing on the screen says what it is going to do.

Found on the way, the same in `main`, and not changed here:

- The first **Shower or bath** after entering the home is refused with "It cannot be used now."; the second works.
- Opening the home editor sometimes logs `NotFoundError: Failed to execute 'removeChild' on 'Node'`.
- The map panel says "choose a place to go", but its rows do nothing: the player walks through the doors.

## Interaction check

`browser-interaction-check.mjs` passes whole with two changes made only in a copy: a Chromium with hardware rendering, because with its
software renderer it runs out of time here, and five more names of talking clips. Without the second it fails at random, in `main`
too: the game picks among eight clips and the check knows three.

## Frames per second

Production builds of `788cb3b` and `d146718`, plaza, 1440 × 900, signed in, HUD visible, no frame cap, adaptive quality off, three
interleaved rounds of 12 s. Limit: no tier loses over 3 % of its median or 2 ms of p95. It was written down after seeing the first pair.

| Tier   | fps before | fps after | p50 before | p50 after | p95 before | p95 after | Verdict |
| ------ | ---------- | --------- | ---------- | --------- | ---------- | --------- | ------- |
| Low    | 59.9       | 59.9      | 16.7 ms    | 16.7 ms   | 19.2 ms    | 19.3 ms   | Pass    |
| Medium | 48.4       | 50.9      | 20.5 ms    | 19.4 ms   | 25.4 ms    | 25.0 ms   | Pass    |
| High   | 28.2       | 29.3      | 35.1 ms    | 34.2 ms   | 40.5 ms    | 39.7 ms   | Pass    |
| Ultra  | 26.6       | 27.8      | 36.9 ms    | 36.1 ms   | 42.5 ms    | 41.2 ms   | Pass    |

Low stops at the 60 Hz of the screen. Its first round before the change gave 31.3 fps, far from the other two (59.9 and 60.0), and is
taken as noise. Other graphics cards, the mall and the home were not measured. Raw data: [`bench/`](bench/).

The fixes of the review came after this measure. They do not add anything that is drawn in a frame, so it was not repeated.

## Independent review

A reviewer with a fresh context read the diff without running it. It found no blocker, three major defects and ten minor ones, all fixed:

- The open chat let the wheel and the clicks through to the world. The interaction check now looks at it.
- Zooming with two fingers in the home editor could move a piece. A second finger now puts everything back.
- The balance of the fitting room had lost its style. It is again the same as in `main`, on desktop and phone.
- Focus after closing the needs, the draft of the chat, messages that arrive with the needs or the editor open, the chat of the
  last account, the button to eat after sitting down, money spent in the editor, chatting with no connection, docs and a constant left over.

The fixes were tried in the browser, the one of the home editor also has a unit test, and the layout, interaction and quality checks were run again. The button to eat was not:
its case needs the server to answer late. The reviewer did not read the fixes.
