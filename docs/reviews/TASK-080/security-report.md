# Security audit — 2026-12-24 (TASK-080)

## Summary

The database and the economy are well closed: nothing is open to visitors without an account, and no way was found to write money,
furniture, prices or somebody else's data. The weak part was the door of the rooms. **Seven findings were fixed**, one of them high.
Four are left as decisions, none of them urgent before the game is published.

Nothing had been deployed, so no player was exposed.

## Scope and method

- **Read:** both Workers, the room, the shared validation, the auth and storage code of the browser, the 23 migrations, the containers
  and the CI workflow.
- **Asked to the running database:** every grant, policy and function of the `public` schema.
- **Attacked:** a local stack with two confirmed accounts, with the same script before and after the fixes.
- **Searched:** `pnpm audit`, and secrets in the files and the history of Git.

## Fixed

| ID   | Severity | Finding                                                                                                          | Before the fix                                                  | After                                 |
| ---- | -------- | ---------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- | ------------------------------------- |
| S-01 | High     | A program without an account entered any public room, and so did everybody when the server had no `SUPABASE_URL` | Joined, and a real player read its chat                         | `401`                                 |
| S-02 | Medium   | One account could take the ten places of a room                                                                  | 10 connections in, the next player got `room-full`              | 3 in, the next player gets in         |
| S-03 | Medium   | No limit of messages, and a change of name was repeated to everybody                                             | 3,000 sent, 3,000 received by each player; 5,000 pings answered | 10 received; closed after 121 answers |
| S-04 | Medium   | An account could store an appearance of any size, on a plan of 500 MB                                            | 20 MB stored                                                    | Refused over 2 KB                     |
| S-05 | Low      | Each false token made the server ask the account service for its keys                                            | 401 requests for 200 tokens                                     | 2 requests                            |
| S-06 | Low      | A name written straight to the database could hide characters or turn text around                                | Stored; the neighbours' list shows it                           | Refused                               |
| S-07 | Low      | Three advisories of moderate severity in the command line of glTF Transform, used only to prepare models         | `pnpm audit`: 3                                                 | 0                                     |

Where: S-01 in `apps/game-server/src/auth/socketAuth.ts:42` and `index.ts:52`; S-02 in `rooms/PlazaRoom.ts:175`; S-03 in
`rooms/connections.ts:23` and `PlazaRoom.ts:409`; S-04 and S-06 in `supabase/migrations/20261228000100_bounded_player_text.sql`; S-05
in `auth/verifySupabaseToken.ts:92`; S-07 in `pnpm-workspace.yaml`.

Also corrected: the ignore file of the containers only covered the root, so `apps/game-server/.dev.vars` was copied into the local
image. It holds a public address, not a secret, and the image is never published.

A second reading of the fix of S-02 found a defect in it, corrected with a test that failed before: a room that had hibernated took its
live connections for silent ones, so a fourth window could close the other three of the same account. The attacks S-01 to S-04 and
S-06 were repeated on the corrected version, with the same results. S-05 was not repeated: its code did not change.

## Left for the owner

| ID   | Severity                       | Finding                                                                                                        | Proposal                                                                                             |
| ---- | ------------------------------ | -------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| S-08 | Low now, medium once published | The web has no Content-Security-Policy nor protection against being framed by another site                     | Set the headers when the hosting is chosen: they belong to its configuration                         |
| S-09 | Low                            | A crafted link can sign a browser into the account of whoever made it (`apps/web/src/auth/authRedirect.ts:49`) | The PKCE flow closes it, but the link of the e-mail then only works in the browser that asked for it |
| S-10 | Low                            | A connection stays open after its session ends, until it is dropped                                            | Close it when the token expires; today that would take players out of their seat each hour           |
| S-11 | Low                            | The actions of CI are pinned by version, not by commit                                                         | Pin them by commit. The workflow has no secrets and can only read                                    |

There is also no way to report or ban a player. It is not a vulnerability, but a public game needs it.

## Checked and found right

- Every table has row level security. Visitors have no rights on any of them, and players only read, but for their own profile and
  character. Prices of furniture and works cannot be read.
- Every privileged function has a fixed `search_path`; players can run seven, and each takes the account from the session.
- Purchases, works, sales and promotions check the price on the server, cannot leave a negative balance and are not charged twice.
- Tokens: signature, issuer, audience and expiry are checked, and only two algorithms are accepted.
- The home of another account cannot be entered. The identity the room trusts cannot be sent by a client.
- Messages have a maximum size and strict schemas. The room, not the browser, decides movement, seats and distances.
- The browser writes no HTML of its own, and the only secret key stays in the game server. No secret in the files or in the history.

## Not covered

- A hosted Supabase or Cloudflare project: none exists. Its settings for passwords, e-mail confirmation and request limits need their
  own review before publishing.
- Load from many accounts or many addresses at once. The limits are for each connection and each account.
- An independent review.
