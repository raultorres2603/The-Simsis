import type { FabricId } from './clothFile';

/** TASK-096: how a cloth behaves, in physical units, so each quality can have its own steps. */
export interface Fabric {
  /** kg/m². */
  readonly weight: number;
  /** N/m a strip one metre wide needs to stretch to twice its length. */
  readonly stretch: number;
  /** The same across the threads, where cloth gives more. */
  readonly shear: number;
  /** N·m: what resists a fold. */
  readonly bending: number;
  /** Against skin and seats, 0..1. */
  readonly friction: number;
  /** Share of the speed the air takes each second. */
  readonly drag: number;
}

export const FABRICS: Readonly<Record<FabricId, Fabric>> = {
  cotton: { weight: 0.18, stretch: 900, shear: 90, bending: 4e-5, friction: 0.35, drag: 2.6 },
  denim: { weight: 0.42, stretch: 2600, shear: 420, bending: 5e-4, friction: 0.5, drag: 1.8 },
  silk: { weight: 0.08, stretch: 600, shear: 30, bending: 6e-6, friction: 0.15, drag: 3.6 },
  wool: { weight: 0.36, stretch: 1300, shear: 220, bending: 2.5e-4, friction: 0.55, drag: 2 },
  knit: { weight: 0.28, stretch: 260, shear: 60, bending: 5e-5, friction: 0.5, drag: 2.6 },
};
