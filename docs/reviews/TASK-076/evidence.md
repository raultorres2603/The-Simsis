# TASK-076 evidence — home editor

Date: 2026-12-23. Baseline: `main` at `482e04e`.

## Automated checks

| Check                                                                                   | Result |
| --------------------------------------------------------------------------------------- | ------ |
| Format, docs, lint, types, tests and builds                                             | Pass   |
| `verify.sql` (Compose `migrate` service, clean volume)                                  | Pass   |
| `scripts/verify-local-supabase.sh` against the local Supabase stack, migrated with data | Pass   |
| `podman compose --profile test run --rm smoke`                                          | Pass   |

One timing test of the shopping centre (`keeps pathfinding p95 under 5 ms`) failed once while the container images were being
built on the same machine, and once more in the first CI run of the pull request (21.9 ms against the 20 ms allowed there). It passed
four times in a row locally and in the CI re-run; no pathfinding code changed.

## Game

Local stack, two new confirmed accounts, Chromium through the Playwright MCP. "Containers" means the images of `pnpm local:up`;
"Vite" a development server, before the last changes of texts, styles, name tags and the room's retry, against the real game server and database.

| Check                                                                                                                         | Result | Where      |
| ----------------------------------------------------------------------------------------------------------------------------- | ------ | ---------- |
| A piece over a wall or furniture: red outline, reason, and a click does not put it down                                       | Pass   | Vite       |
| A microwave bought for 89.95 €: 2,000 € become 1,910.05 €, and it is there after a reload                                     | Pass   | Vite       |
| Sold: 85.45 € back, 1,995.50 €; undo and redo before paying                                                                   | Pass   | Vite       |
| The landlord's furniture can be dragged, and has no sell button                                                               | Pass   | Vite       |
| A chair nobody can walk to: the editor names it and does not save                                                             | Pass   | Vite       |
| Discarding 3,593 € of changes leaves the flat and the balance as they were                                                    | Pass   | Vite       |
| Touch: a sofa dragged at 390 × 844, to a place that refused it                                                                | Pass   | Vite       |
| From the plaza to the flat, an armchair chosen with the mouse, put down with Enter and paid with the mouse, and sitting in it | Pass   | Containers |
| Another window of the same account shows the new armchair without reloading                                                   | Pass   | Containers |
| Seated, the editor asks to stand up                                                                                           | Pass   | Containers |
| The armchair sold in the final images: 170.05 € back, 1,991.05 € and two receipts in the database                             | Pass   | Containers |
| No name tag in the editor, and it is back on leaving                                                                          | Pass   | Containers |
| English                                                                                                                       | Pass   | Containers |
| Frames while moving a piece without stopping (Low): p50 18 ms, p95 33 ms, longest 41 ms, no long tasks                        | Pass   | Containers |

- [Refused by a wall](screenshots/wall-refused.jpg), [a good place](screenshots/green-place.jpg) and
  [a chair out of reach](screenshots/unreachable.jpg)
- [Appliances](screenshots/appliances.jpg), [ticket](screenshots/ticket.jpg) and [the microwave at home](screenshots/saved.jpg)
- [Mobile: 390 × 844 and 320 × 568](screenshots/mobile.jpg), and [844 × 390](screenshots/mobile-landscape.jpg)
- [High](screenshots/flat-high.jpg) and [Low](screenshots/flat-low.jpg), before the steel of the hood and the sink, and
  [seated in the new armchair](screenshots/seated-low.jpg)

Found and fixed on the way: Enter bought a second piece instead of putting down the first; the tools changed size with their text and moved
the buttons; on a phone they covered the flat; steel looked black without reflections; the name of the hidden character stayed on
screen; and a home that failed to load once stayed empty until the room closed.

The console shows the "synchronously unmount a root" messages recorded since TASK-006 and no new error.

## Frame rate

Production builds, map `house`, `?adaptive=0&fpsCap=0`, `--no-blur`, 1440 × 900 at DPR 1, 4 s warm-up, 15 s samples, Intel Raptor
Lake-S iGPU, headless Chromium, both versions interleaved with the order rotated. Limits, against the baseline of the same repeat:
at most 5 % less FPS and 10 % more p95. Medians of three repeats, FPS / p50 ms / p95 ms:

| Tier   | Before             | After              | Repeats outside |
| ------ | ------------------ | ------------------ | --------------- |
| Low    | 60.0 / 16.7 / 17.7 | 60.0 / 16.7 / 17.4 | 0 of 3          |
| Medium | 60.0 / 16.7 / 18.2 | 60.0 / 16.7 / 18.1 | 0 of 3          |
| High   | 60.0 / 16.7 / 18.3 | 60.0 / 16.7 / 17.6 | 0 of 3          |
| Ultra  | 58.9 / 16.8 / 18.9 | 60.0 / 16.7 / 17.6 | 0 of 3          |

- **Every tier passes.** The runs reach the 60 Hz of the screen, so they show no loss and not how much is gained.
- The runs are from before three last changes of the web: hidden name tags, a type-only import and a test.
- The harness runs without a signed-in player, with the starter furniture and the editor closed. A flat with 75 pieces and the
  editor on the higher tiers were not measured.

## Known defects, not fixed

Found when the diff was reviewed again after opening the pull request:

- Pressing Escape twice while a payment is on its way closes the ticket (Chromium allows only one refusal). If the payment then fails, the
  editor ignores the pointer and the keys until **Discard** and **Keep editing** are pressed.
- In a nearly full flat (74 pieces) choosing a product takes up to 0.43 s, measured in Node: the search for a free place checks
  every pair of pieces for each candidate.
- Another window of the same account gets the new furniture but keeps the old balance on screen until it reads the account again.

## Not run

- Live: a whole purchase with the keyboard alone, putting a piece down by touch, storing and taking out, the ticket without enough
  money, and the editor on High and Ultra. All but the last have automated tests of their logic or are plain buttons.

- Discrete GPU, browsers other than Chromium, WebGPU, screen readers and a real phone.
- The deployment order against a hosted database.
- `pnpm local:up` to the end with the last code: the images were built with `podman build` and started with the same Compose file.
  The external Compose provider sends 6 GB of context, most of it the `.turbo` cache, because it does not read `.containerignore`.
- A lost connection in the middle of a payment, live: it is covered by tests of the three parts.
