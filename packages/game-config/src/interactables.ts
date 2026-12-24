import type { Vec2 } from '@the-simsis/game-types';
import {
  ACTIONS,
  MAX_SETTLE_DISTANCE,
  getAnchoredExecution,
  type ActionId,
  type ClipPhaseProfile,
} from './actions';
import { PLAYER_SPEED } from './gameplay';
import { DEFAULT_MAP, MAP_IDS, type MapId } from './maps';
import {
  CHARACTER_STANDING_HALF_WIDTH,
  BENCH_FOOTPRINT,
  BENCH_TRANSFORMS,
  CHARACTER_SHIN_DEPTH,
  PLAYER_RADIUS,
  PLAZA_GEOMETRY,
  isCircleClear,
  isWalkable,
  type WorldGeometry,
} from './world';
import { WORLDS } from './worlds';
import { CAFE_TABLE_TOP_Y, type WorldFixture } from './worlds/fixtures';
import {
  SEATING_ACTIONS,
  SEATING_DEFINITIONS,
  SEATING_KINDS,
  seatingApproachDistance,
  seatingSeatDepthOffset,
  type SeatingSpec,
} from './worlds/seating';

/** Local contact distance in front of a seat where the shins touch the object. */
export const SEAT_APPROACH_DISTANCE = BENCH_FOOTPRINT.halfDepth + CHARACTER_SHIN_DEPTH;

/** Tolerance used to recognise a server position that is exactly on a seat. */
export const SEAT_POSITION_TOLERANCE = 0.1;

/** The clip may start only when the follower is this close to the contact. */
export const APPROACH_ARRIVAL_TOLERANCE = 0.05;
/**
 * A walk to a seat ends this close to its staging point. Staging points sit up to 0.91 from the
 * contact, so stopping any shorter could leave the last step longer than `CONTACT_STEP_MAX`.
 */
export const STAGING_ARRIVAL_TOLERANCE = 0.001;

/**
 * Longest scripted step between a staging point and the seat contact. Covers a
 * side step into the gap between a café chair and its table.
 */
export const CONTACT_STEP_MAX = 0.95;

/** Default per-action approach/search profile when an object omits one. */
export const DEFAULT_ACTION_PROFILE: InteractableActionProfile = {
  approachRule: 'seat-front-walkable',
  approachDistance: SEAT_APPROACH_DISTANCE,
  maxSettleDistance: MAX_SETTLE_DISTANCE,
};

export const INTERACTABLE_TYPES = ['bench', ...SEATING_KINDS] as const;
export type InteractableType = (typeof INTERACTABLE_TYPES)[number];

export type ApproachRule = 'seat-front-walkable';

export interface InteractableSeat {
  readonly index: number;
  /** Local XZ offset from the object origin. */
  readonly offset: readonly [number, number];
  /** Local facing rotation relative to the object; 0 faces object-local +Z. */
  readonly rotation: number;
  /** World-space height of the rendered seat surface. */
  readonly surfaceHeight: number;
  /** Hip-joint clearance above the seat surface while seated. */
  readonly hipClearance: number;
  /**
   * Extra visual offset (object-local -Z) applied only by the lying pose, so a sleeper rests on
   * the middle of the mattress while the anchor keeps the normal front-edge settle (TASK-055).
   */
  readonly lyingInset?: number;
  /**
   * False when no adjacent contact point is walkable (bench-2 seat 2 is fully
   * blocked by the flower bed). The action fails with the existing typed error
   * instead of gliding from far away.
   */
  readonly sittable?: boolean;
  /** Place setting on the table in front of the seat (TASK-070); absent without a table. */
  readonly mealSpot?: SeatMealSpot;
}

/** Where a plate goes, relative to the seat point and its facing. */
export interface SeatMealSpot {
  readonly forward: number;
  /** World height of the table top. */
  readonly height: number;
}

/** Per-object, per-action approach and settle limits. */
export interface InteractableActionProfile {
  readonly approachRule: ApproachRule;
  /** Local distance in front of a seat where the approach point is searched. */
  readonly approachDistance: number;
  /** Maximum XZ distance the anchored settle may travel. */
  readonly maxSettleDistance: number;
}

