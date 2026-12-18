# TASK-062 evidence

## Scope and compatibility

The replacement ships two MakeHuman bodies on the existing animation rigs, 318 shop entries
(30 existing and 288 new), ten hairstyles in the creator, and nine eye colours. The runtime has
311 fitted visuals. The import is a curated subset of the collected library. The source library
also contains duplicates, material variants, body targets, assets outside the two supported body
shapes, and assets that did not meet fit, size, or publication criteria.

Asset credits follow the repository publication metadata and official pack listings. Three assets
whose files specify attribution retain that credit even though the catalogue lists them as CC0
(`bottom-1439`, `neck-792`, and `hair-1337`). The old
MakeClothes exporter defaulted its header to AGPL3. For example, EWS's Striped Shirt has that
header and is published as CC-BY in the [official shirt pack](https://static.makehumancommunity.org/assets/assetpacks/shirts02.html).
The game links the bundled attribution from Settings.

## Functional checks

| Check                                                    | Result                                                                                                                                                                                                                                                   |
| -------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm check` on the host                                 | Passed formatting, docs, lint, type checks, tests and build.                                                                                                                                                                                             |
| `podman compose --profile test run --rm --no-deps check` | Passed. 1,149 tests across validation, web, game server and shared configuration.                                                                                                                                                                        |
| `node scripts/makehuman/build-catalog.mjs --check`       | Passed. 288 new shop items, 311 visuals and 336 credits.                                                                                                                                                                                                 |
| `scripts/verify-local-supabase.sh`                       | Passed on the local Supabase stack. Verified the authenticated 318-item catalogue, purchase idempotency, concurrent requests, ownership, wallet and equipment consistency, and row-level access restrictions.                                            |
| `node scripts/verify-assets.mjs`                         | Passed file, attribution and asset budgets. The MakeHuman directory is 61.8 MB.                                                                                                                                                                          |
| `supabase/local/verify.sql` on Compose Postgres          | Passed with strict null checks for the three new slots and a dress purchase, replay and read-back of ownership, equipment and balance.                                                                                                                   |
| Browser interaction regression                           | Passed on both the base and feature. Includes remote wave and speech, sit/stand transitions and seat blocking, touch seating, walking and running after standing.                                                                                        |
| Two authenticated game clients                           | Passed. A player equipped all three new accessory slots via PostgREST, and a second signed-in client received their item IDs from the local room server.                                                                                                 |
| Creator in Chromium                                      | Passed. Verified the scene used the selected fitted hairstyle, beard and iris with barber items equipped. The new body and appearance survived a fresh browser session.                                                                                  |
| Fitting-room mobile layout                               | Passed. Header title, balance and exit control fit without overlap at 320 and 390 CSS pixels.                                                                                                                                                            |
| Compose network smoke                                    | Passed web and API health, joining a local room, gestures, seating and movement. Ran web and guest-room containers on the Compose network with no published ports, while the actual account-only room was checked separately with two signed-in clients. |
| Browser rendering stability                              | 104/104 checks passed on both the base and feature, with zero browser exceptions or page errors.                                                                                                                                                         |

The local desktop browser fixture bought the blue evening gown, three pearl accessories and
a barber updo. The mobile browser fixture bought a field jacket set, flat cap and blue scarf.
A later authenticated read verified their purchase lines and read back the gown and the mobile
set from equipment. The SQL test independently shows that replaying a dress checkout charges
only once.

A first host run missed the existing 5 ms mall pathfinding p95 limit (6.79 ms). The isolated test
passed on baseline and feature, and a complete host rerun passed without changes to pathfinding or
its thresholds.

Browser captures show the [desktop](fitting-room-desktop.jpg) and [mobile](fitting-room-mobile.png)
fitting rooms, [sample outfits](sample-outfits.jpg), [hair and hats](sample-hair-and-hats.jpg), and
[more hats](sample-hats.jpg). The visual checks sample outfits and poses. They do not cover every
pair of items or every animation frame. Mobile captures use an emulated viewport.

The web entry bundle measured 742 kB gzip at baseline and 776 kB gzip with the catalogue. The
full-detail avatar uses the same fitted textures across graphics presets (mostly 512 px, with some
1,024 px); distant characters use the existing lower-detail silhouette.

## Frame rate

The first diagnostic series used a Vite development server for the baseline and a built
preview for MakeHuman. Those samples are excluded from the regression verdict.

A new comparison uses fresh production builds with strict-port previews (baseline
`2c5d636` at 5198 and the feature at 5173), one signed-in test account, Intel Raptor
Lake integrated graphics, Chromium headless, a 1440 × 900 viewport, DPR 1 and adaptive
quality disabled. After scene readiness and removing the login blur, each run warms
up for six seconds and samples eight seconds of walking, chat and zoom. Three
interleaved rounds cover both maps and all four presets.

The comparison uses the project regression bounds of at most 10% lower average FPS and
at most 15% higher p95 frame time. Average frame time (1,000 / FPS) may also rise by at
most 11.12%, and p50 by at most 15%. Low and Medium have a 30 FPS target. High and Ultra
have a 60 FPS target, tracked separately from regressions against the same machine.

The 48 samples form 24 matched pairs. The table shows medians across the three pairs per row
as average FPS / p50 ms / p95 ms. Each individual pair was checked against the regression limits.

| Map   | Preset | Pairs | Baseline           | MakeHuman          | Regression               |
| ----- | ------ | ----- | ------------------ | ------------------ | ------------------------ |
| Plaza | Low    | 3     | 60.0 / 16.6 / 19.1 | 60.0 / 16.6 / 19.2 | Pass                     |
| Plaza | Medium | 3     | 59.0 / 16.7 / 20.0 | 58.9 / 16.8 / 20.0 | Pass                     |
| Plaza | High   | 3     | 46.8 / 21.3 / 27.2 | 49.0 / 20.4 / 25.2 | Pass                     |
| Plaza | Ultra  | 3     | 32.3 / 30.8 / 35.7 | 32.3 / 30.1 / 37.9 | run 3 p95Ms 35.3 to 42.8 |
| Mall  | Low    | 3     | 60.0 / 16.7 / 17.6 | 60.0 / 16.6 / 18.2 | Pass                     |
| Mall  | Medium | 3     | 60.0 / 16.7 / 19.2 | 60.0 / 16.7 / 19.1 | run 2 p95Ms 18.5 to 21.8 |
| Mall  | High   | 3     | 44.0 / 22.8 / 25.8 | 44.5 / 22.6 / 25.8 | Pass                     |
| Mall  | Ultra  | 3     | 30.3 / 33.7 / 38.1 | 30.5 / 33.4 / 38.1 | Pass                     |

Worst change across individual pairs: -3.4% average FPS and +21.2% p95 frame time.
High and Ultra miss the 60 FPS target on this hardware in both variants. Low and Medium exceed 30 FPS
on both maps. The feature runs recorded no console errors. No discrete GPU or physical mobile device was benchmarked.

[Raw measurements](json/) contain the adapter, viewport, DPR, URL options and frame-time summaries for every
run. The PR's software-rendered smoke gate is separate.

### Longer confirmation runs

Single pairs in Plaza Ultra and Mall Medium missed the 15% p95 bound in the initial series.
Both presets were repeated on the same production builds and hardware, increasing warm-up
to 12 seconds and sampling to 15 seconds. The misses did not recur in any of the six new
matched pairs. Averages and p50 also stayed within their limits. The original measurements
are retained.

| Map   | Preset | Pairs | Baseline FPS / p50 ms / p95 ms | MakeHuman FPS / p50 ms / p95 ms | Regression |
| ----- | ------ | ----- | ------------------------------ | ------------------------------- | ---------- |
| Plaza | Ultra  | 3     | 31.5 / 31.6 / 36.1             | 33.0 / 30.2 / 35.0              | Pass       |
| Mall  | Medium | 3     | 60.0 / 16.6 / 19.3             | 60.0 / 16.7 / 19.2              | Pass       |

[Raw confirmation measurements](json/confirmation/)
