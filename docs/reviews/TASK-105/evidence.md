# TASK-105 — Evidence

Measured on 2027-01-01, production build, real Chrome 159 at 1440 × 900, on the reference laptop (Intel Raptor Lake-S UHD with Mesa
26.3.2, NVIDIA RTX 5070 Max-Q). Each card draws on an off-screen `gamescope` display of 120 Hz, the HUD is hidden and adaptive quality is
off. The engines take turns. The figures are medians and count the frames that the browser presents. `mall1` is the upper floor.

The speed was measured before the last fix, the one of the [memory](#memory). That fix does no work in a frame.

## Result

The limit was 5 % of the frames and 1.5 ms at p95. No scene loses 5 % of the frames. p95 goes over its limit in 7 of 40 cells without the cap of
30 fps and in 20 of 40 with it, so **WebGL 2 stays the default** and the owner decides.

The scene that failed first, the mall in Ultra on Intel, now passes without the cap: p95 is 20.2 ms against 20.6 on WebGL. It was 50. With
the cap it is still 2.5 ms over WebGL (42.2 against 39.7). WebGPU takes every
frame it is given and showed them in bursts; `settings/frameQueue.ts` now leaves at most three with the card.

## Without the cap (`fpsCap=0`)

Three rounds, except four cells that lost one. 120 fps is the limit of the display: those cells show that both engines reach it, not which one has more room.

| Card   | Scene  | Tier   | WebGL fps | WebGPU fps | Change | WebGL p95 | WebGPU p95 | Change, ms | Limit    |
| ------ | ------ | ------ | --------- | ---------- | ------ | --------- | ---------- | ---------- | -------- |
| intel  | plaza  | low    | 119.9     | 119.7      | -0.1 % | 9.3       | 9.9        | +0.6       | pass     |
| intel  | plaza  | medium | 106.3     | 110.2      | +3.7 % | 9.9       | 10.4       | +0.5       | pass     |
| intel  | plaza  | high   | 73.0      | 71.5       | -2.0 % | 23.4      | 15.3       | -8.1       | pass     |
| intel  | plaza  | ultra  | 66.9      | 65.3       | -2.4 % | 25.7      | 16.1       | -9.6       | pass     |
| intel  | mall   | low    | 119.9     | 119.9      | -0.0 % | 9.3       | 9.9        | +0.6       | pass     |
| intel  | mall   | medium | 97.7      | 100.3      | +2.7 % | 11.8      | 10.4       | -1.4       | pass     |
| intel  | mall   | high   | 65.2      | 65.1       | -0.2 % | 15.8      | 15.7       | -0.0       | pass     |
| intel  | mall   | ultra  | 54.2      | 54.0       | -0.4 % | 20.6      | 20.2       | -0.4       | pass     |
| intel  | mall1  | low    | 119.8     | 119.8      | -0.1 % | 9.2       | 9.8        | +0.6       | pass     |
| intel  | mall1  | medium | 119.8     | 117.6      | -1.9 % | 9.0       | 13.2       | +4.1       | **fail** |
| intel  | mall1  | high   | 76.9      | 74.9       | -2.6 % | 13.6      | 13.9       | +0.3       | pass     |
| intel  | mall1  | ultra  | 65.8      | 64.1       | -2.6 % | 22.9      | 16.3       | -6.6       | pass     |
| intel  | house  | low    | 119.8     | 119.8      | +0.0 % | 9.3       | 9.7        | +0.4       | pass     |
| intel  | house  | medium | 119.9     | 119.7      | -0.1 % | 9.4       | 10.4       | +1.1       | pass     |
| intel  | house  | high   | 119.9     | 119.8      | -0.0 % | 9.4       | 10.8       | +1.4       | pass     |
| intel  | house  | ultra  | 119.9     | 119.8      | -0.1 % | 9.4       | 10.7       | +1.4       | pass     |
| intel  | street | low    | 119.9     | 119.9      | +0.0 % | 9.3       | 9.5        | +0.2       | pass     |
| intel  | street | medium | 119.9     | 119.8      | -0.1 % | 9.2       | 11.8       | +2.6       | **fail** |
| intel  | street | high   | 119.8     | 114.2      | -4.7 % | 8.9       | 13.6       | +4.7       | **fail** |
| intel  | street | ultra  | 110.7     | 105.7      | -4.6 % | 9.5       | 13.7       | +4.2       | **fail** |
| nvidia | plaza  | low    | 119.9     | 119.9      | +0.0 % | 9.2       | 9.6        | +0.5       | pass     |
| nvidia | plaza  | medium | 119.9     | 119.9      | +0.0 % | 9.3       | 10.9       | +1.6       | **fail** |
| nvidia | plaza  | high   | 119.9     | 119.8      | -0.1 % | 9.3       | 10.4       | +1.1       | pass     |
| nvidia | plaza  | ultra  | 119.9     | 119.9      | +0.0 % | 9.1       | 10.4       | +1.3       | pass     |
| nvidia | mall   | low    | 119.9     | 119.9      | +0.0 % | 9.2       | 9.6        | +0.4       | pass     |
| nvidia | mall   | medium | 119.9     | 119.9      | +0.0 % | 9.2       | 9.8        | +0.6       | pass     |
| nvidia | mall   | high   | 119.9     | 119.8      | -0.0 % | 9.2       | 10.7       | +1.4       | pass     |
| nvidia | mall   | ultra  | 119.9     | 119.9      | +0.0 % | 9.3       | 11.0       | +1.7       | **fail** |
| nvidia | mall1  | low    | 119.8     | 119.9      | +0.0 % | 9.2       | 9.6        | +0.3       | pass     |
| nvidia | mall1  | medium | 119.9     | 119.7      | -0.1 % | 9.2       | 9.7        | +0.5       | pass     |
| nvidia | mall1  | high   | 119.9     | 119.9      | +0.1 % | 9.3       | 10.4       | +1.1       | pass     |
| nvidia | mall1  | ultra  | 119.9     | 119.9      | +0.0 % | 9.2       | 10.6       | +1.4       | pass     |
| nvidia | house  | low    | 119.9     | 119.8      | -0.0 % | 9.2       | 10.7       | +1.5       | **fail** |
| nvidia | house  | medium | 119.9     | 119.9      | +0.0 % | 9.2       | 10.3       | +1.1       | pass     |
| nvidia | house  | high   | 119.9     | 119.9      | +0.0 % | 9.3       | 10.5       | +1.2       | pass     |
| nvidia | house  | ultra  | 119.9     | 119.9      | -0.0 % | 9.2       | 10.2       | +0.9       | pass     |
| nvidia | street | low    | 119.9     | 119.9      | +0.0 % | 9.2       | 9.6        | +0.4       | pass     |
| nvidia | street | medium | 119.8     | 119.9      | +0.0 % | 9.3       | 10.0       | +0.7       | pass     |
| nvidia | street | high   | 119.9     | 119.9      | +0.0 % | 9.3       | 10.2       | +0.9       | pass     |
| nvidia | street | ultra  | 119.9     | 119.9      | +0.0 % | 9.2       | 9.8        | +0.6       | pass     |

## With the cap of 30 fps, as the game runs

Three rounds for High and Ultra on Intel, two for the rest.

| Card   | Scene  | Tier   | WebGL fps | WebGPU fps | Change | WebGL p95 | WebGPU p95 | Change, ms | Limit    |
| ------ | ------ | ------ | --------- | ---------- | ------ | --------- | ---------- | ---------- | -------- |
| intel  | plaza  | high   | 33.8      | 33.7       | -0.3 % | 38.6      | 41.4       | +2.8       | **fail** |
| intel  | plaza  | ultra  | 33.8      | 33.8       | -0.1 % | 37.6      | 42.3       | +4.7       | **fail** |
| intel  | mall   | high   | 33.4      | 33.6       | +0.4 % | 37.4      | 38.7       | +1.3       | pass     |
| intel  | mall   | ultra  | 33.4      | 33.5       | +0.1 % | 39.7      | 42.2       | +2.5       | **fail** |
| intel  | mall1  | high   | 33.3      | 33.8       | +1.3 % | 36.9      | 37.5       | +0.7       | pass     |
| intel  | mall1  | ultra  | 33.6      | 33.7       | +0.1 % | 39.5      | 40.0       | +0.4       | pass     |
| intel  | house  | high   | 33.8      | 33.6       | -0.4 % | 35.5      | 37.1       | +1.6       | **fail** |
| intel  | house  | ultra  | 33.5      | 33.8       | +0.7 % | 35.4      | 36.8       | +1.4       | pass     |
| intel  | street | high   | 33.8      | 33.8       | -0.0 % | 35.6      | 37.0       | +1.4       | pass     |
| intel  | street | ultra  | 33.4      | 33.8       | +1.0 % | 35.7      | 36.8       | +1.1       | pass     |
| intel  | plaza  | low    | 33.4      | 33.6       | +0.7 % | 37.7      | 36.2       | -1.4       | pass     |
| intel  | plaza  | medium | 33.4      | 33.4       | -0.1 % | 37.2      | 39.8       | +2.6       | **fail** |
| intel  | mall   | low    | 33.8      | 33.7       | -0.3 % | 36.3      | 37.2       | +0.9       | pass     |
| intel  | mall   | medium | 33.1      | 33.3       | +0.5 % | 36.7      | 38.0       | +1.3       | pass     |
| intel  | mall1  | low    | 32.8      | 33.8       | +3.2 % | 36.3      | 36.9       | +0.5       | pass     |
| intel  | mall1  | medium | 31.6      | 33.3       | +5.2 % | 36.3      | 37.6       | +1.4       | pass     |
| intel  | house  | low    | 32.6      | 33.4       | +2.5 % | 35.2      | 35.3       | +0.1       | pass     |
| intel  | house  | medium | 33.3      | 33.7       | +1.4 % | 35.6      | 36.7       | +1.1       | pass     |
| intel  | street | low    | 33.2      | 33.7       | +1.4 % | 35.3      | 36.2       | +0.9       | pass     |
| intel  | street | medium | 33.5      | 33.7       | +0.5 % | 35.6      | 36.6       | +1.0       | pass     |
| nvidia | plaza  | low    | 33.6      | 33.4       | -0.5 % | 38.2      | 43.7       | +5.5       | **fail** |
| nvidia | plaza  | medium | 33.5      | 33.4       | -0.0 % | 37.6      | 41.7       | +4.2       | **fail** |
| nvidia | plaza  | high   | 33.5      | 33.5       | +0.0 % | 37.7      | 41.6       | +3.9       | **fail** |
| nvidia | plaza  | ultra  | 33.6      | 33.7       | +0.4 % | 37.3      | 39.8       | +2.6       | **fail** |
| nvidia | mall   | low    | 33.0      | 33.8       | +2.3 % | 36.4      | 41.5       | +5.2       | **fail** |
| nvidia | mall   | medium | 33.9      | 33.7       | -0.8 % | 36.6      | 37.4       | +0.8       | pass     |
| nvidia | mall   | high   | 33.7      | 33.6       | -0.4 % | 36.7      | 38.9       | +2.2       | **fail** |
| nvidia | mall   | ultra  | 33.5      | 33.5       | +0.0 % | 39.3      | 40.2       | +0.9       | pass     |
| nvidia | mall1  | low    | 32.9      | 33.6       | +2.2 % | 36.6      | 42.8       | +6.2       | **fail** |
| nvidia | mall1  | medium | 33.6      | 33.4       | -0.7 % | 36.8      | 38.7       | +1.9       | **fail** |
| nvidia | mall1  | high   | 33.6      | 33.5       | -0.3 % | 36.9      | 39.7       | +2.8       | **fail** |
| nvidia | mall1  | ultra  | 33.4      | 33.5       | +0.3 % | 39.3      | 42.7       | +3.3       | **fail** |
| nvidia | house  | low    | 32.5      | 31.5       | -3.1 % | 35.3      | 36.7       | +1.4       | pass     |
| nvidia | house  | medium | 33.7      | 33.6       | -0.3 % | 35.7      | 37.8       | +2.1       | **fail** |
| nvidia | house  | high   | 33.4      | 33.5       | +0.2 % | 35.7      | 38.3       | +2.6       | **fail** |
| nvidia | house  | ultra  | 33.3      | 33.6       | +0.9 % | 35.8      | 38.5       | +2.7       | **fail** |
| nvidia | street | low    | 32.5      | 33.5       | +3.3 % | 35.8      | 37.1       | +1.3       | pass     |
| nvidia | street | medium | 33.7      | 33.7       | +0.2 % | 36.2      | 40.0       | +3.8       | **fail** |
| nvidia | street | high   | 33.6      | 33.9       | +0.7 % | 36.3      | 40.3       | +4.0       | **fail** |
| nvidia | street | ultra  | 33.7      | 33.8       | +0.5 % | 36.3      | 37.7       | +1.3       | pass     |

## A home with the shower running, a group with dresses and the edit mode

Without the cap, three rounds. The shower and the dresses are pages of the developer probes.

| Card   | Scene   | Tier  | WebGL fps | WebGPU fps | Change | WebGL p95 | WebGPU p95 | Change, ms | Limit    |
| ------ | ------- | ----- | --------- | ---------- | ------ | --------- | ---------- | ---------- | -------- |
| intel  | edit    | high  | 119.9     | 119.9      | +0.0 % | 9.4       | 10.4       | +1.0       | pass     |
| intel  | edit    | ultra | 119.9     | 119.9      | -0.0 % | 9.4       | 10.4       | +1.0       | pass     |
| intel  | dresses | high  | 119.9     | 119.7      | -0.1 % | 9.3       | 11.4       | +2.2       | **fail** |
| intel  | dresses | ultra | 119.9     | 119.9      | +0.0 % | 9.3       | 11.0       | +1.7       | **fail** |
| nvidia | edit    | high  | 119.9     | 119.8      | -0.0 % | 9.3       | 10.2       | +0.9       | pass     |
| nvidia | edit    | ultra | 119.8     | 119.9      | +0.0 % | 9.3       | 10.4       | +1.1       | pass     |
| nvidia | dresses | high  | 119.9     | 119.9      | +0.0 % | 9.2       | 9.9        | +0.7       | pass     |
| nvidia | dresses | ultra | 119.9     | 119.9      | +0.0 % | 9.3       | 10.0       | +0.8       | pass     |
| intel  | shower  | high  | 119.8     | 119.7      | -0.1 % | 9.2       | 9.8        | +0.6       | pass     |
| intel  | shower  | ultra | 119.8     | 119.7      | -0.1 % | 9.1       | 9.1        | -0.0       | pass     |
| nvidia | shower  | high  | 119.2     | 119.7      | +0.5 % | 9.2       | 9.5        | +0.3       | pass     |
| nvidia | shower  | ultra | 118.8     | 119.0      | +0.2 % | 9.4       | 9.7        | +0.3       | pass     |

## WebGL before and after

WebGL is what most players keep, so the same engine was compared between `main` (987a4bf) and the final code, without the cap. Nothing got
slower. The p95 of WebGL jumps between two values from round to round, also on `main` (plaza in High: 14 to 24 ms), so the better p95 of the
mall is not a proven gain.

| Card   | Scene | Tier  | Rounds | `main` fps | Branch fps | `main` p95 | Branch p95 | Change, ms |
| ------ | ----- | ----- | ------ | ---------- | ---------- | ---------- | ---------- | ---------- |
| intel  | plaza | low   | 3      | 119.9      | 119.9      | 9.1        | 9.3        | +0.1       |
| intel  | plaza | high  | 9      | 72.9       | 72.9       | 23.5       | 23.3       | -0.2       |
| intel  | plaza | ultra | 3      | 67.1       | 67.1       | 26.0       | 25.8       | -0.2       |
| intel  | mall  | low   | 3      | 119.9      | 119.9      | 9.3        | 9.4        | +0.0       |
| intel  | mall  | high  | 3      | 65.5       | 65.4       | 25.9       | 15.6       | -10.3      |
| intel  | mall  | ultra | 3      | 54.3       | 54.4       | 35.5       | 20.9       | -14.7      |
| intel  | house | low   | 3      | 119.8      | 119.8      | 9.2        | 9.3        | +0.1       |
| intel  | house | high  | 2      | 119.9      | 119.9      | 9.3        | 9.3        | -0.0       |
| intel  | house | ultra | 2      | 119.9      | 119.8      | 9.2        | 9.3        | +0.1       |
| nvidia | plaza | low   | 1      | 119.9      | 119.9      | 9.2        | 9.2        | -0.1       |
| nvidia | plaza | high  | 1      | 119.9      | 119.9      | 9.1        | 9.1        | -0.0       |
| nvidia | plaza | ultra | 1      | 119.9      | 119.9      | 9.3        | 9.2        | -0.1       |
| nvidia | mall  | low   | 1      | 119.8      | 119.8      | 9.2        | 9.2        | +0.0       |
| nvidia | mall  | high  | 1      | 119.9      | 119.9      | 9.2        | 9.3        | +0.1       |
| nvidia | mall  | ultra | 1      | 119.9      | 119.9      | 9.2        | 9.2        | +0.0       |
| nvidia | house | low   | 1      | 119.8      | 119.8      | 9.2        | 9.1        | -0.1       |
| nvidia | house | high  | 1      | 119.9      | 119.9      | 9.3        | 9.3        | -0.0       |
| nvidia | house | ultra | 1      | 119.9      | 119.9      | 9.2        | 9.3        | +0.0       |

## Time until play

High, plaza, median of three. The reload has the cache.

| Card   | Engine | First visit | Reload |
| ------ | ------ | ----------- | ------ |
| intel  | WebGL  | 4.5 s       | 3.7 s  |
| intel  | WebGPU | 5.5 s       | 5.2 s  |
| nvidia | WebGL  | 4.2 s       | 3.7 s  |
| nvidia | WebGPU | 5.9 s       | 6.1 s  |

In the first 30 seconds no frame took 100 ms, except in the third round of WebGPU on NVIDIA: 2 on the first visit and 17 on the reload,
the longest of 258 ms. WebGL had none. The cause was not found.

## Memory

High. The heap after the collection of garbage, in MB, by changes of map:

| Engine                | Start | 5   | 10  | 20  | 40  |
| --------------------- | ----- | --- | --- | --- | --- |
| WebGL                 | 43    | 72  | 73  | 75  | 76  |
| WebGPU before the fix | 48    | 81  | 88  | 101 | 124 |
| WebGPU                | 48    | 78  | 80  | 82  | 84  |

three kept the record and the buffers of everything that was ever drawn. `webgpu/forgetRemoved.ts` lets go of what left the scene.

## Stability

- Fifteen minutes through all the maps with WebGPU (High, Intel): 42 changes of map, no error of the card or the page. Before the memory fix.
  After it, 40 changes on NVIDIA without an error.
- In real Chrome, each case ended with the right engine and the game playable: no WebGPU, no adapter, a software adapter, an adapter and a
  device that take too long, a device that is refused, the process of the card killed while playing (twice: the next visit uses WebGL), a tab
  that dies (twice: the same), and the engine changed five times in Settings without loading the page again.
- Those sessions had no room server. With a stand-in for the socket of the room in the page, four changes of the engine kept the same
  connection open, without a notice, and Settings stayed open.

## The same picture

Pairs of captures of the same frozen moment, WebGL beside WebGPU, each looked at. The veil of TASK-094 is in every picture where it
belongs, and no WebGPU page had an error of the card.

- **Maps** in [Low](screenshots/maps-low.webp), [High](screenshots/maps-high.webp) and [Ultra](screenshots/maps-ultra.webp): the plaza, both
  floors of the mall, the home and the street. They differ in what moves: a car, the water and the people.
- **Bath**, 156 pairs: 13 moments of getting in and out from four sides, in [Low](screenshots/bath-low.webp),
  [High](screenshots/bath-high.webp) and [Ultra](screenshots/bath-ultra.webp).
- **The other actions**, two sides each in the three tiers: [shower](screenshots/action-shower.webp) (Low has its own run, not in the
  picture), [toilet](screenshots/action-peeseat.webp), [wardrobe](screenshots/action-dress.webp), [cooking](screenshots/action-cook.webp),
  [serving](screenshots/action-serve.webp), [putting food away](screenshots/action-store.webp), [sink](screenshots/action-sink.webp) (Low
  apart too), [dishwasher](screenshots/action-dishw.webp), [assembly](screenshots/action-build.webp) and [bed](screenshots/action-bed.webp).
  No pair has more than 1.8 % of its pixels clearly different.
- **Settings** on [desktop](screenshots/settings-desktop.webp) and [mobile](screenshots/settings-mobile.webp), in both languages and with each
  choice of engine. Nothing is cut or overlaps.

The actions, except the bath, were captured with the final code; the maps and the bath before the fixes of the independent review, which do
not touch what is drawn.

## Files

The samples are in `bench/`, one line for each: `open` (without the cap), `cap`, `extra` and `main-against-branch`, where `webgl` is `main`
and `webgpu` the branch, both drawing with WebGL. The scripts that took them were temporary and are not in the repository.

## Not checked

- Two cards of the same maker and family (two AMD cards, for example) look like one to the page. Automatic then skips the test of the card,
  and if the dedicated one cannot show its picture the player ends in WebGL 2.
- Phones, Safari, Windows, macOS and AMD cards.
- Firefox with this version. An earlier version of the WebGPU path was checked there.
