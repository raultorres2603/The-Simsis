# TASK-035 — Remove Guest Play, Add Session Gate and Live Blurred Login

## Status

in progress — implementation, browser checks and evidence are complete on
`feature/task-034-preload-auth-gate`; PR and merge remain with Lead.

## Goal

Make an account mandatory for gameplay. A fresh or expired visitor sees a real login/register screen
over the live plaza; a valid stored session enters directly with only the loading screen. The client
never opens an anonymous game socket.

## Scope

- Remove guest UI and the anonymous fallback from `authProtocol`/`roomClient`.
- Boot state machine: load stored session, then `loading` → (`login` or `plaza`).
- Live three.js plaza behind a cheap CSS-blurred scrim on the login view.
- Sign in, sign up, password recovery, language switch, labelled fields, 44 px targets and visible
  focus at 375/390/1024/1440.
- Reduced motion: static blurred backdrop and no panel animation.
- Keep first-sign-in adoption of the local character values.
- Unit tests for fresh/valid/expired/revoked/signed-out and the removed guest path; browser evidence.

## Out of scope

- Schema, wallet, RLS, migration, OAuth, MFA or account deletion.
- A separate login route, a second renderer, or a server-rendered login page.
- Streaming other players during login.

## Boot state machine

`bootViewFor({ ready, authStatus })` is the single source of truth:

| State                      | View      |
| -------------------------- | --------- |
| Session still being read   | `loading` |
| Signed in, world not ready | `loading` |
| Signed in, world ready     | `plaza`   |
| Signed out (fresh/expired) | `login`   |
| Pending sign-in/up         | `login`   |

A signed-out visitor gets the login panel as soon as the stored session resolves (~0.53 s in the
browser check) while the world keeps preloading behind it. A valid stored session never mounts the
login panel; it goes from the loading screen straight to the plaza.

An expired or revoked stored session resolves to `signed-out` with `account.error.sessionExpired`
and shows the notice on the gate. A session that disappears while connected (`authProtocol` returns
`expire`) also returns to the gate; there is no `guest` decision and no tokenless socket.

## Login screen

- One glass panel over the existing plaza canvas; the canvas is blurred with
  `filter: blur(14px) saturate(1.05)` and a scrim. No second WebGL renderer.
- Sign-in and sign-up tabs, email/password fields, show-password, forgot-password using
  `resetPasswordForEmail`, and an ES/EN switch.
- Every control is a real button/input with a label; feedback uses `role="alert"` or `role="status"`.
- The panel fits 375/390/1024/1440 with no horizontal overflow and every target ≥44 px.
- `prefers-reduced-motion: reduce` disables panel animation/transitions and the camera drift; the
  backdrop is a static blurred frame.
- No bundled credentials, no fake login and no local shortcut.

## Guest-path removal

- `useAuthStore` starts in `booting`; `setGuest` is gone.
- `authProtocol` returns only `refresh | expire | schedule`; a tokenless pre-open close expires.
- `roomClient` disconnects on sign-out, expires to the gate without a token, and never reconnects
  anonymously.
- `AccountPanel` no longer shows a guest hint; signed-out copy points at the gate.
- Local `the-simsis-preferences` values remain as the first-sign-in adoption source and are not
  deleted.

## Browser evidence

`scripts/check-auth-gate.mjs` drives headed hardware Chromium (`--ozone-platform=x11`, RTX 5070) and
writes `docs/reviews/TASK-035/auth-gate.json` plus screenshots:

| Check                   | Result                                                               |
| ----------------------- | -------------------------------------------------------------------- |
| Fresh visitor           | login at 531 ms, no HUD, 0 game requests, no guest copy              |
| Valid stored session    | no login paint (`loginAt: null`), plaza at 6.33 s, token offered     |
| Expired stored session  | login at 602 ms with “Tu sesión ha caducado”, 0 game sockets, no HUD |
| Sign-up                 | real confirmation notice from the local Supabase stack               |
| Sign-in                 | profile, character and wallet requests; 2000 coins rendered          |
| 375 / 390 / 1024 / 1440 | 0 horizontal overflow, 0 targets below 44 px                         |
| Reduced motion          | panel animation `none`, canvas `blur(14px)` and no transition        |
| Renderer                | `ANGLE (NVIDIA GeForce RTX 5070 Laptop GPU, OpenGL 4.5.0)`           |

Screenshots: `login-desktop-1440.png`, `login-mobile-390.png`,
`login-reduced-motion-390.png`, `boot-loading-1440.png`, `plaza-signed-in-1440.png`.

The request/WebSocket log in `auth-gate.json` is the proof: fresh and expired phases contain zero
game-server URLs or sockets, and the signed-in phase offers the `access-token` subprotocol.

## Tests

- `bootView.test.ts`: fresh, valid, valid-booting, expired, revoked, signed-out, pending, unresolved.
- `authProtocol.test.ts`: refresh once, expire without token, ordinary reconnect after a successful
  refresh and an opened socket.
- `authSession.test.ts`: expired stored session reports the notice; no stored session is plain
  signed-out.
- `authActions.test.ts`: sign-in/up/out and password recovery; never touches the guest preferences key.
- `useAuthStore.test.ts`: starts booting; reset returns to booting.
- Map generic boot covered by `docs/tasks/TASK-034.md`.

## Documentation impact

- Updated: `docs/technical/architecture.md`, `docs/technical/persistence.md`, `docs/tasks/TASK-034.md`,
  this record.
- Evidence: `docs/reviews/TASK-035/`.
