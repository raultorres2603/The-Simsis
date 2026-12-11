# TASK-028 Slice D — server-side token verification evidence

> **Status:** implemented (token verification; C2 character persistence remains)
> **Branch:** `feature/task-028-server-auth`, cut from `feature/task-028-auth-ui` at `d7c3c9e`
> **Date:** 2026-12-11
> **Scope:** local Supabase stack only. No hosted project, deploy, push, merge, or cost.

## What was built

- `apps/game-server/src/auth/verifySupabaseToken.ts`: platform-neutral verifier using WebCrypto only.
  Parses the JWT, requires `RS256` or `ES256`, caches the JWKS in module scope with a TTL from
  `cache-control`, refetches once on an unknown `kid`, imports the matching RSA or EC key, verifies
  the signature, then enforces `exp`, `iss = ${SUPABASE_URL}/auth/v1`, `aud: authenticated`, and a
  non-empty `sub`. Failure reasons are distinct: `malformed`, `expired`, `issuer`, `audience`,
  `unknown-kid`, `signature`, `jwks-unavailable`.
- `apps/game-server/src/auth/socketAuth.ts`: reads the optional `['access-token', <jwt>]` WebSocket
  subprotocol, returns the guest path when no marker is offered, rejects a marker without a token or
  any verification failure, and degrades to guest with a one-time log when `SUPABASE_URL` is unset.
- `apps/game-server/src/index.ts`: authorization runs before the Durable Object; a rejected token is
  `401` before any WebSocket is accepted. The router strips any client-supplied internal header and
  sets it only from the verified token `sub`, so the room never trusts a client value.
- `apps/game-server/src/rooms/attachment.ts` + `PlazaRoom.ts`: the socket attachment gains `authUid`;
  `playerId` stays the per-socket random UUID. The `101` echoes only the `access-token` marker.
  `AUTH_DEBUG=1` prints one local line with the room, `authUid`, and `playerId`, never the token.
- `apps/web/src/net/authProtocol.ts` + `roomClient.ts`: offers the current access token as a
  subprotocol, retries once after a silent `refreshSession`, falls back to guest with the localized
  `account.error.sessionExpired` notice, and reconnects on sign-in/sign-out. The guest path and wire
  protocol are unchanged.
- `apps/game-server` gains `vitest` as a dev dependency (already used repo-wide; no runtime
  dependency) and a `test` script.

No secret is used or shipped: the server reads only `SUPABASE_URL` and fetches the public JWKS. No
service-role key, JWT secret, or database credential is added to the game server.

JWKS caching is fail-open only inside the cached TTL: with a warm cache the verifier still accepts a
validly signed token while the stack is down (the signature is checked against the cached keys),
while the cold path fails closed with `401`.

## Offline tests

`pnpm --filter @the-simsis/game-server test` exit 0, 27 tests in 4 files:

- Valid RS256, expired, wrong issuer, wrong audience, bad signature, unknown `kid` (refetch once),
  key rotation after refetch, malformed (three shapes, no fetch), JWKS cache reuse, unreachable JWKS,
  valid ES256, bad ES256 signature.
- Subprotocol parsing, guest with no token, other subprotocol as guest, marker without token,
  malformed/expired/valid admission, unset `SUPABASE_URL` degradation.
- Attachment records `authUid` for a verified account and omits it for a guest.
- `roomHeaders` strips a client-supplied auth uid on the guest path, overwrites it with the verified
  uid on the authenticated path, and leaves unrelated headers untouched.

`pnpm --filter @the-simsis/web test` exit 0, 345 tests in 32 files, including the token subprotocol
and one-refresh-then-guest decision table.

## Live run

Environment: Supabase CLI `3.6.0`, Podman, dynamic ports, `pnpm supabase:env` applied, Wrangler dev
on `8788`, Vite on `5180` (5173 was occupied by another worktree). `AUTH_DEBUG=1` only in the
gitignored `.dev.vars`.

| Step                                 | Result                                                           |
| ------------------------------------ | ---------------------------------------------------------------- |
| Sign in through the HUD panel        | PASS, `[auth] authenticated join uid=<sub>` logged               |
| Second tab, same account             | PASS, same `uid`, distinct `playerId` (`98bde9e2…`, `852335c6…`) |
| Sign out → room reconnect            | PASS, new `101` with no auth log; guest join, panel notice shown |
| Guest room join                      | PASS, unchanged, no token offered                                |
| Raw spoof: uid header, no token      | 101 guest, no auth log, attacker uid absent from the room        |
| Disallowed origin with a valid token | `403`, origin check still independent of auth                    |

HTTP upgrade matrix against the running Worker (`curl`, exact output in `curl-matrix.txt`):

```text
guest=101
valid=101
malformed=401
tampered-signature=401
marker-without-token=401
disallowed-origin=403
```

Files in this directory: `curl-matrix.txt`, `server-auth.log` (verified joins and boundary
responses), `spoof-retest.txt` (before/after header spoof), `signed-in-panel.png`.

## Deviation from the spec

The spec's §4.5.1 assumed RS256. The local CLI 3.6.0 GoTrue instance signs access tokens with
**ES256** (EC P-256) and publishes an `ES256`/`EC` JWKS key. A verifier that accepted only RS256
would reject every real local token, so the verifier accepts `ES256` and `RS256`, choosing the key
type from the token header and matching `kid`/`kty` in the JWKS. The RS256 refusal matrix is still
covered by unit tests; the live round trip proves ES256. This is recorded in the spec's §13 and in
`docs/technical/persistence.md`.

The subprotocol echo worked in `workerd`; the pre-authorized query-parameter fallback was not used.

## Not done

- C2 character/profile persistence, debounced saves, and guest migration (separate slice).
- A live expired-token round trip: the local stack mints one-hour tokens and the signing key is not
  available to forge one. `expired` is covered by the verifier matrix and the client fallback
  decision by unit tests. A tampered persisted session was dropped by the SDK before the room
  connected, which is also fail-safe but does not exercise the refresh branch live.
- Container smoke (`podman compose … smoke`) was not rerun; `scripts/container-smoke.mjs` and the
  Compose path were untouched, and the guest join was proven directly.
