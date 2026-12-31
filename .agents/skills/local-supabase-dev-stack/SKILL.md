---
name: local-supabase-dev-stack
description: Provision and verify a local Supabase stack on Podman that mirrors
  production auth, database and RLS, with env generated from live endpoints,
  Mailpit auth-email templates, redacted evidence and wallet/account hydration
  that does not trigger duplicate saves. Use when adding local auth or
  persistence before hosted Supabase exists, or when validating a Supabase
  migration, confirmation and recovery email flow, and URL-hash session handling
  end to end. Also use whenever a task runs `pnpm local:up` or `supabase start`,
  to remove its stack at the end.
---

# Local Supabase dev stack

A task that only starts the stack to test something needs just the next section.

## Teardown at the end of a task

The CLI keeps one stack, with its own database, per checkout folder **and git branch**. `pnpm local:down` only stops it, so a
stack that is not destroyed stays on disk after its branch is gone. Do this on success and on failure, **before switching
branch or removing the worktree**:

1. Before starting, run `supabase stack list` from the repository and note whether the branch already has a stack.
2. When the checks are finished, get the full ID of the stack of this folder and branch:

   ```sh
   supabase stack list --output-format json | jq -r --arg root "$(git rev-parse --show-toplevel)" --arg ref "$(git symbolic-ref HEAD)" \
     '.stacks[] | select(.project_root == $root and .branch_context == $ref) | .id'
   ```

3. Run `npx pnpm local:down`, then `supabase stack destroy --stack <full id> --yes`. This deletes that local database for good.
4. Verify: `supabase stack list` no longer shows the ID, `podman ps -a` shows none of its containers, and
   `pgrep -af __supabase_stack_host__` shows no host process for it. That process starts the containers again, so removing
   them with `podman rm` is not enough.

Destroy without asking only the stack that this task created. Keep the stack of `main`, one that existed before the task, and
those of other branches or worktrees, unless the owner asks. If the owner still needs the stack to test, leave it and report
its ID and the destroy command.

## Procedure

1. **Ground the task in the repo.** Read README, AGENTS/CLAUDE, technical docs, existing migrations, env templates, scripts, CI and secret-scanning config. Confirm that local Supabase must use the same migration, RLS and client code as hosted Supabase; only URLs and keys may differ. Check git status and create a dedicated branch. Do not include app code in the stack branch unless the task explicitly covers wiring.

2. **Set up CLI and runtime.** Check `supabase --version`, `podman --version`, architecture and SELinux status. Run `supabase init` only if the project has no Supabase config. Start with `supabase start --runtime podman`. If rootless Podman cannot reach its socket, switch to the CLI native runtime and record the deviation; do not install Docker only to satisfy the runtime. Confirm every service is ready from live status, not from start output alone.

   Pitfall: healthy services do not prove auth works; always continue to the end-to-end auth proof.

3. **Make secrets impossible to commit.** Track only `.env.example` with blank placeholders. Keep real local values in ignored `.env.local` or `.env.*`, and verify both root and Supabase ignore rules cover them. Never commit service-role keys, secret keys or the database password. Redact demo anon/publishable keys and the DB password from evidence before the first commit, because a public repository scanner inspects commit history and flags key-shaped values even when they are localhost-only.

