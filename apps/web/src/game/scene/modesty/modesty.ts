import type { Equipment } from '@the-simsis/game-config';
import type { BodySex } from '../../makehuman/wornCatalog';
import type { BodyPart } from '../../makehuman/wornLooks';

/** What a character has taken off (TASK-091). */
export interface Modesty {
  readonly bare: ReadonlySet<BodyPart>;
  /** Of who stands at a toilet with the trousers on. */
  readonly isFlyOpen: boolean;
}

/** What nobody sees of a body. The groin is the pelvis of who still has the trousers on. */
export type IntimateZone = 'pelvis' | 'groin' | 'chest';

const without = (...bare: BodyPart[]): Modesty => ({ bare: new Set(bare), isFlyOpen: false });

/** Each state is one object, so a character is only dressed again when it changes. */
export const MODESTY = {
  dressed: without(),
  flyOpen: { ...without(), isFlyOpen: true },
  trousersDown: without('bottom'),
  barefoot: without('shoes'),
  topless: without('shoes', 'top'),
  naked: without('shoes', 'top', 'bottom'),
} as const satisfies Record<string, Modesty>;

/**
 * What the veil covers (TASK-094). It follows from what is off, so nothing can be bare without it. `hasOnePiece`:
 * a dress or a suit comes off whole with the top, and stays on without it.
 */
export function veiledZones(
  { bare, isFlyOpen }: Modesty,
  sex: BodySex,
  hasOnePiece: boolean,
): readonly IntimateZone[] {
  const isTopless = bare.has('top');
  const zones: IntimateZone[] = [];
  if (hasOnePiece ? isTopless : bare.has('bottom')) zones.push('pelvis');
  else if (isFlyOpen) zones.push('groin');
  if (isTopless && sex === 'female') zones.push('chest');
  return zones;
}

const NOTHING: ReadonlySet<BodyPart> = new Set();
export const bareOf = (state: Modesty | undefined): ReadonlySet<BodyPart> => state?.bare ?? NOTHING;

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
