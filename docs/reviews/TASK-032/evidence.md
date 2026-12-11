# TASK-032 - Verification Evidence

> **Task:** TASK-032 - Character Creator Window
> **Branch:** `feature/task-032-character-creator`
> **Base:** `main` at `975e437`
> **Window:** 2026-12-11, one `pnpm local:up` stack (Supabase CLI + Compose), stopped afterwards.
> **Head under test:** the commit that contains this file.

## Environment

| Item        | Value                                                              |
| ----------- | ------------------------------------------------------------------ |
| Start path  | `pnpm local:up`, then a `web` rebuild and `pnpm local:down`        |
| Web         | `http://localhost:5173/` (Vite dev server in Compose)              |
| Auth / REST | Supabase CLI stack, publishable values only                        |
| Mail        | Mailpit at `http://127.0.0.1:32220/`                               |
| Browser     | Playwright Chromium 1255, headless, SwiftShader software rendering |
| Viewports   | desktop 1440 x 900, mobile 390 x 844                               |
| Data safety | Test accounts only; no real user data or provider credentials      |

## What the window proved

### Guest creator

1. Opening the panel shows the draft equal to the store and both footer buttons disabled.
2. Desktop preview measures 58.0 percent of the layout width; the panel content does not scroll while
   the controls column scrolls independently (901 px content in a 613 px viewport).
3. Changing the model, skin, top, bottom and name updates the 3D preview immediately. The store and
   `the-simsis-preferences` stay byte-identical during all draft edits.
4. The dark stage toggle is written to `the-simsis-avatar-stage` only, survives a reload, and does not
   touch game preferences or account data.
5. Discard closes the panel and leaves the store and preferences unchanged.
6. Save applies the trimmed name and the full appearance through the existing setters, closes, writes
   guest preferences for a guest, and reopens with the saved values and disabled footer.
7. The X button and Escape both discard a dirty draft and leave the store unchanged.
8. Mobile 390 x 844 keeps a sticky 303.8 px preview above the controls, with no horizontal overflow.
9. `prefers-reduced-motion: reduce` is detected; the preview holds a still idle frame.
10. Exactly one preview canvas is mounted while the panel is open; it is disposed on close. The plaza
    canvas remains mounted but its render loop is paused by `GameCanvas` while the creator is open.

### Signed-in account

1. Sign-up delivered the branded confirmation mail (subject "Confirma tu cuenta en The Simsis", sender
   "The Simsis"), the confirmation link consumed the token fragment, and the account panel showed the
   signed-in email.
2. A signed-in draft stayed local until Save; the guest preferences key remained byte-identical.
3. Save applied "Cuenta Creadora", Kate and the mustard top locally.
4. A second, separate browser profile signed in with the same account and restored "Cuenta Creadora",
   Kate and the mustard top into both the store and the creator draft. Its own guest values did not
   leak into the account state.

### Performance

Measured with a 2 s `requestAnimationFrame` sample in headless SwiftShader, so the absolute numbers
are software-renderer numbers, not a hardware frame-rate claim:

| Viewport   | Plaza closed | Creator open |
| ---------- | ------------ | ------------ |
| 1440 x 900 | 0.6 fps      | 16.1 fps     |
| 390 x 844  | 3.6 fps      | 32.6 fps     |

The creator is faster than the software-rendered plaza at the same viewport because the plaza loop is
paused while the modal is open. The closed-plaza numbers are dominated by SwiftShader and are not
comparable to a real GPU; the relevant check is that no second plaza loop runs during the modal.

## Preview decision

The preview uses the real 3D GLB runtime (`CharacterModel`) in a dedicated R3F canvas with studio
lights, a contact shadow, a narrow orbit and idle animation. This matches the plaza's skin, hair,
top, bottom and shoe tint exactly and was stable across the whole window. The 2D `AvatarStage` is kept
only as the loading and no-WebGL/error fallback, themed to the selected stage. No fallback choice was
needed for instability or weight.

## Evidence

### Logs

- Guest window checks: [guest-window.log](evidence/guest-window.log)
- Guest machine-readable result: [guest-result.json](evidence/guest-result.json)
- Signed-in window checks: [account-window.log](evidence/account-window.log)
- Signed-in machine-readable result: [account-result.json](evidence/account-result.json)
- Full gate output: [check.log](evidence/check.log)