4. **Start and capture live endpoints.** Run `supabase start --runtime podman`, then `supabase status --output-format json`. Read the API/REST/auth, database, Studio and Mailpit endpoints plus the publishable/anon key from that JSON. Generate app env from status on every start or through a script; never hardcode ports, because they change each start and stale env points the app at a dead port. Build the JWKS URL from the API URL plus `/auth/v1/.well-known/jwks.json` where the app verifies tokens. Use Mailpit for local confirmation and recovery mail: open its UI on the port printed by the start command, or resolve the host-published port mapped to internal 8025 with `podman ps --format '{{.Names}} {{.Ports}}' | grep mail`; local mail never reaches a real inbox, so confirm and reset only from that UI.

   When editing auth email templates, use `{{ .ConfirmationURL }}` for recovery because GoTrue renders `{{ .RecoveryURL }}` empty. After template edits, restart only the Auth container, then verify in Mailpit that both confirmation and recovery links carry the token and that no `{{ }}` remains. Keep the mail inline-CSS only and check it at 375px for horizontal overflow.

   Pitfall: a port can be reallocated on the next start even when it looks stable, so a generator log alone is weak proof. Prove the generator by poisoning: overwrite every generated env file with a deliberately wrong port, rerun the generator with the stack up, and confirm each file now carries the live port. A log-only claim does not show that stale values were corrected.

5. **Apply and inspect the schema.** With the stack running, run `supabase db reset` to recreate the database from migrations. Confirm the migration ledger row, tables, RLS enabled, expected policy names and counts, update triggers and `auth.uid()` type. Inspect grants through psql against the status-provided database endpoint.

   Confirm anon's grants match the documented contract; if the contract says no access, verify zero table grants. Confirm authenticated has at least the documented select/insert/update. Supabase default grants may also leave delete/truncate/references/trigger; RLS can still block rows, but this is a contract gap. If docs promise an exact privilege set, add a revoke migration now and retest. Apply the revoke SQL twice to prove it is idempotent and the grant matrix is unchanged.

   Pitfall: do not claim grants match docs from migration SQL alone; Supabase defaults are live on new tables.

6. **Prove auth and isolation end to end.** Create two throwaway users through the auth sign-up endpoint. Open Mailpit, fetch the latest confirmation message, follow its link, then sign in with a password. If the app handles the confirmation redirect, open the link in a browser and confirm the app reads the session tokens from the URL hash once and clears the hash; ignoring the hash drops the session and leaves the sign-in form visible while the user is actually authenticated. As user A, insert a profile and character; read them back. As user B, attempt to read, update and delete A's rows; assert empty results or zero rows. As anon, attempt a protected read; assert 401/403. Also test deletes per role: the owner's profile delete must be refused and a cross-user delete must remove nothing.

   Pitfall: a cross-user delete that returns 204 or 200 does not mean it succeeded. PostgREST answers a raw `DELETE` with 204 and the same request with `Prefer: return=representation` with 200 and `[]`; both mean zero rows. Re-read the row afterwards and assert it still exists, because the status code alone cannot distinguish a blocked delete from a removed row.

   Then prove that wallet and account hydration does not arm saves. When loading persisted balances or account state into the game store, apply it inside the same `applying` guard as the character/account load, or re-baseline the last-observed snapshot afterwards; a selector-less store subscription otherwise treats the hydration as a character edit and sends an identical save on every sign-in and reload. Add a unit test whose wallet apply actually mutates the watched store, because a no-op mock never exercises the subscription. Prove it live after sign-up and after sign-in: watch the network for 20 seconds with no user input, then reload while signed in; assert zero character PATCHes and the expected balance.

   Put all of this in `scripts/verify-local-supabase.sh`, print PASS/FAIL per check and exit nonzero on failure. Do not treat health checks as sufficient evidence.

