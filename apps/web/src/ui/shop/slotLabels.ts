import type { CosmeticSlot, MessageKey } from '@the-simsis/game-config';

/** The name of each wardrobe slot, shared by the wardrobe and the fitting room. */
export const SLOT_LABELS: Record<CosmeticSlot, MessageKey> = {
  top: 'wardrobe.slot.top',
  bottom: 'wardrobe.slot.bottom',
  shoes: 'wardrobe.slot.shoes',
  head: 'wardrobe.slot.head',
  face: 'wardrobe.slot.face',
  bag: 'wardrobe.slot.bag',
  neck: 'wardrobe.slot.neck',
  ears: 'wardrobe.slot.ears',
  hands: 'wardrobe.slot.hands',
  hairColor: 'wardrobe.slot.hairColor',
  hairStyle: 'wardrobe.slot.hairStyle',
};
