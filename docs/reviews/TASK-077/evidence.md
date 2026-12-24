# TASK-077 evidence — walls, paint, floors and ceilings

Date: 2026-12-24. Baseline: `main` at `6d4a745`.

## Automated checks

| Check                                                                                                                      | Result |
| -------------------------------------------------------------------------------------------------------------------------- | ------ |
| `pnpm check`: format, docs, lint, types, tests and builds                                                                  | Pass   |
| `verify.sql`: a new plain Postgres with every migration, and the Compose `migrate` service on the volume of the day before | Pass   |
| `scripts/verify-local-supabase.sh` against the local Supabase stack                                                        | Pass   |
| `podman compose --profile test run --rm --no-deps smoke`                                                                   | Pass   |
| `scripts/verify-assets.mjs`: 174 files, 29,164,358 bytes, within the caps there were                                       | Pass   |
| 200 random flats: `home_works_cost` and `structureCost` give the same figure, and both decoders the same layers            | Pass   |

The random comparison was made once with a script that is not in the repository.

## Game

Local stack, one new confirmed account, Chromium through the Playwright MCP, 1440 × 900 unless said. "Containers" means the final
images; "Vite" a development server against the real game server and database, before the last changes of texts, styles, marble
and gotelé.

| Check                                                                                                                | Result | Where      |
| -------------------------------------------------------------------------------------------------------------------- | ------ | ---------- |
| The flat looks as before the change until something is altered                                                       | Pass   | Vite       |
| A partition drawn by dragging, 4.25 m for 467.50 €; the closed room is named and cannot be saved until it has a door | Pass   | Vite       |
| The bearing wall and the window refuse, with the reason                                                              | Pass   | Vite       |
| 6.25 m, a door, upholstery and carpet for 3,308.25 €: 20,000 € become 16,691.75 €, in black for a moment             | Pass   | Vite       |
| After a reload it is all there, and the character walks through the new door                                         | Pass   | Vite       |
| Whole walls with different finishes fade in front of the character                                                   | Pass   | Vite       |
| The map shows the new room, and names the others after their furniture                                               | Pass   | Vite       |
| Keyboard: a wallpaper chosen, taken to the bedroom, applied and undone (Low)                                         | Pass   | Vite       |
| Touch at 390 × 844: a partition drawn, a finish tried on; buttons inside their panels at 320, 360 and 390 px         | Pass   | Vite       |
| Ceilings from below: vault, beams and moulding, each in its room                                                     | Pass   | Both       |
| An armchair and four finishes on one ticket, 3,259.34 €; both receipts and the balance match in the database         | Pass   | Containers |
| Another window of the same account shows the new walls and balance without reloading                                 | Pass   | Containers |
| English                                                                                                              | Pass   | Containers |
| Trying a floor on from room to room (High): p50 16.7 ms, p95 24.6 ms, longest 33.3 ms, no long tasks                 | Pass   | Containers |

- [Finishes on High](screenshots/finishes-high.jpg), [a room without a door](screenshots/closed-room-and-door.jpg),
  [ceilings](screenshots/ceilings.jpg), [ticket](screenshots/ticket.jpg) and [saved](screenshots/saved.jpg)
- [Cut walls](screenshots/cut-walls-ultra.jpg) and [whole ones that fade](screenshots/whole-walls-ultra.jpg) on Ultra, in the
  probe without an account, before the marble and the gotelé were softened
- [Low, with the keyboard](screenshots/keyboard-low.jpg), [map](screenshots/map.jpg), and
  [390 × 844, 320 × 568 and 844 × 390](screenshots/mobile.jpg)

Found and fixed on the way: the view from below was hidden by the catalog; pointing out of the flat said "it is already like
that"; the doors of the flat faded for a character who is hidden; on a phone the tools covered the flat and the colours left their
panel; and a piece taken from the catalog while looking at the ceiling could not be seen.

### Console

`Failed to execute 'removeChild'` appeared in some trips from the plaza to the flat, in development. It comes from the café sign
of the plaza (`Html` of drei) when the plaza is unmounted, on nodes that are no longer in the page; nothing visible happens. This
change does not touch the plaza. It did not appear in 14 trips with `main`, so it may depend on how long the flat takes to load.

## Second pass (2026-12-24)

Four defects found by reading the committed diff again. The first three have a test that fails without the fix; the first and the
last were also tried in the game, on the rebuilt images.

| Defect                                                                                   | After the fix                                       |
| ---------------------------------------------------------------------------------------- | --------------------------------------------------- |
| Escape while dragging a demolition or a rectangle, and letting go: it was applied anyway | Nothing is applied                                  |
| A touch that the browser cancels left its start: the next tap covered from there         | The next tap covers one cell                        |
| Undo with a wall half drawn undid the work before it                                     | It forgets the start of the wall first              |
| After using the arrows, Enter on any button used the tool again instead of the button    | Enter presses the button; the arrows take the focus |

| Case that had not been tried in the game                            | Result |
| ------------------------------------------------------------------- | ------ |
| A ceiling chosen, placed and paid with the keyboard alone: 121.50 € | Pass   |
| A wall pulled down and paid: 2 m, 90 €, and the balance matches     | Pass   |
| A wall built with two clicks, and undone                            | Pass   |

Offering a place for a new piece takes up to 37 ms with 74 pieces at home (Node); it was 7 ms before this change, which now also
checks that nothing is shut in.

## Frame rate

Production builds, map `house`, `?adaptive=0&fpsCap=0`, `--no-blur`, 1440 × 900 at DPR 1, 4 s warm-up, 15 s samples, Intel Raptor
Lake-S iGPU, headless Chromium, both versions interleaved with the order rotated. Limits, against the baseline of the same repeat:
at most 5 % less FPS and 10 % more p95. Medians of three repeats, FPS / p50 ms / p95 ms:

| Tier   | Before             | After              | Repeats outside |
| ------ | ------------------ | ------------------ | --------------- |
| Low    | 60.0 / 16.7 / 17.6 | 60.0 / 16.7 / 17.5 | 0 of 3          |
| Medium | 60.0 / 16.7 / 17.8 | 60.0 / 16.7 / 17.7 | 0 of 3          |
| High   | 60.0 / 16.6 / 18.0 | 60.0 / 16.7 / 18.2 | 0 of 3          |
| Ultra  | 60.0 / 16.7 / 17.8 | 60.0 / 16.7 / 18.2 | 0 of 3          |

- **Every tier passes.** The runs reach the 60 Hz of the screen, so they show no loss and not the margin that is left.
- They have the starter flat, half walls and the editor closed. A flat with a finish in every room was only measured in the
  editor on High, above.
- The runs are of commit `9f78aa7`. What changed later is in the editor, which was closed: the width of its panel, the end of the
  view from below when taking furniture, and the second pass.

## Not run

- Discrete GPU, browsers other than Chromium, WebGPU, screen readers and a real phone.
- The deployment order against a hosted database.
- The editor on Ultra: only the flat was seen on it, in the probe without an account.
- In the game: a payment of works whose answer is lost, works without enough money, a request too big for one ticket, and a touch
  cancelled by the browser. Automated tests cover the first, the third and the last.
- An independent review.
