import type * as THREE from 'three';
import { withoutTriangles } from './bodyCoverage';

/** What `pack.mjs` measured about an item. Heights are bind units above the ankle joint. */
export interface WornShape {
  /** Top of a boot. */
  readonly shaft?: number;
  /** Lowest edge of trousers; absent on skirts and shorts. */
  readonly hem?: number;
  /** The trouser leg does not fit inside a boot. */
  readonly wide?: boolean;
  /** A hat without a crown: hair rises through it. */
  readonly open?: boolean;
  /** A top whose hood is up: it closes over the hair and leaves no room for a hat. */
  readonly hood?: boolean;
}

const finite = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isFinite(value) ? value : undefined;

/** Reads the shape from the scene extras of a worn or body file. */
export function readShape(extras: Readonly<Record<string, unknown>>): WornShape {
  return {
    shaft: finite(extras.shaft),
    hem: finite(extras.hem),
    wide: extras.wide === true,
    open: extras.open === true,
    hood: extras.hood === true,
  };
}

/** Bind units one layer keeps inside the other, so no gap opens when the knee bends. */
const OVERLAP = 4;

export interface LegCut {
  /** Trousers lose every triangle that lies fully below this height. */
  readonly trousersBelow?: number;
  /** Footwear loses every triangle that reaches above this height. */
  readonly shoesAbove?: number;
}

/**
 * Trousers and footwear fill the same space around the calf. Narrow trousers are tucked
 * into a boot; under wide trousers, and with low shoes, the footwear ends inside the leg.
 */
export function legCut(trousers: WornShape, shoes: WornShape): LegCut {
  if (trousers.hem === undefined) return {};
  const tucks = shoes.shaft !== undefined && !trousers.wide;
  if (tucks) return { trousersBelow: shoes.shaft! - OVERLAP };
  return { shoesAbove: Math.max(trousers.hem, 0) + OVERLAP + 2 };
}

/**
 * `geometry` without the triangles that reach above `height`, or that lie fully
 * below it. Shares its vertex buffers.
 */
export function cutAtHeight(
  geometry: THREE.BufferGeometry,
  height: number,
  drop: 'above' | 'below',
): THREE.BufferGeometry {
  const position = geometry.getAttribute('position');
  const above = (i: number) => position.getY(i) > height;
  return withoutTriangles(geometry, (a, b, c) =>
    drop === 'above' ? above(a) || above(b) || above(c) : !above(a) && !above(b) && !above(c),
  );
}
