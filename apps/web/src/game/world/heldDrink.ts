import { DRINK_HOLD_MS, translate, type DrinkId } from '@the-simsis/game-config';
import { useGameStore } from '../../state/useGameStore';
import { useWorldStore } from '../../state/useWorldStore';

let timer: ReturnType<typeof setTimeout> | null = null;

/** The local avatar holds a served drink for a while, then finishes it. Client-only. */
export function holdDrink(drink: DrinkId): void {
  clearHeldDrink();
  useWorldStore.getState().setHeldDrink(drink);
  timer = setTimeout(() => {
    timer = null;
    finishDrink();
  }, DRINK_HOLD_MS);
}

/** Drops the drink without a message (map change, sign-out). */
export function clearHeldDrink(): void {
  if (timer) clearTimeout(timer);
  timer = null;
  useWorldStore.getState().setHeldDrink(null);
}

/** Drinks it now: the cup empties and a short toast confirms it. */
export function finishDrink(): void {
  const drink = useWorldStore.getState().heldDrink;
  if (!drink) return;
  if (timer) clearTimeout(timer);
  timer = null;
  useWorldStore.getState().setHeldDrink(null);
  const { locale, showToast } = useGameStore.getState();
  showToast(
    translate(locale, 'cafe.finished', { drink: translate(locale, `cafe.drink.${drink}`) }),
  );
}
