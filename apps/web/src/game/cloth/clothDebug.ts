import type { ClothPart } from './clothPart';
import type { FabricId } from './clothFile';

/** TASK-096: what the character probe may change and see. The game never writes here. */
export const clothDebug: {
  /** Every character moves its clothes, whatever they cost: to look at many garments at once. */
  isUnlimited: boolean;
  /** One fabric for all the garments. */
  fabric: FabricId | null;
  /** The parts that are being simulated, for each garment that is worn. Only in development. */
  readonly worn: Set<{ readonly shownParts: readonly ClothPart[] }>;
} = { isUnlimited: false, fabric: null, worn: new Set() };
