# TASK-032 — Character Creator Window

## Status

in progress — implementation and the single verification window are complete on
`feature/task-032-character-creator`; reviewer result pending.

## Goal

Replace the flat avatar form with a character creator window: the actual 3D character stands in a
light or dark studio on the left, modern grouped controls sit on the right, every change previews
instantly from a local draft, and Save commits the look through the existing character persistence.

## Scope

- Split panel layout: 58/42 percent preview/controls on desktop, sticky 40 vh preview above the
  controls below 900 px.
- Live preview from the draft: the plaza GLB runtime with the same palette tint, idle animation,
  studio ground shadow, orbit-limited camera, and a light/dark stage toggle remembered in local UI
  preferences.
- Grouped controls: character and name, skin, hair, outfit, shoes; a segmented model control,
  labelled colour swatches, and Spanish/English copy.
- Sticky Save and Discard footer; X and Escape behave as Discard; both buttons disable while the
  draft equals the opening state.
- Reduced-motion still pose, a single preview canvas disposed on close, and a paused plaza loop while
  the creator is open.
- Unit tests, docs, and one browser verification window with screenshots.

## Out of scope

- Appearance schema, database, RLS, auth, or the six-index plus `characterModel` contract.
- A second appearance model, a new styling dependency, a new UI store, or any game-server change.
- Hosted deployment, PR merge, or push to `main`.

## Constraints

- Nothing reaches `useGameStore` or `the-simsis-preferences` before Save.
- Save uses the existing setters so TASK-031 account persistence saves the change.
- The 3D preview must not regress the plaza frame rate while the panel is closed.
- One local stack window; stop everything afterwards and keep the named database volume.

## Dependencies

TASK-031 character persistence, TASK-030 branded mail and session-from-email, TASK-029 local stack,
and the Remy/Kate GLB runtime with the TASK-003 appearance contract.

## Spec

- `docs/specs/TASK-003-character-selection.md` §4.1 appearance contract and §4.4 runtime.
- `docs/specs/TASK-028-supabase-auth-persistence.md` §4.4 for the signed-in save path.

## Documentation impact

- Required: yes
- Spec sections: `docs/specs/TASK-003-character-selection.md` §4.1/§4.4,
  `docs/specs/TASK-028-supabase-auth-persistence.md` §4.4
- Docs updated: `docs/game/hud.md`, `docs/game/characters.md`, `docs/game/roadmap.md`,
  `docs/technical/testing.md`, this record, `docs/reviews/TASK-032/evidence.md`
- Evidence: unit tests, `pnpm check`, `pnpm docs:check`, browser screenshots and logs under
  `docs/reviews/TASK-032/`
- Reviewer result: pending

## Implementation

- `apps/web/src/ui/panels/AvatarPanel.tsx` owns the opening snapshot and a purely local draft. Save
  builds a validated payload and calls `setPlayerName`/`updateAppearance`; Discard and both close
  paths only unmount the draft.
- `apps/web/src/ui/panels/avatarDraft.ts` holds the pure snapshot, update, dirty, validity, and save
  payload rules, covered by `avatarDraft.test.ts`.
- `apps/web/src/ui/illustrations/CharacterStudio.tsx` mounts one R3F canvas with the plaza
  `CharacterModel`, studio lights, contact shadow, and orbit-limited camera. It stops its loop while
  the document is hidden and unmounts with the panel.
- `apps/web/src/ui/illustrations/AvatarStage.tsx` remains as the no-WebGL/loading fallback and follows
  the stage theme.
- `apps/web/src/ui/illustrations/avatarStudioPreference.ts` stores the stage under
  `the-simsis-avatar-stage`; it is a local UI preference, not account data.
- `apps/web/src/game/GameCanvas.tsx` pauses the plaza render loop while the avatar panel is open, so
  only the preview scene renders during the modal.
- `apps/web/src/styles/panels.css` adds the creator dialog, split layout, segmented control, sticky
  actions, and mobile sticky preview.
- New localized keys cover group titles, stage labels, hints, the preview summary, and 31 colour
  names in Spanish and English.
- Reviewer follow-up: `AccountPersistence` re-baselines its observed character key from the exact
  snapshot it wrote after every successful save, so an unrelated store change cannot repeat an
  identical PATCH pair. Three regression tests cover the no-re-save path, the missed-notification
  flush and a genuine edit after a completed save.

## Verification

Recorded in `docs/reviews/TASK-032/evidence.md`: desktop light/dark screenshots, mobile layout,
live draft changes, discard, save, signed-in account save and restore, guard-free checks, and the
green gates.