export interface InteractableObject {
  readonly id: string;
  /** The map this object stands on. Ids are unique across maps. */
  readonly map: MapId;
  readonly type: InteractableType;
  readonly position: Vec2;
  readonly rotation: number;
  readonly actions: readonly ActionId[];
  readonly seats: readonly InteractableSeat[];
  /** Click radius around the object origin. */
  readonly interactionRadius: number;
  /** Approach/settle metadata keyed by advertised action id. */
  readonly actionProfiles: Partial<Record<ActionId, InteractableActionProfile>>;
  /** Walking geometry around an object of a furnished home (TASK-076), which no map catalog has. */
  readonly geometry?: WorldGeometry;
}

const BENCH_SEATS: readonly InteractableSeat[] = [
  { index: 0, offset: [-0.4, 0], rotation: 0, surfaceHeight: 0.56, hipClearance: 0.06 },
  { index: 1, offset: [0, 0], rotation: 0, surfaceHeight: 0.56, hipClearance: 0.06 },
  { index: 2, offset: [0.4, 0], rotation: 0, surfaceHeight: 0.56, hipClearance: 0.06 },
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
  map: 'plaza',
  type: 'bench',
  position: bench.position,
  rotation: bench.rotation,
  actions: BENCH_ACTIONS,
  seats:
    bench.id === 'bench-2'
      ? BENCH_SEATS.map((seat) => (seat.index === 2 ? { ...seat, sittable: false } : seat))
      : BENCH_SEATS,
  interactionRadius: BENCH_INTERACTION_RADIUS,
  actionProfiles: {
    // Contact point: the bench front face plus the measured shin depth. New
    // objects supply their own footprint-derived contact distance.
    sit: {
      approachRule: 'seat-front-walkable',
      approachDistance: SEAT_APPROACH_DISTANCE,
      maxSettleDistance: MAX_SETTLE_DISTANCE,
    },
  },
}));

/** A chair further than this from the table centre is not at the table. */
const TABLE_MAX_DISTANCE = 1.2;
/** The plate sits between the table centre and the diner's edge. */
const PLATE_EDGE_RATIO = 0.62;

/** Free table edge in front of a chair at a home dining table, at most. */
const DINING_EDGE_GAP = 0.5;
/** Room a plate needs from the corner of a dining table. */
const DINING_CORNER = 0.2;

/** The place setting for a chair that faces a café or dining table, or undefined. */
function mealSpotFor(
  spec: SeatingSpec,
  fixtures: readonly WorldFixture[],
): SeatMealSpot | undefined {
  if (spec.kind !== 'chair') return undefined;
  const sin = Math.sin(spec.rotation);
  const cos = Math.cos(spec.rotation);
  for (const item of fixtures) {
    const dining = item.kind === 'diningTable';
    if (!dining && item.kind !== 'cafeTable') continue;
    const dx = item.position.x - spec.position.x;
    const dz = item.position.z - spec.position.z;
    const ahead = dx * sin + dz * cos;
    const aside = Math.abs(dx * cos - dz * sin);
    // A dining table can be long: what counts is its size as seen from the chair.
    const reach = dining
      ? item.halfX * Math.abs(sin) + item.halfZ * Math.abs(cos)
      : Math.min(item.halfX, item.halfZ);
    const across = item.halfX * Math.abs(cos) + item.halfZ * Math.abs(sin);
    const near = dining
      ? ahead - reach - SEATING_DEFINITIONS.chair.halfDepth <= DINING_EDGE_GAP
      : ahead <= TABLE_MAX_DISTANCE;
    if (ahead <= 0 || !near || aside > (dining ? across - DINING_CORNER : 0.15)) continue;
    return {
      forward: ahead - seatingSeatDepthOffset(spec.kind) - reach * PLATE_EDGE_RATIO,
      height: CAFE_TABLE_TOP_Y,
    };
  }
  return undefined;
}