Every check in both windows printed `PASS`; both result files have an empty `failures` array. The
account log and result redact the synthetic test email as `t032-creator-<timestamp>@example.com`. No
token, key, password, JWT or service-role value appears in the committed evidence.

### Screenshots

Desktop 1440, light stage, opening state:

![Desktop light](evidence/desktop-1440-light.png)

Desktop 1440, dark stage:

![Desktop dark](evidence/desktop-1440-dark.png)

Desktop 1440, live draft changed to Kate with a caramel skin and mustard top, store untouched:

![Desktop changed](evidence/desktop-1440-light-changed.png)

Desktop 1440, saved guest values reopened with the footer disabled:

![Desktop saved](evidence/desktop-1440-saved.png)

Desktop 1440, plaza after Save and close (render loop resumed):

![Desktop after close](evidence/desktop-1440-after-close.png)

Second browser profile, signed-in account restored:

![Desktop account restored](evidence/desktop-1440-account-restored.png)

Mobile 390 x 844, sticky preview above the scrolling controls:

![Mobile](evidence/mobile-390.png)

## Gates

| Command           | Result                                              | Evidence                        |
| ----------------- | --------------------------------------------------- | ------------------------------- |
| `pnpm check`      | exit 0: format, docs, lint, typecheck, tests, build | [check.log](evidence/check.log) |
| `pnpm docs:check` | 137 docs, 979 internal links, 0 warnings            | [check.log](evidence/check.log) |
| Web tests         | 382 passed                                          | [check.log](evidence/check.log) |
| Game server       | 29 passed                                           | [check.log](evidence/check.log) |
| Validation        | 21 passed                                           | [check.log](evidence/check.log) |
| Game config       | 81 passed                                           | [check.log](evidence/check.log) |

Focused unit tests added in `avatarDraft.test.ts` and `avatarStudioPreference.test.ts` cover draft
isolation, dirty detection, name validation, save payload, stage persistence, invalid values and
blocked storage.

## Teardown

`pnpm local:down` stopped the Supabase CLI stack and the Compose app stack. The named volume
`the-simsis-db-data` was kept. After teardown: 0 containers, 0 Vite/Wrangler/workerd/Playwright/Chromium
processes, and ports 5173, 8787, 8788, 5432, 28282 and 32220 free.

- [teardown.log](evidence/teardown.log)

## Reviewer follow-up: duplicate PATCH pair

Reviewer observed two identical PATCH pairs about 7 seconds apart for one Save in 2 of 4 runs. The
cause is the observed character key: `gameChanged` baselines it when an edit arrives, but a flush
that writes a value the subscription did not observe (for example after a missed notification or a
programmatic flush) left the baseline on the older value. The next unrelated store change, such as a
toast appearing or hiding, then looked like a new character and armed a second save.

`AccountPersistence.flushOnce` now captures the exact local snapshot used to build the payload and,
after both writes succeed, sets `lastObserved` from that snapshot. It is not a later re-read, so an
edit that lands mid-flush already set `dirty` and the while-loop saves it next.

Regression tests in `apps/web/src/account/accountPersistence.test.ts`:

- `does not re-save after an unrelated store change follows a completed save`
- `re-baselines after a flush that saved a value the subscription did not observe`
- `saves a genuine edit after a completed save exactly once`

The middle test fails on the previous code with `expected 1 call, got 2` and passes after the fix.

## Limitations

- Headless SwiftShader cannot report production GPU frame time. The window proves that one preview
  scene renders and the plaza loop pauses; it does not claim a hardware FPS target.
- The window used the local Supabase CLI stack and Mailpit, not hosted auth or custom SMTP.
- The stage preference is intentionally a per-browser UI preference and does not sync to the account.
- The creator does not expose a locale control; Save forwards the locale captured at open through
  `setLocale` so account persistence keeps receiving it.
- No PR, merge, `main` push or branch deletion was performed.

## Related sources

- [TASK-032 task record](../../tasks/TASK-032.md)
- [Character selection contract](../../specs/TASK-003-character-selection.md)
- [Account persistence contract](../../specs/TASK-028-supabase-auth-persistence.md)
- [Current avatar panel documentation](../../game/hud.md)
