import type { Vec2 } from '@the-simsis/game-types';
import type { ActionId } from './actions';
import { snapToNearestReachable } from './pathfinding';
import { BENCH_TRANSFORMS, isWalkable } from './world';

/** Local distance in front of a seat where a standing player is placed. */
export const SEAT_APPROACH_DISTANCE = 0.8;

/** Tolerance used to recognise a server position that is exactly on a seat. */
export const SEAT_POSITION_TOLERANCE = 0.1;

export const INTERACTABLE_TYPES = ['bench'] as const;
export type InteractableType = (typeof INTERACTABLE_TYPES)[number];

export interface InteractableSeat {
  readonly index: number;
  /** Local XZ offset from the object origin. */
  readonly offset: readonly [number, number];
  /** Local facing rotation relative to the object; 0 faces object-local +Z. */
  readonly rotation: number;
}

export interface InteractableObject {
  readonly id: string;
  readonly type: InteractableType;
  readonly position: Vec2;
  readonly rotation: number;
  readonly actions: readonly ActionId[];
  readonly seats: readonly InteractableSeat[];
  /** Click radius around the object origin. */
  readonly interactionRadius: number;
  /**
   * Distance in front of a seat where stand-up places the player. It is larger
   * for the rotated bench so the point clears the axis-aligned bounding box
   * used by the one collision predicate.
   */
  readonly approachDistance: number;
}

const BENCH_SEATS: readonly InteractableSeat[] = [
  { index: 0, offset: [-0.4, 0], rotation: 0 },
  { index: 1, offset: [0, 0], rotation: 0 },
  { index: 2, offset: [0.4, 0], rotation: 0 },
];

const BENCH_ACTIONS: readonly ActionId[] = ['sit'];
const BENCH_INTERACTION_RADIUS = 1.7;

/**
 * The three plaza benches, derived from the shared `BENCH_TRANSFORMS` that
 * also drive `COLLIDERS` and the rendered scene. The catalog is the single
 * source for hit testing, seat poses, server validation, and stand-up.
 */
export const INTERACTABLES: readonly InteractableObject[] = BENCH_TRANSFORMS.map((bench) => ({
  id: bench.id,
  type: 'bench',
  position: bench.position,
  rotation: bench.rotation,
  actions: BENCH_ACTIONS,
  seats: BENCH_SEATS,
  interactionRadius: BENCH_INTERACTION_RADIUS,
  approachDistance: bench.id === 'bench-2' ? 1.8 : SEAT_APPROACH_DISTANCE,
}));

const INTERACTABLE_BY_ID: ReadonlyMap<string, InteractableObject> = new Map(
  INTERACTABLES.map((object) => [object.id, object]),
);

export interface SeatPose {
  readonly position: Vec2;
  readonly rotation: number;
  /** Walkable point where a seated player is placed after standing up. */
  readonly approach: Vec2;
  /** Character rotation at the approach point, facing away from the seat. */
  readonly approachRotation: number;
}

/** Search ring used when the ideal in-front approach point is blocked. */
const APPROACH_ANGLE_STEP = Math.PI / 12;
const APPROACH_DISTANCE_STEP = 0.2;
const APPROACH_MAX_EXTRA_DISTANCE = 2.4;

export function seatKey(objectId: string, seatIndex: number): string {
  return `${objectId}:${seatIndex}`;
}

export function getInteractableById(id: string): InteractableObject | null {
  return INTERACTABLE_BY_ID.get(id) ?? null;
}

export function getSeat(object: InteractableObject, seatIndex: number): InteractableSeat | null {
  return object.seats.find((seat) => seat.index === seatIndex) ?? null;
}

/** Rotates an object-local XZ offset into world space. */
export function localToWorld(object: InteractableObject, localX: number, localZ: number): Vec2 {
  const cos = Math.cos(object.rotation);
  const sin = Math.sin(object.rotation);
  return {
    x: object.position.x + localX * cos + localZ * sin,
    z: object.position.z - localX * sin + localZ * cos,
  };
}

/**
 * Resolves the seat point, character rotation, and stand-up approach point of
 * one seat. The approach is in front of the bench (`+Z` locally), so a player
 * never stands inside the bench collider.
 */
