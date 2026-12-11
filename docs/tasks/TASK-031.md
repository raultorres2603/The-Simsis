# TASK-031 — Character Persistence (TASK-028 Slice C2)

## Status

in progress — implementation and the single verification window are complete on
`feature/task-031-character-persistence`; reviewer result pending.

## Goal

Tie a signed-in account's display name, locale and appearance to the account instead of the browser:
migrate a customized guest on first sign-in, save later changes with a debounce, restore them on
another device, and leave guest mode exactly as it was.

## Scope

- First-sign-in migration into `profiles` + `characters` from `the-simsis-preferences`, without
  deleting the guest key.
- Account-wins hydrate through the existing `setPlayerName` / `setLocale` / `updateAppearance`
  setters when rows already exist.
- Debounced (1.5 s) own-row PATCH saves while signed in, with a flush before a user-initiated
  sign-out.
- Localized save-failure toast; restore failure keeps local values; guest mode still writes nothing.
- Unit tests, docs, one browser verification window, and committed evidence.

## Out of scope

- Schema, RLS, grant, migration or auth-verification changes.
- Password reset, OAuth, MFA, presence keyed on `authUid`, account deletion.
- Shop, homes, currency, missions or any other fixture-backed data.
- Hosted deployment, PR merge, or push to `main`.

## Constraints

- `the-simsis-preferences` is never deleted and must stay byte-identical while signed in.
- Only the publishable Supabase key and the user session reach the browser; no secret key.
- Guest play degrades honestly with no session and no DB write.
- One local stack window; stop everything afterwards and keep the named database volume.

## Dependencies

TASK-028 Slices A, B, C1 and D, plus the session-from-email fix, merged on `main`; TASK-029
`pnpm local:up` is the canonical local start path.

## Spec

- `docs/specs/TASK-028-supabase-auth-persistence.md` §4.4 (Slice C2) and AC-06 through AC-09.

## Documentation impact

- Required: yes
- Spec section: `docs/specs/TASK-028-supabase-auth-persistence.md` §4.4
- Docs updated: `docs/technical/persistence.md`, `docs/technical/development.md`,
  `docs/technical/documentation.md`, `docs/game/roadmap.md`, `docs/tasks/TASK-028.md`, this record,
  `docs/reviews/TASK-031/evidence.md`
- Evidence: `pnpm check`, `pnpm docs:check`, migration/save/restore browser proofs and sanitized
  logs/screenshots under `docs/reviews/TASK-031/evidence/`
- Reviewer result: pending

## Implementation

- `apps/web/src/account/accountPersistence.ts` owns the signed-in character. It loads the account,
  migrates guest state when no profile row exists, hydrates the account when rows exist, debounces
  saves for 1.5 s, serializes one save at a time, and flushes pending work before a user sign-out.
- `apps/web/src/state/useGameStore.ts` pauses writes to `the-simsis-preferences` for the whole
  account session and rehydrates the untouched guest key on sign-out, so account values never
  overwrite guest values and account A never leaks into account B or guest state.
- `apps/web/src/auth/authActions.ts` flushes before revoking the session; `authSession.ts` starts
  and stops the account subscription with the auth bootstrap.
- New localized key `account.error.saveFailed` in Spanish and English.
- `apps/web/src/account/accountPersistence.test.ts` covers migration, account-wins, missing
  character, debounce, single-flight, sign-out flush, external drop, save failure, restore failure,
  account switch and guest no-write.

## Verification

Recorded in `docs/reviews/TASK-031/evidence.md`: guest migration, debounced save round-trip,
cross-profile restore, save-failure toast with stack stopped, guest mode with no REST writes, and
the green gates.
