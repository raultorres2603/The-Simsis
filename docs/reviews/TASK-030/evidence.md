# TASK-030 — Verification Evidence

> **Task:** TASK-030 — account session from email links, and branded mail
> **Branch:** `feature/task-030-account-session-email`
> **Base:** `main` at `c127f61`
> **Window:** 2026-12-11, one Supabase CLI stack plus host Vite and game-server; everything stopped afterwards.

## Environment

| Item         | Value                                          |
| ------------ | ---------------------------------------------- |
| Supabase CLI | `3.6.0`, runtime `podman`, stack `d4aee214`    |
| Web          | Vite dev server on `http://localhost:5173/`    |
| Game server  | Wrangler dev on `http://127.0.0.1:8788/health` |
| Supabase API | `http://127.0.0.1:22470`                       |
| Mailpit      | `http://127.0.0.1:25445`                       |
| Mail sender  | `"The Simsis" <admin@email.com>`               |

`origin/main` at this base does not carry TASK-029's `pnpm local:up` or the Compose VITE passthrough
(PR #17 is still open), so the window used the path main supports: `supabase start --runtime podman
--eager`, `pnpm supabase:env`, Vite dev, and the host game-server. No Compose stack and no second
Supabase stack ran.

## Item 1 — session from the confirmation link

Root cause confirmed: `signUp` redirects to `http://localhost:5173/`, GoTrue appends
`#access_token=...&refresh_token=...&type=signup`, and the client had `detectSessionInUrl: false`.
The app discarded the fragment, left `the-simsis-auth` empty, and the panel stayed on the forms.

Fix: `apps/web/src/auth/authRedirect.ts` parses the implicit-flow fragment once, calls
`setSession` on the existing client, and strips path/query-preserving `history.replaceState` before
the async exchange, so tokens never linger. Failure hashes (`#error=...`, `error_code`) set the
localized `account.error.authLink` message (es/en) instead of a silent form.
`startAuthSession` consumes the redirect before the stored-session read, and a later StrictMode
no-hash pass preserves the error instead of clearing it. No second auth client, no auto-confirm, no
server verification change.

Window result (`evidence/t030-window.log`):

```
SIGNUP check-email=PASS
CONFIRM url-has-token=PASS
CONFIRM url-has-error=PASS
CONFIRM session-stored=PASS
CONFIRM panel-email=PASS
CONFIRM panel-signout=PASS
CONFIRM panel-no-tabs=PASS
RELOAD keeps-session=PASS
SIGNOUT forms-return=PASS
SIGNOUT storage-cleared=PASS
BROKEN url-cleared=PASS
BROKEN localized-message=PASS
BROKEN no-crash=PASS
UNCAUGHT total=0
```

Screenshots: `evidence/app-signed-in.png` (email plus Sign Out, no tabs) and
`evidence/app-broken-link.png` (localized "El enlace no es válido o ha caducado. Solicita uno
nuevo." with the fragment gone). Re-using the already-used confirmation link produced the error
redirect; the app did not crash.

## Item 2 — branded confirmation and recovery mail

Added `supabase/templates/confirmation.html` and `supabase/templates/recovery.html`, wired through
`auth.email.template.confirmation` and `.recovery` in `supabase/config.jsonc` with Spanish subjects.
Both are table-based, inline CSS only, no external fonts or images, 600px card that fits 375px, with
the cream/navy/coral/gold/sky palette, the "The Simsis / Plaza central" wordmark, a real CTA and a
plain link fallback, and the ignore-this-mail footer. `local_smtp.sender_name` is `The Simsis`; the
sender address is unchanged.

Finding during the window: GoTrue renders `{{ .RecoveryURL }}` as an empty string. The recovery
template now uses `{{ .ConfirmationURL }}`, which is the variable GoTrue populates for recovery
links; this was rechecked after restarting only the Auth container. No variable placeholders remain
in either delivered mail.

```
MAIL subject="Confirma tu cuenta en The Simsis"
MAIL from={"Name":"The Simsis","Address":"admin@email.com"}
MAIL confirmation-link=PASS
MAIL redirect_to=http://localhost:5173/
MAIL branded=PASS
MAIL inline-only=PASS
MAIL url-variable-rendered=PASS
MAIL 375px-horizontal-overflow=PASS
RECOVERY subject="Restablece tu contraseña de The Simsis"
RECOVERY branded=PASS
```

Recovery recheck (`evidence/t030-recovery-check.log`):

```
RECOVERY2 link-count=2
RECOVERY2 link-has-token=PASS
RECOVERY2 variables-rendered=PASS
RECOVERY2 branded=PASS
RECOVERY2 375px-overflow=PASS
```

Mail screenshots: `evidence/email-600.png`, `evidence/email-375.png`, `evidence/recovery-600.png`,
`evidence/recovery-375.png`.

## Guard — template content paths

`scripts/check-docs.mjs` now fails when an active `content_path` in `supabase/config.jsonc` is
absolute, has a URL scheme, or points at a missing file. Commented examples are ignored.

Negative then restored (`evidence/t030-guard-negative.log`, `evidence/t030-guard-restored.log`):

```
supabase/config.jsonc:278: email template content_path "./supabase/templates/missing-confirmation.html" points at a missing file
NEG=1
docs:check: OK (129 docs, 954 internal links, 27 external links skipped, 0 warnings)
RESTORED=0
```

## Verification gates

| Check                    | Exit | Result                                            |
| ------------------------ | ---- | ------------------------------------------------- |
| `pnpm check` (offline)   | 0    | format, docs, lint, typecheck, tests, build green |
| `pnpm docs:check`        | 0    | 130 docs, 954 internal links, 0 warnings          |
| Web tests                | 0    | 353 tests in 33 files (8 new auth-redirect tests) |
| Game-server tests        | 0    | 27 tests in 4 files                               |
| Validation / game-config | 0    | 21 / 81 tests                                     |

## Known limitations

- Only the implicit-flow fragment is consumed. The app does not request PKCE (`flowType: 'pkce'`)
  and no `?code=` exchange exists; enabling PKCE later would need a separate handler.
- Recovery was verified as a branded, working link; the window did not complete a password update
  because the app has no reset-password screen yet. The same consumer would accept the recovery
  session.
- Two confirmed test accounts remain in the stopped CLI stack's local database; they have no
  profile or character rows.
- No push to main, no PR, no merge, no branch deletion; Lead opens the PR.

## Teardown

`evidence/t030-teardown.txt`: zero podman containers, zero Vite/Wrangler/workerd/Playwright
processes, ports 5173/8788/22470 free, and the `the-simsis-db-data` volume preserved. Vite,
Wrangler, the Auth container restart and the CLI stack were all stopped after the window.