/**
 * The interactable object of one seat or bed. `fixtures` are the tables around it; `geometry` only
 * for a home, whose furniture is not in the map catalog.
 */
export function seatingObject(
  map: MapId,
  spec: SeatingSpec,
  fixtures: readonly WorldFixture[],
  geometry?: WorldGeometry,
): InteractableObject {
  const definition = SEATING_DEFINITIONS[spec.kind];
  const depthOffset = seatingSeatDepthOffset(spec.kind);
  const actionId = SEATING_ACTIONS[spec.kind];
  const lying = getAnchoredExecution(actionId)?.pose === 'lying';
  const mealSpot = mealSpotFor(spec, fixtures);
  const actionIds: readonly ActionId[] = mealSpot ? [actionId, 'dine'] : [actionId];
  const profile: InteractableActionProfile = {
    approachRule: 'seat-front-walkable',
    approachDistance: seatingApproachDistance(spec.kind),
    maxSettleDistance: MAX_SETTLE_DISTANCE,
  };
  return {
    id: spec.id,
    map,
    type: spec.kind,
    position: spec.position,
    rotation: spec.rotation,
    actions: actionIds,
    seats: definition.seatOffsets.map((x, index) => ({
      index,
      offset: [x, depthOffset] as const,
      rotation: 0,
      surfaceHeight: definition.surfaceHeight,
      hipClearance: definition.hipClearance ?? 0.06,
      ...(lying ? { lyingInset: depthOffset } : {}),
      ...(mealSpot ? { mealSpot } : {}),
    })),
    interactionRadius: definition.interactionRadius,
    actionProfiles: Object.fromEntries(actionIds.map((id) => [id, profile])),
    ...(geometry ? { geometry } : {}),
  };
}

/** Every sittable object on every map: the plaza benches plus each world's seating specs. */
export const ALL_INTERACTABLES: readonly InteractableObject[] = [
  ...INTERACTABLES,
  ...MAP_IDS.flatMap((map) =>
    map === DEFAULT_MAP
      ? []
      : WORLDS[map].seating.map((spec) => seatingObject(map, spec, WORLDS[map].fixtures)),
  ),
];

const INTERACTABLES_BY_MAP: ReadonlyMap<MapId, readonly InteractableObject[]> = new Map(
  MAP_IDS.map((map) => [map, ALL_INTERACTABLES.filter((object) => object.map === map)]),
);

const INTERACTABLE_BY_ID: ReadonlyMap<string, InteractableObject> = new Map(
  ALL_INTERACTABLES.map((object) => [object.id, object]),
);

/** The sittable objects of one map. */
export function getInteractablesForMap(map: MapId): readonly InteractableObject[] {
  return INTERACTABLES_BY_MAP.get(map) ?? [];
}

/** Walking geometry of the map an object stands on. */
export function geometryForObject(object: InteractableObject): WorldGeometry {
  if (object.geometry) return object.geometry;
  return object.map === DEFAULT_MAP ? PLAZA_GEOMETRY : WORLDS[object.map].geometry;
}

/**
 * Geometry and catalog metadata for one seat/action pair. It carries enough
 * information for a local or remote transition to finish after the occupancy
 * flag clears.
 */
export interface SeatPose {
  readonly position: Vec2;
  readonly rotation: number;
  /** Walkable point where a seated player is placed after standing up. */
  readonly approach: Vec2;
  /** Character rotation at the approach point, facing away from the seat. */
  readonly approachRotation: number;
  readonly actionId: ActionId;
  readonly objectId: string;
  readonly seatIndex: number;
  readonly surfaceHeight: number;
  readonly hipClearance: number;
  readonly collisionExemption: 'scripted-anchor-segment' | 'none';
  /** Visual lying offset towards object-local -Z; 0 for seats. */
  readonly lyingInset: number;
}

/** Resolved anchor copied onto local and remote action transitions. */
export interface ResolvedActionAnchor {
  readonly actionId: ActionId;
  readonly objectId: string;
  readonly seatIndex: number;
  readonly surfaceHeight: number;
  readonly hipClearance: number;
  readonly collisionExemption: 'scripted-anchor-segment' | 'none';
  /** Visual lying offset towards the anchor's local -Z (TASK-055); absent or 0 for seats. */
  readonly lyingInset?: number;
}

