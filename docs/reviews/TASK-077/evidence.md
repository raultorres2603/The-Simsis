# TASK-077 evidence — walls, paint, floors and ceilings

Date: 2026-12-24. Baseline: `main` at `6d4a745`.

## Automated checks

| Check                                                                                                           | Result |
| --------------------------------------------------------------------------------------------------------------- | ------ |
| `pnpm check`: format, docs, lint, types, tests and builds                                                       | Pass   |
| `verify.sql` (Compose `migrate` service, clean volume)                                                          | Pass   |
| `scripts/verify-local-supabase.sh` against the local Supabase stack                                             | Pass   |
| `podman compose --profile test run --rm --no-deps smoke`                                                        | Pass   |
| `scripts/verify-assets.mjs`: 174 files, 29,164,358 bytes, within the caps there were                            | Pass   |
| 200 random flats: `home_works_cost` and `structureCost` give the same figure, and both decoders the same layers | Pass   |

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
- After the runs only the tool panel's width and the end of the view from below when taking furniture changed.

## Not run

- Discrete GPU, browsers other than Chromium, WebGPU, screen readers and a real phone.
- The deployment order against a hosted database.
- A payment of works whose answer is lost, in the game: automated tests only.
- An independent review.
