import type { Equipment } from '@the-simsis/game-config';
import type { BodySex } from '../../makehuman/wornCatalog';
import { DRESSED, type BodyPart, type Undress } from '../../makehuman/wornLooks';

/**
 * What a character has taken off (TASK-091), and what they have on of the pyjama: null for who does not
 * change into it, and nothing for who will (TASK-098).
 */
export interface Modesty extends Undress {
  /** Of who stands at a toilet with the trousers on. */
  readonly isFlyOpen: boolean;
}

/** What nobody sees of a body. The groin is the pelvis of who still has the trousers on. */
export type IntimateZone = 'pelvis' | 'groin' | 'chest';

const without = (...bare: BodyPart[]): Modesty => ({
  bare: new Set(bare),
  pyjama: null,
  isFlyOpen: false,
});

/** Each state is one object, so a character is only dressed again when it changes. */
export const MODESTY = {
  dressed: without(),
  flyOpen: { ...without(), isFlyOpen: true },
  trousersDown: without('bottom'),
  barefoot: without('shoes'),
  topless: without('shoes', 'top'),
  naked: without('shoes', 'top', 'bottom'),
} as const satisfies Record<string, Modesty>;

const forBed = (off: readonly BodyPart[], ...on: BodyPart[]): Modesty => ({
  ...without(...off),
  pyjama: new Set(on),
});
const ALL = ['shoes', 'top', 'bottom'] as const;

/** The same with a pyjama at hand (TASK-098). */
export const BED_MODESTY = {
  dressed: forBed([]),
  barefoot: forBed(['shoes']),
  topless: forBed(['shoes', 'top']),
  naked: forBed(ALL),
  halfPyjama: forBed(ALL, 'bottom'),
  pyjama: forBed(ALL, 'top', 'bottom'),
} as const satisfies Record<string, Modesty>;

/** What the veil covers (TASK-094), from the parts with nothing over them (`bareParts`). */
export function veiledZones(
  bare: ReadonlySet<BodyPart>,
  isFlyOpen: boolean,
  sex: BodySex,
): readonly IntimateZone[] {
  const zones: IntimateZone[] = [];
  if (bare.has('bottom')) zones.push('pelvis');
  else if (isFlyOpen) zones.push('groin');
  if (bare.has('top') && sex === 'female') zones.push('chest');
  return zones;
}

export const undressOf = (state: Modesty | undefined): Undress => state ?? DRESSED;

/** What comes off with the clothes of the top: nobody washes with a hat, glasses or a bag. */
const WITH_TOP = ['top', 'head', 'face', 'neck', 'bag'] as const;

/** The equipment that is still on. */
export function withoutBare(equipment: Equipment, bare: ReadonlySet<BodyPart>): Equipment {
  if (bare.size === 0) return equipment;
  const left = { ...equipment };
  if (bare.has('top')) for (const slot of WITH_TOP) left[slot] = null;
  if (bare.has('bottom')) left.bottom = null;
  if (bare.has('shoes')) left.shoes = null;
  return left;
}
