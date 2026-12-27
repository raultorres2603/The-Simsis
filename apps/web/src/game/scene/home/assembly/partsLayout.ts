import type { Vec2 } from '@the-simsis/game-types';
import * as THREE from 'three';

/**
 * Where the parts of a piece wait on the floor (TASK-084): in a few piles, each part on others that are
 * needed later, on free floor close to whoever builds. Pure.
 */

export interface FloorRect {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
}

/** A free part of the floor to work on. */
export interface WorkFloor {
  readonly bounds: FloorRect;
  /** Walls, furniture and what others have put on the floor. */
  readonly taken: readonly FloorRect[];
  /** Nothing is left on the other side of an inner wall. */
  readonly walls?: readonly FloorRect[];
}

/** A part as it lies: along its longest side, across it, and up. */
export interface LyingPart {
  /** Its step. */
  readonly index: number;
  readonly size: THREE.Vector3;
}

export interface Pile {
  readonly x: number;
  readonly z: number;
  /** Turned a quarter: its long side runs along z. */
  readonly isTurned: boolean;
  readonly rect: FloorRect;
  /** From the floor up: the step of each part, and the height of its middle. */
  readonly parts: readonly { readonly index: number; readonly y: number }[];
}

/** The most piles, how high they get and the air between them, in metres. */
const MAX_PILES = 4;
const MAX_HEIGHT = 0.34;
const GAP = 0.04;
/** How much a part may stick out of the one below. */
const OVERHANG = 0.12;
/** Search round the worker. */
const STEP = 0.125;
const REACH = 2.4;
/** From the worker to the edge of a pile, at best. */
const IDEAL = 0.38;
/** What covering the place to work from counts, in metres, and every square metre over furniture. */
const IN_THE_WAY = 0.8;
const OVER_FURNITURE = 40;
const BEHIND_A_WALL = 6;

/** The turn that lays a part flat: its longest side along x and its shortest one up. */
export function lyingTurn({ x, y, z }: THREE.Vector3): THREE.Quaternion {
  const axes = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];
  const order = [x, y, z].map((side, axis) => ({ side, axis })).sort((a, b) => b.side - a.side);
  const [long, middle, thin] = order.map(({ axis }) => axes[axis]!) as [
    THREE.Vector3,
    THREE.Vector3,
    THREE.Vector3,
  ];
  // Its own axes, as they have to be seen: long to x, thin to y, and the other wherever it is left.
  const across = new THREE.Vector3().crossVectors(long, thin);
  if (across.dot(middle) < 0) long.negate();
  const own = new THREE.Matrix4().makeBasis(long, thin, middle);
  return new THREE.Quaternion().setFromRotationMatrix(own.transpose());
}

/** A part lying: along x, up and along z. */
export function lyingSize({ x, y, z }: THREE.Vector3): THREE.Vector3 {
  const [long, middle, thin] = [x, y, z].sort((a, b) => b - a) as [number, number, number];
  return new THREE.Vector3(long, thin, middle);
}

export const overlapArea = (a: FloorRect, b: FloorRect): number =>
  Math.max(0, Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX)) *
  Math.max(0, Math.min(a.maxZ, b.maxZ) - Math.max(a.minZ, b.minZ));

export const distanceTo = ({ minX, maxX, minZ, maxZ }: FloorRect, { x, z }: Vec2): number =>
  Math.hypot(Math.max(minX - x, 0, x - maxX), Math.max(minZ - z, 0, z - maxZ));

interface PileInProgress {
  readonly long: number;
  readonly deep: number;
  height: number;
  readonly parts: { index: number; y: number }[];
}

