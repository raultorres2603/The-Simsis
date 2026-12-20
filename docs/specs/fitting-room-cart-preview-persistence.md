# Fitting-room cart preview persistence

## Problem and goal

A temporary preview replaces carted garments in the same or incompatible slots. Deselecting it
must restore the applicable carted garments rather than silently reverting to worn equipment.

## Acceptance scenarios

- Given a carted top and trousers, when a one-piece is previewed then deselected, both carted
  garments reappear and the receipt remains unchanged.
- Given a carted item and a different temporary preview in its slot, deselecting the latter
  restores the carted item. Removing a temporary preview does not add anything to the cart.
- Unrelated preview slots remain unchanged; without an applicable cart item the worn equipment
  remains the fallback. Removing a cart item must not restore that removed item.
- Equipping an owned item displays the server-confirmed equipment rather than a carted or temporary
  preview in the same or incompatible slots, whether or not that owned item was previewed first.
  Unrelated previews and the cart remain unchanged; a failed equip does not change the preview.
- While an owned-item equip is awaiting the server, preview, cart mutation and checkout controls
  are disabled. A localized status announces the pending operation; the controls become available
  after success or failure. Exit and Escape remain available if the request stalls.
- Existing one-piece versus bottom incompatibility and one-item-per-slot cart rules remain intact.

## Design and verification

Keep preview and cart as separate in-memory state. Restore applicable cart entries when a preview
is toggled off, resolving one-piece conflicts using the existing preview rules. No database,
network, checkout, or persisted-data changes are intended. Verify with fitting-room unit tests and
`npx pnpm check`; manually check desktop and mobile if a local authenticated session is available.
Rollback by reverting this change.

## 14. Documentation impact

Update `docs/game/hud.md` to explain the cart-backed preview fallback. Record verification in
`docs/reviews/fitting-room-cart-persistence.md`. This spec records the behavior and test scope;
no architecture or deployment documentation changes are needed.
