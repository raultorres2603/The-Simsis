# TASK-092 — Evidence

Run on 2026-12-29 on this computer (Fedora, Node 24.24.0, Podman, Supabase CLI 3.8.0, Wrangler 4.171.0). **Nothing was deployed** in these
checks. The first release came later: last section.

## What was run

| Check                                                             | Result                                                                                                                                                                                                      |
| ----------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Lint, types, format of the tracked files                          | Passed                                                                                                                                                                                                      |
| `pnpm test`                                                       | 2,047 tests passed (web 1,438, game-config 398, game server 174, validation 37)                                                                                                                             |
| `pnpm test:release`                                               | 40 passed. Providers in memory                                                                                                                                                                              |
| Tests of the hooks, scan and skills                               | 29 passed                                                                                                                                                                                                   |
| `node scripts/verify-assets.mjs`                                  | All checks passed                                                                                                                                                                                           |
| `pnpm security:scan`                                              | No vulnerable package, no secret, 0 findings of Semgrep                                                                                                                                                     |
| `actionlint` 1.7.12 and `zizmor` 1.33.1                           | Read below                                                                                                                                                                                                  |
| `podman compose` cold start and smoke                             | Passed; both `/health` answer `development`                                                                                                                                                                 |
| `verify-local-supabase.sh`                                        | 81 checks passed: registration, confirmation by mail, RLS and permissions                                                                                                                                   |
| `rehearsal.mjs` with the production bundle                        | 15 checks passed: versions, refused origins and tokens, files, cache, accounts, persistence, RLS, movement, chat and needs                                                                                  |
| Two bundles of the same commit                                    | The same manifest                                                                                                                                                                                           |
| Permission check, seven mistakes in transactions that were undone | Names each one: a view, a column that can be written, a column that `anon` reads, a service function and a new function open to players, a table without RLS and a policy for `anon`. `ok` before and after |
| Backup, encryption, decryption, restoration                       | Same accounts, profiles, furniture, coins and history of migrations in a new local stack, and its permissions pass                                                                                          |
| Production bundle in a browser, 1236 × 931                        | The entry screen and the plaza behind it look right; 243 requests, all 200; no error in the console. No visual change was made                                                                              |
| Environment `production` from a branch                            | GitHub refused it: "not allowed to deploy to production". The rule works with `deployment: false`, and `queue: max` is accepted                                                                             |

`actionlint` only complains about `queue`, which its version does not know, and about an unused variable that was there before. `zizmor` asks for the
new `$/` form of local actions and warns about writing in `GITHUB_PATH`; the path is fixed, so it stays.

Reads of the real GitHub API were tried with the client of the pipeline: ancestry, CI of a commit, records, and a release and a tag that do not exist.

## What the restoration found

The first restoration left every table open to everybody: a new project grants its tables to `anon`, and a dump only says what was granted.
`restore-backup.sh` closes that first and does not end well unless the permission check says `ok`.

## What CI found

The first run on the pull request failed: the Supabase CLI writes another shape of JSON when an AI agent runs it, so the permission check only worked on
this computer. The mode is now fixed in both scripts, and they were run again without the variables of the agent.

## Independent review

A reviewer with fresh context and read-only access read the files, not the diff, and ran nothing. No blocker; seven major and eleven minor findings. All were fixed
except one that needed no change of code. The ones that mattered:

- Cloudflare can refuse to restore a Worker after its secret was uploaded again. The restoration is now forced and tries every part.
- The eleventh backup would have failed, because the first one was the default branch.
- A second run forgot what a first one that died had changed.
- The web deployment that was recorded could be the previous one.
- The permission check and the search for destructive SQL had holes.

The fixes were tested by the author and were not reviewed again.

## What was not tried

- The credentials and their scopes, `supabase link` and `db push` against a hosted project, the uploads of Wrangler, the restoration of real versions,
  the push of a backup to GitHub, and the pooler from a runner. They need the accounts.
- Brevo, its DNS records and the arrival of mail.
- A complete run of `release.yml` and `rollback.yml`. GitHub accepts the files; their jobs have never run.
- How many players fit in the free plans, and how long players are disconnected during a release.

## First release: `v0.1.0`, 2026-12-29

[Run 52586893853](https://github.com/raultorres2603/The-Simsis/actions/runs/52586893853), commit `092c62b`.

- **First attempt: failed.** The 30 migrations, both Workers and the web were deployed. Accounts, persistence, permissions, movement and chat passed. Three
  checks failed: one answer 500 instead of 403 from the game server, a 522 in `/favicon.svg` and a connection that failed. There was no earlier release
  to restore, so it said so and opened issue 90.
- **Cause.** The addresses were new and the network of Cloudflare was not ready. Cloudflare counted no error in the game server, and minutes later 145
  repeated checks had none. The pipeline only waited for the versions.
- **Second attempt, same commit: passed**, with its 15 checks, and it was recorded as healthy.
- **In a browser**, 1366 × 768 and 390 × 844: the entry screen looks right, 250 files with 200 and no error in the console. Nobody signed in by hand.
- **Fix.** The checks also ask again after a 5xx, for one minute each. An answer that lets somebody in is never asked again.