/** Which part goes on which: the last ones first, so that the first needed is always on top. */
export function pileUp(parts: readonly LyingPart[]): PileInProgress[] {
  const piles: PileInProgress[] = [];
  for (const { index, size } of [...parts].reverse()) {
    const area = (pile: PileInProgress) => pile.long * pile.deep;
    const holds = piles
      .filter(
        ({ long, deep, height }) =>
          size.x <= long + OVERHANG && size.z <= deep + OVERHANG && height + size.y <= MAX_HEIGHT,
      )
      .sort((a, b) => area(a) - area(b));
    let pile = holds[0];
    if (!pile && piles.length < MAX_PILES) {
      pile = { long: size.x, deep: size.z, height: 0, parts: [] };
      piles.push(pile);
    }
    pile ??= [...piles].sort((a, b) => area(b) - area(a))[0]!;
    pile.parts.push({ index, y: pile.height + size.y / 2 });
    pile.height += size.y;
  }
  return piles;
}

const rectAt = (x: number, z: number, halfX: number, halfZ: number): FloorRect => ({
  minX: x - halfX,
  maxX: x + halfX,
  minZ: z - halfZ,
  maxZ: z + halfZ,
});

const grown = ({ minX, maxX, minZ, maxZ }: FloorRect, by: number): FloorRect => ({
  minX: minX - by,
  maxX: maxX + by,
  minZ: minZ - by,
  maxZ: maxZ + by,
});

function isWalled(walls: readonly FloorRect[], from: Vec2, to: Vec2): boolean {
  const steps = Math.ceil(Math.hypot(to.x - from.x, to.z - from.z) / 0.04);
  for (let step = 1; step < steps; step += 1) {
    const t = step / steps;
    const point = { x: from.x + (to.x - from.x) * t, z: from.z + (to.z - from.z) * t };
    if (walls.some((wall) => distanceTo(wall, point) === 0)) return true;
  }
  return false;
}

/** The best place for a rectangle near `stand`, away from `work`, where who builds has to be. */
export function placeOnFloor(
  long: number,
  deep: number,
  stand: Vec2,
  work: FloorRect,
  { bounds, taken, walls = [] }: WorkFloor,
): { x: number; z: number; isTurned: boolean; rect: FloorRect } {
  let best = { x: stand.x, z: stand.z, isTurned: false, rect: rectAt(stand.x, stand.z, 0, 0) };
  let lowest = Infinity;
  const near = taken.filter((rect) => distanceTo(rect, stand) < REACH + 1.5);
  for (const isTurned of [false, true]) {
    const [halfX, halfZ] = isTurned ? [deep / 2, long / 2] : [long / 2, deep / 2];
    for (let dx = -REACH; dx <= REACH; dx += STEP) {
      for (let dz = -REACH; dz <= REACH; dz += STEP) {
        const [x, z] = [stand.x + dx, stand.z + dz];
        const rect = rectAt(x, z, halfX, halfZ);
        const away = Math.abs(distanceTo(rect, stand) - IDEAL);
        if (away >= lowest) continue;
        const outside = halfX * halfZ * 4 - overlapArea(rect, bounds);
        const wide = grown(rect, GAP);
        const over = near.reduce((sum, other) => sum + overlapArea(wide, other), outside);
        const inTheWay = overlapArea(rect, work) > 0.001 ? IN_THE_WAY : 0;
        const cost = away + inTheWay + over * OVER_FURNITURE + (over > 0 ? 1 : 0);
        if (cost >= lowest) continue;
        const total = cost + (isWalled(walls, stand, { x, z }) ? BEHIND_A_WALL : 0);
        if (total < lowest) {
          lowest = total;
          best = { x, z, isTurned, rect };
        }
      }
    }
  }
  return best;
}

/** The piles of some parts, each in its place. The biggest ones choose first. */
export function layOutParts(
  parts: readonly LyingPart[],
  stand: Vec2,
  work: FloorRect,
  floor: WorkFloor,
): Pile[] {
  const taken = [...floor.taken];
  return pileUp(parts)
    .sort((a, b) => b.long * b.deep - a.long * a.deep)
    .map(({ long, deep, parts: piled }) => {
      const place = placeOnFloor(long, deep, stand, work, { ...floor, taken });
      taken.push(place.rect);
      return { ...place, parts: piled };
    });
}
