import {
  cellToWorld,
  isCircleClear,
  planRoute,
  worldToCell,
  type WalkabilityGrid,
} from '@the-simsis/game-config';
import type { Vec2 } from '@the-simsis/game-types';
import { distanceTo, type FloorRect } from './partsLayout';

/** Where somebody who builds stands for each step, and how they get there (TASK-084). Pure. */

/** Distance from the body to what the hands do: closer is uncomfortable, and further is out of reach. */
const CLOSE = 0.28;
const FAR = 0.52;
const TOO_CLOSE = 5;
const TOO_FAR = 4;
/** What a metre of walking counts against reaching well, and a metre to the side of the middle. */
const WALK = 0.3;
const ASIDE = 0.25;
/** Standing on a pile, or in the place of the piece, which is only for what cannot be reached. */
const ON_A_PILE = 1.1;
const IN_THE_PLACE = 0.35;
const THROUGH_A_BOARD = 1.5;
/** What a metre towards the camera counts: from there the body hides the work. The camera looks from +x +z. */
const IN_FRONT = 0.16;
/** Half the width of a body between the parts. */
const BODY = 0.2;

export interface Spot extends Vec2 {
  /** In the place of the piece, among its parts. */
  readonly isInside?: boolean;
}

interface Need {
  /** What the hands do, seen from above. */
  readonly target: FloorRect;
  /** Where they come from. */
  readonly from: Vec2;
  readonly piles: readonly FloorRect[];
  /** Boards that are already up: nobody works through them. */
  readonly upright?: readonly FloorRect[];
  /** Free points in the place of the piece. */
  readonly inside?: readonly Vec2[];
}

const middleOf = ({ minX, maxX, minZ, maxZ }: FloorRect): Vec2 => ({
  x: (minX + maxX) / 2,
  z: (minZ + maxZ) / 2,
});
const between = (a: Vec2, b: Vec2): number => Math.hypot(a.x - b.x, a.z - b.z);

/** Into the target from its edge, so that a board against that edge is in the way. */
const INTO = 0.05;

/** Whether something stands between a spot and what the hands do. */
function isHidden(spot: Vec2, target: FloorRect, upright: readonly FloorRect[]): boolean {
  if (upright.length === 0) return false;
  const inside = (value: number, min: number, max: number) => {
    const inset = Math.min(INTO, (max - min) / 2);
    return Math.min(max - inset, Math.max(min + inset, value));
  };
  const near = {
    x: inside(spot.x, target.minX, target.maxX),
    z: inside(spot.z, target.minZ, target.maxZ),
  };
  // One right below what is being fixed is not between them.
  const boards = upright.filter((board) => distanceTo(board, near) > 0.002);
  const steps = Math.ceil(between(spot, near) / 0.015);
  for (let step = 0; step <= steps; step += 1) {
    const t = step / Math.max(1, steps);
    const point = { x: spot.x + (near.x - spot.x) * t, z: spot.z + (near.z - spot.z) * t };
    if (boards.some((board) => distanceTo(board, point) < 0.002)) return true;
  }
  return false;
}

function costOf(spot: Spot, { target, from, piles, upright = [] }: Need): number {
  const reach = distanceTo(target, spot);
  const middle = middleOf(target);
  const aside = between(spot, middle) - reach;
  const towardsCamera = (spot.x - middle.x + spot.z - middle.z) / Math.SQRT2;
  const onPile = piles.some((pile) => distanceTo(pile, spot) < 0.14);
  return (
    Math.max(0, CLOSE - reach) * TOO_CLOSE +
    Math.max(0, reach - FAR) * TOO_FAR +
    aside * ASIDE +
    Math.max(0, towardsCamera) * IN_FRONT +
    between(spot, from) * WALK +
    (isHidden(spot, target, upright) ? THROUGH_A_BOARD : 0) +
    (onPile ? ON_A_PILE : 0) +
    (spot.isInside ? IN_THE_PLACE : 0)
  );
}

/** The points of the place of the piece with room for a body among some parts. */
export function freeInside(place: FloorRect, parts: readonly FloorRect[]): Vec2[] {
  const points: Vec2[] = [];
  for (let x = place.minX + BODY; x <= place.maxX - BODY + 1e-6; x += 0.125) {
    for (let z = place.minZ + BODY; z <= place.maxZ - BODY + 1e-6; z += 0.125) {
      if (parts.every((part) => distanceTo(part, { x, z }) > BODY)) points.push({ x, z });
    }
  }
  return points;
}

/** The floor round a piece that can be walked from where the work begins. */
export class WorkSpots {
  private readonly cells: readonly Vec2[];

  constructor(
    private readonly grid: WalkabilityGrid,
    private readonly home: Vec2,
    reach = 3.2,
  ) {
    this.cells = this.reachable().filter((cell) => between(cell, home) < reach);
  }

  /** Every open cell joined to the first one, side by side. */
  private reachable(): Vec2[] {
    const { grid } = this;
    const start = worldToCell(this.home.x, this.home.z, grid);
    const seen = new Set<number>([start.row * grid.columns + start.col]);
    const queue = [...seen];
    for (let next = 0; next < queue.length; next += 1) {
      const index = queue[next]!;
      const column = index % grid.columns;
      const sides = [
        column > 0 ? index - 1 : -1,
        column < grid.columns - 1 ? index + 1 : -1,
        index - grid.columns,
        index + grid.columns,
      ];
      for (const side of sides) {
        if (side < 0 || !grid.cells[side] || seen.has(side)) continue;
        seen.add(side);
        queue.push(side);
      }
    }
    return queue.map((index) => {
      const column = index % grid.columns;
      return cellToWorld(column, (index - column) / grid.columns, grid);
    });
  }

  /** The best place to do something from. */
  best(need: Need): Spot {
    const spots: Spot[] = [
      this.home,
      ...this.cells,
      ...(need.inside ?? []).map((point) => ({ ...point, isInside: true })),
    ];
    let best: Spot = this.home;
    let lowest = Infinity;
    for (const spot of spots) {
      const cost = costOf(spot, need);
      if (cost < lowest) {
        lowest = cost;
        best = spot;
      }
    }
    return best;
  }

  /** The way between two spots, round the furniture. */
  way(from: Spot, to: Spot): Vec2[] {
    if (from.isInside || to.isInside || this.isStraight(from, to)) return [from, to];
    const route = planRoute(this.grid, from, [to]);
    return route?.exact ? [from, ...route.waypoints] : [from, to];
  }

  private isStraight(a: Vec2, b: Vec2): boolean {
    const steps = Math.max(1, Math.ceil(between(a, b) / 0.06));
    for (let step = 1; step < steps; step += 1) {
      const t = step / steps;
      const point = { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t };
      if (!isCircleClear(point, 0.14, this.grid.world)) return false;
    }
    return true;
  }
}
