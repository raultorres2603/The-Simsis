# TASK-031 — Verification Evidence

> **Task:** TASK-031 — Character Persistence (TASK-028 Slice C2)
> **Branch:** `feature/task-031-character-persistence`
> **Base:** `main` at `8dde968`
> **Window:** 2026-12-11, one `pnpm local:up` stack (Supabase CLI + Compose), stopped afterwards.

## Environment

| Item         | Value                                                       |
| ------------ | ----------------------------------------------------------- |
| Start path   | `pnpm local:up`, then `pnpm local:down`                     |
| Supabase API | `http://127.0.0.1:24229`                                    |
| Mailpit      | `http://127.0.0.1:27751`                                    |
| Web          | `http://localhost:5173/` (Compose web service)              |
| Browser      | headless Chromium, three separate contexts for three guests |

`local:up` initially reused a pre-existing `the-simsis-dev:local` image from before the TASK-030
merge, so the first pass ran old client code and proved nothing. The image was removed (no volume
or data touched), `local:up` rebuilt it, and the window was rerun. Every result below is from the
rebuilt image. Raw browser logs: `evidence/t031-window-a.log` and `evidence/t031-window-b.log`.

## What shipped

- `apps/web/src/account/accountPersistence.ts`: first-sign-in migration, account-wins hydrate,
  1.5 s debounced save, single-flight serialization, flush on user sign-out, localized save error.
- `apps/web/src/state/useGameStore.ts`: guest writes to `the-simsis-preferences` pause for the
  account session; sign-out resumes and rehydrates the byte-identical guest key.
- `apps/web/src/auth/authActions.ts` flushes before revoking the session; `authSession.ts` starts
  and stops the account subscription.
- Shared validation: `displayNameSchema` trims and enforces 2–20 characters;
  `normalizeAppearance` normalizes every appearance field before the DB check.
- New key `account.error.saveFailed` in Spanish and English.

## First sign-in migration (AC-06)

Profile A started with guest values `Guest Ana`, locale `en`, appearance `kate / skin 4 / top 5`.
After sign-up, Mailpit confirmation and the redirect:

```
GUEST_A name=Guest Ana lang=en
MIGRATION guest-key-identical=PASS
MIGRATION profile-status=200 character-status=200
MIGRATION name="Guest Ana" locale="en"
MIGRATION appearance={"skinTone":4,"topColor":5,"hairColor":3,"hairStyle":1,"shoeColor":2,"bottomColor":1,"characterModel":"kate"}
MIGRATION values=PASS
```

The REST read used the browser's own session against `profiles` and `characters`. The
`the-simsis-preferences` value was byte-identical before and after the migration, and it stayed
`Guest Ana` even after the account was renamed later in the session.

Screenshot: `evidence/migrated-account.png`.

## Debounced save round-trip (AC-08)

While signed in, the avatar panel changed the name to `Ana Saved` and the skin swatch, and settings
changed the locale to `es`. Both PATCHes landed within the debounce window:

```
SAVE name="Ana Saved" locale="es"
SAVE values=PASS
RELOAD name="Ana Saved" lang=es
```

Screenshot: `evidence/signed-in-save.png` (Settings shows ES selected while the top bar shows the
saved name).

## Cross-device restore and guest isolation (AC-07)

Profile B was a different browser context with guest values `Other Guest`, locale `es`, a default
`remy` appearance, and different graphics/control settings. After signing into the same account:

```
GUEST_B name=Other Guest lang=es
PROFILE_B name="Ana Saved" lang=es
PROFILE_B account-wins=PASS
PROFILE_B signout-name="Other Guest"
PROFILE_B guest-returns=PASS
```

The account name/locale won, the guest key stayed byte-identical while signed in, and signing out
returned profile B's own guest values, not account A's. The account-switch unit test covers the
same boundary in code.

Screenshot: `evidence/second-profile-restore.png`.

## Guest mode unchanged (AC-09)

Profile C had no session, changed the name through the same avatar panel, and waited past the
debounce. No `profiles` or `characters` write request left the page:

```
GUEST_C writes=0 local-name="Solo Guest Edited" auth-key=absent
GUEST_C unchanged=PASS
```

Screenshot: `evidence/guest-mode.png`.

## Failure behavior (AC stack stopped mid-session)

The Supabase CLI stack was stopped while Compose web kept running, and the signed-in A state was
reopened. Restore failed closed to local values (the guest key values), and a save attempt produced
the localized toast while the edited name stayed in the store:

```
OFFLINE restore-name="Guest Ana"
OFFLINE restore-falls-back=PASS
OFFLINE local-name="Offline Name"
OFFLINE toast="Could not save your character. Your changes are still on this device."
OFFLINE local-kept=PASS
OFFLINE localized-toast=PASS
OFFLINE no-crash=PASS
```

Screenshot: `evidence/save-failure-toast.png`.

## Debounce-on-sign-out choice

A user-initiated sign-out **flushes before** `auth.signOut`, while the access token is still valid,
so a pending edit reaches the account. An external sign-out (expired token or another tab) cannot
save, so it **drops the pending write cleanly**; the local value remains and guest values return
from the untouched key. Covered by the flush and external-drop unit tests and by the B profile
sign-out above.

## Unit and gate results

`apps/web/src/account/accountPersistence.test.ts` adds 15 tests: migration payload trimming and
defaults, invalid-name save rejection, first-sign-in rows, account-wins hydrate, missing character,
1.5 s debounce, single-flight latest value, sign-out flush, external drop, save failure toast/local
keep, restore failure fallback, account switch with no leak, guest no-write, and unknown locale.

| Check                    | Exit | Result                                            |
| ------------------------ | ---- | ------------------------------------------------- |
| `pnpm check` (offline)   | 0    | format, docs, lint, typecheck, tests, build green |
| `pnpm docs:check`        | 0    | 134 docs, 955 internal links, 0 warnings          |
| Web tests                | 0    | 368 tests in 34 files                             |
| Game-server tests        | 0    | 29 tests in 4 files                               |
| Validation / game-config | 0    | 21 / 81 tests                                     |

## Known limitations

- `pnpm local:up` does not rebuild an existing app image; a source change needs the image removed
  or `podman compose up --build`. This is the TASK-029 wrapper's current behavior and is recorded
  rather than hidden.
- The migration falls back to the shipped default name if a guest name cannot satisfy the 2–20
  rule; a normal store value always satisfies it.
- Restore failure keeps the local values already in the store; it does not retry in the background.
  A later edit attempts a save again.
- Test accounts from the window remain in the stopped local database; they contain profile and
  character rows only. No branch, PR, merge or push to `main` was performed.

## Teardown

`evidence/t031-teardown.txt`: zero running containers, zero Vite/Wrangler/workerd/Playwright
processes, ports 5173/8788/24229 free, and `the-simsis-db-data` preserved. Five stopped
`cubeclicker-*` containers belong to an unrelated, eight-day-old local project; they were not
started or touched by this task.
