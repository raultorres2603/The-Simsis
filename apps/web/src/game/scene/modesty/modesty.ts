import type { Equipment } from '@the-simsis/game-config';
import type { BodyPart } from '../../makehuman/wornLooks';

/** What a character has taken off, and what of the body is behind the mosaic meanwhile (TASK-091). */
export interface Modesty {
  readonly bare: ReadonlySet<BodyPart>;
  readonly mosaic: MosaicArea | null;
}

/**
 * What is covered of who stands at a toilet, of who sits on one, of who washes, and of who lies in a bathtub, where
 * the water and the foam do the rest.
 */
export type MosaicArea = 'groin' | 'hips' | 'body' | 'chest';

const modesty = (mosaic: MosaicArea | null, ...bare: BodyPart[]): Modesty => ({
  bare: new Set(bare),
  mosaic,
});

/** Each state is one object, so a character is only dressed again when it changes. */
export const MODESTY = {
  dressed: modesty(null),
  groin: modesty('groin'),
  hips: modesty('hips'),
  trousersDown: modesty('hips', 'bottom'),
  barefoot: modesty(null, 'shoes'),
  /** Before the first thing goes, and after the last one is on. */
  barefootHidden: modesty('body', 'shoes'),
  topless: modesty('body', 'shoes', 'top'),
  naked: modesty('body', 'shoes', 'top', 'bottom'),
  inWater: modesty('chest', 'shoes', 'top', 'bottom'),
} as const satisfies Record<string, Modesty>;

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
