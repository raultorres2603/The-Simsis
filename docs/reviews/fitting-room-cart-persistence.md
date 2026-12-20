# Fitting-room cart persistence verification

## Scope and review

Self-review against `docs/specs/fitting-room-cart-preview-persistence.md`; this is not an independent
review. The change restores carted previews after temporary try-ons, preserves owned-item equip
precedence, and prevents a delayed equip response from erasing a newer selection. No network
contract, database schema, or stored-data format changed.

## Evidence

- `apps/web/src/shop/fittingRoom.test.ts`: 31 tests passed, including same-shop cart restoration,
  one-piece conflicts, cart removal, and owned-equipment precedence.
- A temporary automated Chromium component fixture reproduced the pending-equip race before the
  fix. On the fix, at 1440 × 900 and 390 × 844, it verified that preview, cart and checkout
  controls wait while a simulated RPC is pending, that exit remains available, and that success
  and failure release the controls without changing the cart. The fixture was removed afterward;
  it is not a permanent regression test.
- Two disposable local accounts, authenticated against the real local Supabase stack, exercised
  the actual fitting-room component in headless Chromium at 1440 × 900 and 390 × 844. Both runs
  added a top and trousers, tried and deselected a one-piece, equipped an owned top, paid the cart,
  and read the resulting wallet, ownership and equipment from the database. The component was
  mounted directly in a temporary test page; this did not walk through the game world to the shop.
- `bash scripts/verify-local-supabase.sh`: passed real local signup, confirmation, ownership,
  purchase, idempotency, equipment, RLS and refusal checks.
- `podman compose --profile test run --rm smoke`: passed web and health endpoints, room join and
  multiplayer interaction probes. The local stack was stopped and existing local env files restored.
- `node scripts/verify-assets.mjs`: passed.
- `TURBO_FORCE=true pnpm check`: one run failed the existing 120 × 80 mall pathfinding p95 timing
  test (5.796 ms against 5 ms); its isolated rerun and a subsequent complete forced run passed.
  A later run failed the existing 60 × 40 grid p95 timing test (5.471 ms against 5 ms); its
  isolated rerun and the final complete forced run passed. Neither timing test was suppressed or
  modified.

## Visual inspection

The agent viewed the rendered pending-equip state in headless Chromium at 1440 × 900
([desktop](fitting-room-cart-persistence/desktop-pending.webp)) and 390 × 844
([mobile](fitting-room-cart-persistence/mobile-pending.webp)). A temporary fixture mounted the
actual component, used a simulated delayed equip RPC and loaded the real character assets. The
pending label and cart remained legible in these two captures; no overlap was observed in the
changed controls.

**Existing visual issue:** the lower edge of one shoe is clipped by the studio at both sizes in
these captures. The same clipping appears in the comparison with the `origin/main` version of
`FittingRoom` ([desktop](fitting-room-cart-persistence/desktop-baseline.webp),
[mobile](fitting-room-cart-persistence/mobile-baseline.webp)); other modules in that temporary
comparison were from this branch. `CharacterStudio` and its camera were not changed in this PR.
The clipping is not resolved here and should not be represented as a clean visual result.

## Limitations

The pending-equip race fixture used a simulated delayed RPC and was not committed. The real-account
browser check used local Supabase, not a hosted service; it mounted the component directly rather
than walking into a shop. Other visual states, character models and viewport sizes were not visually
inspected in this pass. No independent review was performed.