export function seatKey(objectId: string, seatIndex: number): string {
  return `${objectId}:${seatIndex}`;
}

export function getInteractableById(id: string): InteractableObject | null {
  return INTERACTABLE_BY_ID.get(id) ?? null;
}

export function getSeat(object: InteractableObject, seatIndex: number): InteractableSeat | null {
  return object.seats.find((seat) => seat.index === seatIndex) ?? null;
}

export function getInteractableActionProfile(
  object: InteractableObject,
  actionId: ActionId,
): InteractableActionProfile {
  return object.actionProfiles[actionId] ?? DEFAULT_ACTION_PROFILE;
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
 * never stands inside the bench collider. When `actionId` is omitted the first
 * advertised action is used, which is the only live case today.
 */
export function getSeatPose(
  object: InteractableObject,
  seatIndex: number,
  actionId?: ActionId,
): SeatPose | null {
  const seat = getSeat(object, seatIndex);
  if (!seat || seat.sittable === false) return null;

  const resolvedActionId = actionId ?? object.actions[0];
  if (!resolvedActionId) return null;
  const profile = getInteractableActionProfile(object, resolvedActionId);
  const position = localToWorld(object, seat.offset[0], seat.offset[1]);
  const contact = findWalkableContact(object, seat, profile.approachDistance);
  if (!contact) return null;
  // The approach IS the contact point; the clip starts only when the shins
  // actually touch the furniture. There is no 0.8–1.8-unit fallback.
  const approach = contact;
  const approachRotation = Math.atan2(approach.x - position.x, approach.z - position.z);

  return {
    position,
    rotation: normalizeAngle(object.rotation + seat.rotation),
    approach,
    approachRotation,
    actionId: resolvedActionId,
    objectId: object.id,
    seatIndex: seat.index,
    surfaceHeight: seat.surfaceHeight,
    hipClearance: seat.hipClearance,
    collisionExemption: isAnchoredWithExemption(resolvedActionId)
      ? 'scripted-anchor-segment'
      : 'none',
    lyingInset: seat.lyingInset ?? 0,
  };
}

/** Resolved anchor for one seat/action pair. */
export function getActionAnchor(
  object: InteractableObject,
  seatIndex: number,
  actionId: ActionId,
): ResolvedActionAnchor | null {
  const pose = getSeatPose(object, seatIndex, actionId);
  if (!pose) return null;
  return {
    actionId,
    objectId: object.id,
    seatIndex: pose.seatIndex,
    surfaceHeight: pose.surfaceHeight,
    hipClearance: pose.hipClearance,
    collisionExemption: pose.collisionExemption,
    lyingInset: pose.lyingInset,
  };
}

/** World place setting of one seat: plate centre, table height and the diner's facing. */
export interface MealSpot {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly rotation: number;
}

export function getMealSpot(object: InteractableObject | null, seatIndex: number): MealSpot | null {
  const seat = object ? getSeat(object, seatIndex) : null;
  if (!object || !seat?.mealSpot) return null;
  const { forward, height } = seat.mealSpot;
  const point = localToWorld(object, seat.offset[0], seat.offset[1] + forward);
  return {
    x: point.x,
    y: height,
    z: point.z,
    rotation: normalizeAngle(object.rotation + seat.rotation),
  };
}

function isAnchoredWithExemption(actionId: ActionId): boolean {
  const execution = ACTIONS[actionId]?.execution;
  return (
    execution?.mode === 'anchored' && execution.collisionExemption === 'scripted-anchor-segment'
  );
}

/**
 * Finds the nearest walkable contact point around the catalog contact. The
 * search is deliberately small: direct, a small lateral set, and a tiny depth
 * jitter. It never falls back to a distant ring, so a fully blocked front fails
 * the action instead of sliding the character in from far away.
 */
function findWalkableContact(
  object: InteractableObject,
  seat: InteractableSeat,
  approachDistance: number,
): Vec2 | null {
  const lateralOffsets = [0, 0.05, -0.05, 0.1, -0.1];
  const depthOffsets = [0, 0.04, -0.04];

  for (const lateral of lateralOffsets) {
    for (const depth of depthOffsets) {
      const localX = seat.offset[0] + lateral;
      const localZ = seat.offset[1] + approachDistance + depth;
      const distanceToSeat = Math.hypot(localX - seat.offset[0], localZ - seat.offset[1]);
      if (distanceToSeat > MAX_SETTLE_DISTANCE + 1e-9) continue;
      const candidate = localToWorld(object, localX, localZ);
      if (isWalkable(candidate, PLAYER_RADIUS, geometryForObject(object))) return candidate;
    }
  }
  return null;
}

/**
 * Staging spots tried around a seat, as `[lateral, forward]` from the seat
 * centre with forward measured past the contact distance. Front spots come
 * first; side spots serve seats whose front is closed by a table.
 */
const STAGING_OFFSETS: readonly (readonly [number, number])[] = [
  [0, 0.2],
  [0, 0.3],
  [0, 0.5],
  [0.45, 0.2],
  [-0.45, 0.2],
  [0.45, 0],
  [-0.45, 0],
  [0.6, 0],
  [-0.6, 0],
  [0.75, 0],
  [-0.75, 0],
  [0.9, 0],
  [-0.9, 0],
  [0.9, 0.15],
  [-0.9, 0.15],
  [0.5, 0.35],
  [-0.5, 0.35],
];

const stagingCache = new WeakMap<InteractableObject, Map<number, readonly Vec2[]>>();

/**
 * Points where a walk to a seat may end, best first: each has room for a body
 * of any facing and a short clear step to the contact point. The contact itself
 * is closer to the prop than a body can walk, so the last step is scripted, and
 * the same step leads back out after standing up.
 */
export function getSeatStaging(object: InteractableObject, seatIndex: number): readonly Vec2[] {
  const cached = stagingCache.get(object)?.get(seatIndex);
  if (cached) return cached;

  const seat = getSeat(object, seatIndex);
  const pose = getSeatPose(object, seatIndex);
  const actionId = object.actions[0];
  if (!seat || !pose || !actionId) return [];
  const geometry = geometryForObject(object);
  const reach = getInteractableActionProfile(object, actionId).approachDistance;

  const points: Vec2[] = [];
  for (const [lateral, forward] of STAGING_OFFSETS) {
    const point = localToWorld(object, seat.offset[0] + lateral, seat.offset[1] + reach + forward);
    if (!isCircleClear(point, CHARACTER_STANDING_HALF_WIDTH, geometry)) continue;
    const length = Math.hypot(pose.approach.x - point.x, pose.approach.z - point.z);
    if (length > CONTACT_STEP_MAX || !isClearStep(point, pose.approach, geometry)) continue;
    points.push(point);
  }
  const seats = stagingCache.get(object) ?? new Map<number, readonly Vec2[]>();
  stagingCache.set(object, seats.set(seatIndex, points));
  return points;
}

/**
 * Where a body stands after leaving a seat: the server places it there on
 * release and the client steps there before walking, so both agree. Falls back
 * to the contact point for a seat without a staging point.
 */
export function getSeatExit(object: InteractableObject, seatIndex: number): Vec2 | null {
  return getSeatStaging(object, seatIndex)[0] ?? getSeatPose(object, seatIndex)?.approach ?? null;
}

/** The centre line of the scripted step stays off every prop. */
export function isClearStep(from: Vec2, to: Vec2, geometry: WorldGeometry): boolean {
  const steps = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.z - from.z) / 0.05));
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const point = { x: from.x + (to.x - from.x) * t, z: from.z + (to.z - from.z) * t };
    if (!isWalkable(point, PLAYER_RADIUS, geometry)) return false;
  }
  return true;
}

