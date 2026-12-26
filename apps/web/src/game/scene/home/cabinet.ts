import type { MallSlot, PartBuilder } from '../mall/geometryKit';

/**
 * Cabinets made of boards (TASK-084), so they can be put together one by one. Every function adds its
 * parts as steps; `StepBuilder` tells them apart.
 */

/** Thickness of a board, and of the thin one at the back. */
export const BOARD = 0.018;
const BACK = 0.008;

/** The room a cabinet takes without its front, in metres and in the frame of the piece. */
export interface Carcass {
  readonly halfX: number;
  readonly bottom: number;
  readonly top: number;
  readonly back: number;
  readonly front: number;
  readonly slot: MallSlot;
}

const depthOf = ({ back, front }: Carcass): { depth: number; z: number } => ({
  depth: front - back,
  z: (front + back) / 2,
});

/** Two steps: the left side and the right one. */
export function sides(builder: PartBuilder, carcass: Carcass, radius = 0): void {
  const { halfX, bottom, top, slot } = carcass;
  const { depth, z } = depthOf(carcass);
  for (const side of [-1, 1]) {
    builder.step();
    builder.box(
      slot,
      BOARD,
      top - bottom,
      depth,
      { x: side * (halfX - BOARD / 2), y: (top + bottom) / 2, z },
      radius,
    );
  }
}

/** One step: the thin board of the back, or a part of it. */
export function back(
  builder: PartBuilder,
  carcass: Carcass,
  part: { from?: number; to?: number; slot?: MallSlot } = {},
): void {
  const { halfX, bottom, top } = carcass;
  const { from = bottom, to = top, slot = carcass.slot } = part;
  builder.step();
  builder.box(slot, halfX * 2 - BOARD * 2, to - from, BACK, {
    y: (from + to) / 2,
    z: carcass.back + BACK / 2,
  });
}

/** A level board between the sides, or between two points across. */
export function shelf(
  builder: PartBuilder,
  carcass: Carcass,
  y: number,
  across: { from?: number; to?: number; inset?: number } = {},
): void {
  const { halfX, slot } = carcass;
  const { from = -halfX + BOARD, to = halfX - BOARD, inset = 0 } = across;
  const { depth, z } = depthOf(carcass);
  builder.box(slot, to - from, BOARD, depth - inset - BACK, {
    x: (from + to) / 2,
    y,
    z: z + (BACK - inset) / 2,
  });
}

/** An upright board inside. */
export function divider(
  builder: PartBuilder,
  carcass: Carcass,
  x: number,
  from: number = carcass.bottom,
  to: number = carcass.top,
): void {
  const { depth, z } = depthOf(carcass);
  builder.box(carcass.slot, BOARD, to - from, depth - BACK - 0.01, {
    x,
    y: (from + to) / 2,
    z: z + BACK / 2,
  });
}

/** The front of a drawer with its box behind, which only shows while it is put in. */
export function drawer(
  builder: PartBuilder,
  slot: MallSlot,
  front: { x?: number; y: number; z: number; width: number; height: number },
  depth: number,
): void {
  const { x = 0, y, z, width, height } = front;
  builder.box(slot, width, height, 0.018, { x, y, z }, 0.004);
  builder.inside(() => {
    const deep = depth - 0.05;
    const tall = height * 0.7;
    const middle = z - 0.009 - deep / 2;
    builder.box('wood', width - 0.05, 0.008, deep, { x, y: y - tall / 2, z: middle });
    for (const side of [-1, 1]) {
      builder.box('wood', 0.012, tall, deep, { x: x + side * (width / 2 - 0.031), y, z: middle });
    }
    builder.box('wood', width - 0.05, tall, 0.012, { x, y, z: z - 0.009 - deep });
  });
}