7. **Verify lifecycle and persistence.** Run `supabase stop` and confirm zero stack containers remain with `podman ps -a`. Start again, rerun the env generator, and confirm the same stack identity, preserved data, refreshed env and a fresh password sign-in. Run the verify script again. Capture commands and outputs as evidence with secrets redacted.

   Pitfall: `supabase db reset` destroys throwaway users; recreate test users and never use real accounts.

   Pitfall: every `supabase start` leaves a new unattached Postgres volume in Podman, and they pile up by the hundreds (tens of GB) because nothing removes them. After stopping local stacks, check `podman volume ls -q | wc -l` and `podman system df`, then run `podman volume prune -f`; it only removes volumes no container uses, so a running stack keeps its data. Newer CLIs keep one stack per git branch: `supabase stack list` shows them, and `supabase stack prune` removes only stacks whose project folder is gone, so the stack of this task is destroyed as in [Teardown](#teardown-at-the-end-of-a-task) and stacks of other branches only with the owner's approval, since they hold that branch's local database. Before pruning, tell the owner the count and size, and get approval for the prune.

8. **Document the runbook.** Add or update docs for start/stop, dynamic env generation, Mailpit confirmation and recovery templates, URL-hash session handling, the recovery template variable choice and Auth-only restart, test-user creation, verify script, wallet/account hydration save guard, JWKS/token verification, runtime fallback, known grant deviation and local-to-hosted switch. State that production uses hosted Supabase with the same migrations and RLS, and only URLs and keys change. Update review dates. Link the runbook and verify script from developer docs.

9. **Run the repo gates.** Run format check, docs link check, lint, typecheck, tests, build and asset verification. Use the repo-pinned package manager; do not let `npx` fetch a different version. Because task runners can replay cache, rerun the cached steps with the force flag and confirm a fresh exit. Run checks in a clean worktree when the shared tree has unrelated untracked files. Keep the commit limited to Supabase config, scripts, docs and evidence.

10. **Scrub history before publishing.** Before pushing, search the branch for auth-token prefixes, publishable/secret key prefixes, the DB password and known demo values. Redact evidence to `<redacted>` while keeping endpoints, ports, pass lines and counts. If values are already in commits, create a local backup branch, rewrite only your commits, verify the diff, then force-push with `--force-with-lease`; do not push the backup. Scanners inspect history, not only the tip.

11. **Open and gate the PR.** Include scope, evidence, runbook and known deviations. Wait for secret scan, quality gates and container build to pass. If the secret scan fails, return to step 10. Merge only after all checks are green and the user approves. Do not deploy to production as part of this task.

## Result and checks

The user wants a local stack that behaves like production for auth and persistence: real sign-up, Mailpit confirmation, password sign-in, saved rows, cross-user isolation, generated env instead of hardcoded ports, persistent per-account balances that hydrate without triggering character saves, no production cost, no app code in the stack change, and evidence safe for a public repository.

Check:

- `supabase status` shows readiness and all services healthy.
- A clean `supabase db reset` applies migrations and the ledger row exists.
- Tables, RLS, policies, triggers and grants are inspected live, including the default-grant caveat and a double apply of the revoke.
- The verify script prints all PASS and exits 0; independent manual checks show B cannot read, update or delete A's rows and anon is refused.
- A blocked cross-user delete is proven by re-reading the row, not by the 204/200 status alone.
- Wallet/account hydration uses the shared applying guard or re-baselines the snapshot; the unit test's wallet apply mutates the watched store, and a 20-second idle watch plus a reload produce zero character PATCHes with the expected balance.
- Mailpit is opened from the live published port; following the confirmation link leaves the app authenticated, with the URL-hash tokens consumed once, the hash cleared and no sign-in form on reload.
- Both auth emails render with tokens in their links, no leftover `{{ }}`, inline CSS only, and no horizontal overflow at 375px; recovery uses the populated template variable.
- `supabase stop` leaves no stack containers; restart preserves data and allows a fresh sign-in.
- At the end of the task its own stack is destroyed, and the stack of `main` and those of other branches are untouched.
- After stopping, unattached Podman volumes are pruned (with approval) and the volume count and disk use are reported before and after.
- App env is generated from status and survives a restart without editing ports: poisoning every generated file with a wrong port and rerunning refreshes all of them.
- Branch grep is clean of tokens, key prefixes and DB password; evidence is redacted; `.env.local` is ignored.
- Format, docs, lint, typecheck, tests and build pass with repo-pinned tooling, including a forced uncached run.
- PR checks are green; no app code is included and `main` is untouched.
- Docs match observed behavior and the final report states evidence paths, deviations and whether planning and independent review were used.