/** True when a walk that ended at `position` is close enough to take the last step to the seat. */
export function canStepToContact(position: Vec2, contact: Vec2, geometry: WorldGeometry): boolean {
  const distance = Math.hypot(position.x - contact.x, position.z - contact.z);
  return (
    distance <= APPROACH_ARRIVAL_TOLERANCE ||
    (distance <= CONTACT_STEP_MAX && isClearStep(position, contact, geometry))
  );
}

/**
 * True when a world point lies inside the object's registered solid footprint.
 * Used by sit cancellation to decide whether the catalog recovery segment is
 * required before normal walking resumes.
 */
export function isInsideInteractableFootprint(object: InteractableObject, position: Vec2): boolean {
  const box = geometryForObject(object).colliders.find((collider) => collider.label === object.id);
  if (!box) return false;
  return (
    position.x > box.minX && position.x < box.maxX && position.z > box.minZ && position.z < box.maxZ
  );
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

/** Nearest interactable of a map whose click radius contains the world point. */
export function getInteractableAt(
  x: number,
  z: number,
  map: MapId = DEFAULT_MAP,
): InteractableObject | null {
  return findNearestInteractable(getInteractablesForMap(map), x, z);
}

/**
 * Finds the seat whose world point matches a server-authoritative position.
 * Used to resume a seated pose for a late joiner without a transition replay.
 */
export function findSeatAtPosition(
  position: Vec2,
  tolerance = SEAT_POSITION_TOLERANCE,
  objects: readonly InteractableObject[] = INTERACTABLES,
): { objectId: string; seatIndex: number } | null {
  for (const object of objects) {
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

/**
 * Pure catalog/profile validation. It returns human-readable errors instead of
 * throwing so tests and the synthetic checklist can assert each rule.
 */
export function validateInteractableCatalog(
  objects: readonly InteractableObject[],
  actions: typeof ACTIONS = ACTIONS,
): string[] {
  const errors: string[] = [];
  const seenIds = new Set<string>();

  for (const object of objects) {
    if (seenIds.has(object.id)) errors.push(`duplicate interactable id "${object.id}"`);
    seenIds.add(object.id);

    if (!Number.isFinite(object.position.x) || !Number.isFinite(object.position.z)) {
      errors.push(`${object.id}: non-finite position`);
    }
    if (!(object.interactionRadius > 0)) {
      errors.push(`${object.id}: interaction radius must be positive`);
    }

    const seenSeats = new Set<number>();
    for (const seat of object.seats) {
      if (seenSeats.has(seat.index))
        errors.push(`${object.id}: duplicate seat index ${seat.index}`);
      seenSeats.add(seat.index);
      if (seat.surfaceHeight < 0)
        errors.push(`${object.id} seat ${seat.index}: negative surface height`);
      if (seat.hipClearance < 0)
        errors.push(`${object.id} seat ${seat.index}: negative hip clearance`);
      if (!Number.isFinite(seat.offset[0]) || !Number.isFinite(seat.offset[1])) {
        errors.push(`${object.id} seat ${seat.index}: non-finite offset`);
      }
    }

    if (object.actions.length === 0) errors.push(`${object.id}: advertises no actions`);

    for (const actionId of object.actions) {
      const definition = actions[actionId];
      if (!definition) {
        errors.push(`${object.id}: unknown action "${actionId}"`);
        continue;
      }
      if (definition.execution.mode !== 'anchored') {
        errors.push(`${object.id}: action "${actionId}" is not anchored`);
        continue;
      }

      const profile = object.actionProfiles[actionId];
      if (!profile) {
        errors.push(`${object.id}: missing action profile for "${actionId}"`);
        continue;
      }
      if (profile.approachRule !== 'seat-front-walkable') {
        errors.push(`${object.id}: unsupported approach rule "${profile.approachRule}"`);
      }
      if (!(profile.approachDistance > 0)) {
        errors.push(`${object.id}: approach distance must be positive`);
      }
      if (!(profile.maxSettleDistance > 0) || profile.maxSettleDistance > MAX_SETTLE_DISTANCE) {
        errors.push(
          `${object.id}: max settle distance ${profile.maxSettleDistance} exceeds ${MAX_SETTLE_DISTANCE}`,
        );
      }

      const releaseId = definition.execution.releaseActionId;
      const release = actions[releaseId];
      if (!release || release.execution.mode !== 'release') {
        errors.push(`${object.id}: action "${actionId}" has no release definition "${releaseId}"`);
      }

      validatePhase(errors, `${object.id}/${actionId}`, 'enter', definition.execution.enterPhase);
      validatePhase(errors, `${object.id}/${actionId}`, 'exit', definition.execution.exitPhase);

      for (const seat of object.seats) {
        if (seat.sittable === false) continue;
        const pose = getSeatPose(object, seat.index, actionId);
        if (!pose) {
          errors.push(`${object.id} seat ${seat.index}: could not resolve pose`);
          continue;
        }
        if (!isWalkable(pose.approach, PLAYER_RADIUS, geometryForObject(object))) {
          errors.push(
            `${object.id} seat ${seat.index}: approach ${formatVec(pose.approach)} is not walkable`,
          );
        }
        const settleDistance = Math.hypot(
          pose.position.x - pose.approach.x,
          pose.position.z - pose.approach.z,
        );
        if (settleDistance > profile.maxSettleDistance + 1e-9) {
          errors.push(
            `${object.id} seat ${seat.index}: settle distance ${settleDistance.toFixed(4)} exceeds ${profile.maxSettleDistance}`,
          );
        }
        validateSettleSpeed(
          errors,
          `${object.id} seat ${seat.index} enter`,
          settleDistance,
          definition.execution.enterPhase,
        );
        validateSettleSpeed(
          errors,
          `${object.id} seat ${seat.index} exit`,
          settleDistance,
          definition.execution.exitPhase,
        );
      }
    }
  }

  return errors;
}

function validatePhase(
  errors: string[],
  path: string,
  label: 'enter' | 'exit',
  phase: ClipPhaseProfile,
): void {
  const [settleStart, settleEnd] = phase.settleWindowSourceSeconds;
  const [verticalStart, verticalEnd] = phase.verticalWindowSourceSeconds;
  const duration = phase.sourceDurationSeconds;
  if (!(duration > 0)) errors.push(`${path} ${label}: source duration must be positive`);
  if (!(settleStart >= 0 && settleStart < settleEnd)) {
    errors.push(`${path} ${label}: invalid settle window [${settleStart}, ${settleEnd}]`);
  }
  if (!(verticalStart >= 0 && verticalStart < verticalEnd)) {
    errors.push(`${path} ${label}: invalid vertical window [${verticalStart}, ${verticalEnd}]`);
  }
  if (settleEnd > phase.visibleEndSourceSeconds + 1e-9) {
    errors.push(`${path} ${label}: settle window ends after the visible end`);
  }
  if (verticalEnd > phase.visibleEndSourceSeconds + 1e-9) {
    errors.push(`${path} ${label}: vertical window ends after the visible end`);
  }
  if (phase.visibleEndSourceSeconds > duration + 1e-9) {
    errors.push(`${path} ${label}: visible end exceeds the source duration`);
  }
}

function validateSettleSpeed(
  errors: string[],
  path: string,
  settleDistance: number,
  phase: ClipPhaseProfile,
): void {
  const duration = phase.settleWindowSourceSeconds[1] - phase.settleWindowSourceSeconds[0];
  if (!(duration > 0)) return;
  // Smooth cubic ease peak velocity factor: 1.5. Keep settle speed under the
  // normal walk speed so the scripted segment can never outrun a walker.
  const peakSpeed = (settleDistance * 1.5) / duration;
  if (peakSpeed > PLAYER_SPEED + 1e-9) {
    errors.push(
      `${path}: peak settle speed ${peakSpeed.toFixed(3)} exceeds walk speed ${PLAYER_SPEED}`,
    );
  }
}

function formatVec(position: Vec2): string {
  return `(${position.x.toFixed(3)}, ${position.z.toFixed(3)})`;
}

function normalizeAngle(angle: number): number {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}
