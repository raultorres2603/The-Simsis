# TASK-035 evidence

`scripts/check-auth-gate.mjs` drives headed hardware Chromium against the dev stack
(`--ozone-platform=x11`; renderer `ANGLE (NVIDIA GeForce RTX 5070 Laptop GPU, OpenGL 4.5.0)`) and
records DOM timings, WebSocket/network requests, console errors and screenshots.

Result: **auth gate check passed** (exit 0). Raw data is `auth-gate.json`.

| Check           | Evidence                                                                    |
| --------------- | --------------------------------------------------------------------------- |
| Fresh visitor   | `login-gate` at 531 ms, `hudAt: null`, 0 requests to 8788, no guest copy    |
| Valid session   | `loginAt: null` (no flash), `bootAt: 508 ms`, `hudAt: 6.33 s`, token sent   |
| Expired session | login at 602 ms, “Tu sesión ha caducado”, 0 game sockets, `hudAt: null`     |
| Sign-up         | real Supabase confirmation notice, no fake success                          |
| Sign-in         | `/rest/v1/profiles`, `/characters`, `/wallets`; coins `2000`; token offered |
| 375 px          | panel 343 px, overflow 0, targets below 44 px: 0                            |
| 390 px          | panel 358 px, overflow 0, targets below 44 px: 0                            |
| 1024 px         | panel 420 px, overflow 0, targets below 44 px: 0                            |
| 1440 px         | panel 420 px, overflow 0, targets below 44 px: 0                            |
| Reduced motion  | `matchMedia` true, panel animation `none`, canvas `blur(14px)`              |

## No anonymous connection

`auth-gate.json` records every `Network.webSocketCreated` and every `WebSocket` constructor:

- Fresh phase: one Vite HMR socket only (`vite-hmr`); `gameRequests` is empty.
- Expired phase: `sockets.fromAudit` is empty and `hudAt` is null.
- Valid/sign-in phases: `ws://localhost:8788/rooms/plaza:001` offers
  `['access-token', '<redacted>']`.
- No phase contains a game socket without the token protocol.

Assets do preload behind the login screen because the blurred moving plaza has to render. The
reviewer counted 147 asset requests on a fresh visit; the committed JSON records 312 total requests
across dev modules and assets. Those requests warm the cache and make sign-in entry faster. None is
a game-server request or a guest join: the `8788` count is zero.

## Screenshots

- `login-desktop-1440.png` — dark glass panel over the live blurred plaza.
- `login-mobile-390.png` — 390 px layout.
- `login-reduced-motion-390.png` — reduced-motion static backdrop.
- `boot-loading-1440.png` — real preload progress for a valid stored session.
- `plaza-signed-in-1440.png` — post-login plaza.

## Gates

`pnpm check` exit 0 and `pnpm docs:check` exit 0 with 143 docs, 1004 internal links and 0 warnings.
Test totals: web 41 files/421 tests, game-config 8/81, game-server 4/29, validation 1/21; all passed.
`pnpm-check.log` is the exact output.
