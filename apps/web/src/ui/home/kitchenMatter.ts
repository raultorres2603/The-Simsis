import {
  dishOnWorktop,
  hasGoneOff,
  type CookingView,
  type KitchenDish,
  type KitchenView,
} from '../../home/homeKitchen';

/** The one thing of the kitchen to show, the most urgent first (TASK-087). */
export type KitchenMatter =
  | { readonly kind: 'cooking'; readonly cooking: CookingView }
  | { readonly kind: 'dish'; readonly dish: KitchenDish }
  | { readonly kind: 'plates'; readonly plateId: string; readonly count: number };

/** `isBusy`: the character has the hands full, so what waits on the worktop or in the sink can wait. */
export function kitchenMatter(kitchen: KitchenView | null, isBusy: boolean): KitchenMatter | null {
  if (!kitchen) return null;
  const { cooking, plates } = kitchen;
  if (cooking) return { kind: 'cooking', cooking };
  if (isBusy) return null;
  const dish = dishOnWorktop(kitchen);
  if (dish && !hasGoneOff(dish)) return { kind: 'dish', dish };
  const [plate] = plates;
  return plate ? { kind: 'plates', plateId: plate.id, count: plates.length } : null;
}