export function getSeatPose(object: InteractableObject, seatIndex: number): SeatPose | null {
  const seat = getSeat(object, seatIndex);
  if (!seat) return null;

  const position = localToWorld(object, seat.offset[0], seat.offset[1]);
  const idealApproach = localToWorld(
    object,
    seat.offset[0],
    seat.offset[1] + object.approachDistance,
  );
  const walkable = isWalkable(idealApproach)
    ? idealApproach
    : (findWalkableApproach(object, seat) ?? idealApproach);
  // Snap to a walkable nav-grid cell so the A* follower can end exactly on the
  // approach point instead of stopping at a nearby cell centre.
  const approach = snapToNearestReachable(walkable) ?? walkable;

  return {
    position,
    rotation: normalizeAngle(object.rotation + seat.rotation),
    approach,
    approachRotation: Math.atan2(approach.x - position.x, approach.z - position.z),
  };
}

/**
 * Finds the closest walkable stand-up point when the ideal point in front of a
 * bench falls inside another collider (the rotated bench next to a flower bed).
 * The search walks outward in deterministic 15-degree steps, nearest ring
 * first, so the client and the server always agree on the point.
 */
function findWalkableApproach(object: InteractableObject, seat: InteractableSeat): Vec2 | null {
  for (
    let distance = object.approachDistance;
    distance <= object.approachDistance + APPROACH_MAX_EXTRA_DISTANCE;
    distance += APPROACH_DISTANCE_STEP
  ) {
    for (let step = 0; step <= 24; step += 1) {
      const angle = (step % 2 === 0 ? 1 : -1) * Math.ceil(step / 2) * APPROACH_ANGLE_STEP;
      const candidate = localToWorld(
        object,
        seat.offset[0] + Math.sin(angle) * distance,
        seat.offset[1] + Math.cos(angle) * distance,
      );
      if (isWalkable(candidate)) return candidate;
    }
  }
  return null;
}

/**
 * Nearest object whose click radius contains the world point. Exported so the
 * overlap rule can be tested with synthetic radii; the live catalog happens to
 * have no overlapping click regions today.
 */
export function findNearestInteractable(
  objects: readonly InteractableObject[],
  x: number,
  z: number,
): InteractableObject | null {
  let nearest: InteractableObject | null = null;
  let nearestDistance = Infinity;

  for (const object of objects) {
    const dx = x - object.position.x;
    const dz = z - object.position.z;
    const distance = Math.hypot(dx, dz);
    if (distance <= object.interactionRadius && distance < nearestDistance) {
      nearest = object;
      nearestDistance = distance;
    }
  }

  return nearest;
}

/** Nearest interactable whose click radius contains the world point. */
export function getInteractableAt(x: number, z: number): InteractableObject | null {
  return findNearestInteractable(INTERACTABLES, x, z);
}

/**
 * Finds the seat whose world point matches a server-authoritative position.
 * Used to resume a seated pose for a late joiner without a transition replay.
 */
export function findSeatAtPosition(
  position: Vec2,
  tolerance = SEAT_POSITION_TOLERANCE,
): { objectId: string; seatIndex: number } | null {
  for (const object of INTERACTABLES) {
    for (const seat of object.seats) {
      const pose = getSeatPose(object, seat.index);
      if (!pose) continue;
      if (
        Math.abs(pose.position.x - position.x) <= tolerance &&
        Math.abs(pose.position.z - position.z) <= tolerance
      ) {
        return { objectId: object.id, seatIndex: seat.index };
      }
    }
  }
  return null;
}

/**
 * Picks the free seat closest to the player. The server revalidates the choice,
 * so a race with another client surfaces as a seat-occupied error rather than
 * an inconsistent local state.
 */
export function chooseFreeSeat(
  object: InteractableObject,
  from: Vec2,
  occupiedSeatKeys: ReadonlySet<string>,
): InteractableSeat | null {
  let best: InteractableSeat | null = null;
  let bestDistance = Infinity;

  for (const seat of object.seats) {
    if (occupiedSeatKeys.has(seatKey(object.id, seat.index))) continue;
    const pose = getSeatPose(object, seat.index);
    if (!pose) continue;
    const distance = (pose.position.x - from.x) ** 2 + (pose.position.z - from.z) ** 2;
    if (distance < bestDistance) {
      best = seat;
      bestDistance = distance;
    }
  }

  return best;
}

function normalizeAngle(angle: number): number {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}
