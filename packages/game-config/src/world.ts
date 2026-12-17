export const WORLD_BOUNDS = {
  minX: -13.5,
  maxX: 13.5,
  minZ: -13.5,
  maxZ: 13.5,
} as const;

export const PLAYER_RADIUS = 0.08;
/** Separation used when a walking player meets a seated player. */
export const PLAYER_COLLISION_RADIUS = 0.28;

/**
 * Measured standing body envelope (2026-12-07, both presets, fitted to 1.75 m):
 * shoulder/hip width and the shin/torso depth at the contact plane. The Box3
 * T-pose arm span (0.83–0.91 half-width) is not a walking envelope; the torso
 * and hips measure ~0.22 half-width. The ankle + lower-leg surface measures
 * ~0.09 in front of the character origin; the walking circle uses a 0.08
 * radius so the shin contact sits just outside the nav-grid margin.
 */
export const CHARACTER_STANDING_HALF_WIDTH = 0.22;
export const CHARACTER_STANDING_HALF_DEPTH = 0.09;
export const CHARACTER_SHIN_DEPTH = CHARACTER_STANDING_HALF_DEPTH;
/** Seated leg forward reach from the seat centre (hip → foot XZ), measured at runtime. */
export const CHARACTER_SEATED_LEG_REACH = 0.56;
export const CHARACTER_SEATED_LEG_RADIUS = 0.18;
export const FOUNTAIN = { x: 0, z: 0, radius: 3.5 } as const;

/** Seat surface height of the rendered bench asset, in world units. */
export const BENCH_SEAT_HEIGHT = 0.56;
/**
 * Hip-joint height above the seat surface when seated. The runtime lowers the
 * character by the difference between its standing hip height and this target;
 * the animation clips keep only rotations, so their Hip translation is absent.
 */
export const SEATED_HIP_CLEARANCE = 0.06;

export interface RectCollider {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
  readonly label: string;
}

export interface BenchTransform {
  readonly id: string;
  readonly position: { readonly x: number; readonly z: number };
  readonly rotation: number;
}

/** Physical bench footprint used for both rendering-adjacent collision and AABB. */
export const BENCH_FOOTPRINT = { halfWidth: 1.0, halfDepth: 0.25 } as const;

/**
 * The three bench transforms. This is the single source of truth for the
 * rendered benches, their colliders, and the interaction catalog seats.
 */
export const BENCH_TRANSFORMS: readonly BenchTransform[] = [
  { id: 'bench-0', position: { x: 0.2, z: 7.7 }, rotation: Math.PI },
  { id: 'bench-1', position: { x: 7.6, z: 1.9 }, rotation: -Math.PI / 2 },
  { id: 'bench-2', position: { x: -4.9, z: 6.5 }, rotation: 2.5 },
] as const;

/** Converts a rotated bench footprint into its axis-aligned collision box. */
export function benchColliderFor(transform: BenchTransform): RectCollider {
  const cos = Math.abs(Math.cos(transform.rotation));
  const sin = Math.abs(Math.sin(transform.rotation));
  const halfX = BENCH_FOOTPRINT.halfWidth * cos + BENCH_FOOTPRINT.halfDepth * sin;
  const halfZ = BENCH_FOOTPRINT.halfWidth * sin + BENCH_FOOTPRINT.halfDepth * cos;

  return {
    minX: transform.position.x - halfX,
    maxX: transform.position.x + halfX,
    minZ: transform.position.z - halfZ,
    maxZ: transform.position.z + halfZ,
    label: transform.id,
  };
}

export const BENCH_COLLIDERS: readonly RectCollider[] = BENCH_TRANSFORMS.map(benchColliderFor);

/**
 * Axis-aligned blockers. Buildings are intentionally axis-aligned in the scene
 * so these boxes stay easy to reason about on the client and the server. The
 * bench rows are derived from `BENCH_TRANSFORMS`; do not hand-copy them.
 */
export const COLLIDERS: readonly RectCollider[] = [
  { minX: -13.2, maxX: -5.6, minZ: -11.2, maxZ: -3.1, label: 'cafe' },
  { minX: 7.0, maxX: 13.2, minZ: -12.2, maxZ: -3.6, label: 'residence' },
  { minX: -13.2, maxX: -7.2, minZ: 4.6, maxZ: 10.8, label: 'house' },
  { minX: 7.3, maxX: 12.9, minZ: 5.2, maxZ: 9.8, label: 'playground' },

  ...BENCH_COLLIDERS,

  // Street lamps: 0.6 x 0.6 base.
  { minX: -9.1, maxX: -8.5, minZ: -9.1, maxZ: -8.5, label: 'lamp-sw' },
  { minX: 8.5, maxX: 9.1, minZ: -9.1, maxZ: -8.5, label: 'lamp-se' },
  { minX: -9.1, maxX: -8.5, minZ: 8.5, maxZ: 9.1, label: 'lamp-nw' },
  { minX: 8.5, maxX: 9.1, minZ: 8.5, maxZ: 9.1, label: 'lamp-ne' },

  // Flower beds: radius 1.24 around each corner of the plaza.
  { minX: -6.04, maxX: -3.56, minZ: -6.04, maxZ: -3.56, label: 'flower-bed-sw' },
  { minX: 3.56, maxX: 6.04, minZ: -6.04, maxZ: -3.56, label: 'flower-bed-se' },
  { minX: -6.04, maxX: -3.56, minZ: 3.56, maxZ: 6.04, label: 'flower-bed-nw' },
  { minX: 3.56, maxX: 6.04, minZ: 3.56, maxZ: 6.04, label: 'flower-bed-ne' },

  // Cafe tables with their three solid chairs. The box covers the full tabletop
  // radius (0.72) and the chair footprint (0.92 + 0.23) on every side.
  { minX: -8.15, maxX: -6.2, minZ: -2.8, maxZ: -0.4, label: 'cafe-table-0' },
  { minX: -11.45, maxX: -9.5, minZ: -2.1, maxZ: 0.3, label: 'cafe-table-1' },

  // Menu board at (-5.9, -2.6) rotated 0.35 rad.
  { minX: -6.502, maxX: -5.298, minZ: -3.026, maxZ: -2.174, label: 'menu-board' },

  // Bushes: radius 0.45-0.65 from the scene definitions.
  { minX: -5.8, maxX: -4.6, minZ: -4.3, maxZ: -3.1, label: 'bush-0' },
  { minX: -13.25, maxX: -11.95, minZ: 2.55, maxZ: 3.85, label: 'bush-1' },
  { minX: 5.7, maxX: 6.7, minZ: 3.6, maxZ: 4.6, label: 'bush-2' },
  { minX: 13.3, maxX: 14.5, minZ: 4.0, maxZ: 5.2, label: 'bush-3' },
  { minX: -7.95, maxX: -6.85, minZ: 11.05, maxZ: 12.15, label: 'bush-4' },
  { minX: 4.3, maxX: 5.3, minZ: 12.4, maxZ: 13.4, label: 'bush-5' },
  { minX: 11.95, maxX: 12.85, minZ: -3.05, maxZ: -2.15, label: 'bush-6' },
] as const;

/** Axis-aligned world rectangle. */
export interface WorldBounds {
  readonly minX: number;
  readonly maxX: number;
  readonly minZ: number;
  readonly maxZ: number;
}

/**
 * Everything the movement rules need to know about one map. The plaza is the
 * default for every function below, so single-map callers keep working; the
 * mall and the room server pass the geometry of the map they run.
 */
export interface WorldGeometry {
  readonly bounds: WorldBounds;
  readonly colliders: readonly RectCollider[];
  /** Oriented bench footprints; collider labels start with `bench-`. */
  readonly benches: readonly BenchTransform[];
  /** Round blocker in the middle of a map, or null when there is none. */
  readonly fountain: { readonly x: number; readonly z: number; readonly radius: number } | null;
}

export const PLAZA_GEOMETRY: WorldGeometry = {
  bounds: WORLD_BOUNDS,
  colliders: COLLIDERS,
  benches: BENCH_TRANSFORMS,
  fountain: FOUNTAIN,
};

export function isInsideBounds(
  position: { x: number; z: number },
  radius = 0,
  world: WorldGeometry = PLAZA_GEOMETRY,
): boolean {
  const bounds = world.bounds;
  return (
    position.x >= bounds.minX + radius &&
    position.x <= bounds.maxX - radius &&
    position.z >= bounds.minZ + radius &&
    position.z <= bounds.maxZ - radius
  );
}

export function isWalkable(
  position: { x: number; z: number },
  radius = PLAYER_RADIUS,
  world: WorldGeometry = PLAZA_GEOMETRY,
): boolean {
  if (!isInsideBounds(position, radius, world)) return false;

  const fountain = world.fountain;
  if (fountain) {
    const fountainDx = position.x - fountain.x;
    const fountainDz = position.z - fountain.z;
    if (fountainDx * fountainDx + fountainDz * fountainDz < (fountain.radius + radius) ** 2) {
      return false;
    }
  }

  // Rotated benches use their oriented footprint; the AABB is too coarse for
  // the contact plane on the front face. Every other prop keeps its AABB.
  if (
    world.colliders.some(
      (box) =>
        !box.label.startsWith('bench-') &&
        position.x > box.minX - radius &&
        position.x < box.maxX + radius &&
        position.z > box.minZ - radius &&
        position.z < box.maxZ + radius,
    )
  ) {
    return false;
  }

  for (const bench of world.benches) {
    if (isInsideBenchFootprint(position, bench, radius)) return false;
  }

  return true;
}

/**
 * True when a circle of `radius` touches no prop. Unlike `isWalkable`, which
 * grows every box into a larger square, prop corners are round here, so route
 * planning keeps the diagonal passages a body really fits through.
 */
export function isCircleClear(
  position: { x: number; z: number },
  radius: number,
  world: WorldGeometry = PLAZA_GEOMETRY,
): boolean {
  if (!isInsideBounds(position, radius, world)) return false;
  const fountain = world.fountain;
  if (
    fountain &&
    Math.hypot(position.x - fountain.x, position.z - fountain.z) < fountain.radius + radius
  ) {
    return false;
  }
  const touches = (gapX: number, gapZ: number): boolean =>
    Math.max(0, gapX) ** 2 + Math.max(0, gapZ) ** 2 < radius * radius;
  for (const box of world.colliders) {
    if (box.label.startsWith('bench-')) continue;
    const gapX = Math.max(box.minX - position.x, position.x - box.maxX);
    const gapZ = Math.max(box.minZ - position.z, position.z - box.maxZ);
    if (touches(gapX, gapZ)) return false;
  }
  for (const bench of world.benches) {
    const dx = position.x - bench.position.x;
    const dz = position.z - bench.position.z;
    const cos = Math.cos(bench.rotation);
    const sin = Math.sin(bench.rotation);
    const gapX = Math.abs(dx * cos - dz * sin) - BENCH_FOOTPRINT.halfWidth;
    const gapZ = Math.abs(dx * sin + dz * cos) - BENCH_FOOTPRINT.halfDepth;
    if (touches(gapX, gapZ)) return false;
  }
  return true;
}

/** Oriented bench footprint expanded by the walking radius. */
function isInsideBenchFootprint(
  position: { x: number; z: number },
  bench: BenchTransform,
  radius: number,
): boolean {
  const dx = position.x - bench.position.x;
  const dz = position.z - bench.position.z;
  const cos = Math.cos(bench.rotation);
  const sin = Math.sin(bench.rotation);
  // Inverse of localToWorld: localX = dx*cos - dz*sin; localZ = dx*sin + dz*cos.
  const localX = dx * cos - dz * sin;
  const localZ = dx * sin + dz * cos;
  return (
    Math.abs(localX) < BENCH_FOOTPRINT.halfWidth + radius &&
    Math.abs(localZ) < BENCH_FOOTPRINT.halfDepth + radius
  );
}

/** Hard server-side clamp for values that arrive from an untrusted client. */
export function clampToWorld(
  position: { x: number; z: number },
  radius = PLAYER_RADIUS,
  world: WorldGeometry = PLAZA_GEOMETRY,
): { x: number; z: number } {
  const bounds = world.bounds;
  return {
    x: Math.min(Math.max(position.x, bounds.minX + radius), bounds.maxX - radius),
    z: Math.min(Math.max(position.z, bounds.minZ + radius), bounds.maxZ - radius),
  };
}

/**
 * Squared distance from `point` to the segment `a`→`b`. Used by the room to
 * reject a movement step whose straight path would cross a seated player even
 * if the step endpoint lands on the far side.
 */
export function segmentDistanceSq(
  point: { x: number; z: number },
  a: { x: number; z: number },
  b: { x: number; z: number },
): number {
  const abX = b.x - a.x;
  const abZ = b.z - a.z;
  const lengthSq = abX * abX + abZ * abZ;
  if (lengthSq < 1e-9) {
    const dx = point.x - a.x;
    const dz = point.z - a.z;
    return dx * dx + dz * dz;
  }

  const t = Math.max(0, Math.min(1, ((point.x - a.x) * abX + (point.z - a.z) * abZ) / lengthSq));
  const closestX = a.x + abX * t;
  const closestZ = a.z + abZ * t;
  const dx = point.x - closestX;
  const dz = point.z - closestZ;
  return dx * dx + dz * dz;
}

/**
 * True when a movement segment would enter or deepen a seated player's
 * separation circle. A player who already overlaps may leave (the segment must
 * not pass closer to the seated player than the current point) but cannot step
 * through the circle to the other side.
 */
export function stepEntersSeatedCircle(
  current: { x: number; z: number },
  next: { x: number; z: number },
  seated: { x: number; z: number },
  radius = PLAYER_COLLISION_RADIUS,
): boolean {
  const startDx = current.x - seated.x;
  const startDz = current.z - seated.z;
  const startDistanceSq = startDx * startDx + startDz * startDz;
  if (startDistanceSq < radius * radius) {
    return segmentDistanceSq(seated, current, next) < startDistanceSq - 1e-9;
  }
  return segmentDistanceSq(seated, current, next) < radius * radius;
}

/**
 * Moves one axis at a time so a blocked diagonal becomes a slide along the
 * wall instead of a dead stop. Shared by the client predictor and the room.
 */
export function moveWithCollision(
  current: { x: number; z: number },
  dx: number,
  dz: number,
  radius = PLAYER_RADIUS,
  world: WorldGeometry = PLAZA_GEOMETRY,
): { x: number; z: number } {
  let next = clampToWorld(current, radius, world);

  const nextX = next.x + dx;
  if (isWalkable({ x: nextX, z: next.z }, radius, world)) {
    next = { x: nextX, z: next.z };
  }

  const nextZ = next.z + dz;
  if (isWalkable({ x: next.x, z: nextZ }, radius, world)) {
    next = { x: next.x, z: nextZ };
  }

  return next;
}

/**
 * Two facing-aware circles approximate the standing body: a narrow front-back
 * depth (the shin contact plane) and the wider shoulder/hip span. The union is
 * `2 × HALF_WIDTH` wide and `2 × SHIN_DEPTH` deep. Both client prediction and
 * the room use this exact pair.
 */
export function standingColliderCircles(
  position: { x: number; z: number },
  rotation: number,
): readonly { x: number; z: number }[] {
  const offset = Math.max(0, CHARACTER_STANDING_HALF_WIDTH - PLAYER_RADIUS);
  const cos = Math.cos(rotation);
  const sin = Math.sin(rotation);
  return [
    { x: position.x + offset * cos, z: position.z - offset * sin },
    { x: position.x - offset * cos, z: position.z + offset * sin },
  ];
}

/** True when both standing collider circles are on walkable ground. */
export function isBodyWalkable(
  position: { x: number; z: number },
  rotation: number,
  radius = PLAYER_RADIUS,
  world: WorldGeometry = PLAZA_GEOMETRY,
): boolean {
  return standingColliderCircles(position, rotation).every((circle) =>
    isWalkable(circle, radius, world),
  );
}

/**
 * Axis-separated movement for the facing-aware standing body. It mirrors
 * `moveWithCollision` but checks both body circles, so a broadside approach to
 * a prop is blocked while a front-on approach can reach the contact plane.
 */
export function moveBodyWithCollision(
  current: { x: number; z: number },
  dx: number,
  dz: number,
  rotation: number,
  world: WorldGeometry = PLAZA_GEOMETRY,
): { x: number; z: number } {
  let next = clampToWorld(current, PLAYER_RADIUS, world);

  const nextX = { x: next.x + dx, z: next.z };
  if (isBodyWalkable(nextX, rotation, PLAYER_RADIUS, world)) {
    next = nextX;
  }

  const nextZ = { x: next.x, z: next.z + dz };
  if (isBodyWalkable(nextZ, rotation, PLAYER_RADIUS, world)) {
    next = nextZ;
  }

  return next;
}

/** Sample spacing for the straight line `moveBodyToReported` checks. */
const REPORTED_LINE_STEP = 0.05;

/**
 * The room's version of one movement step. A reported pose that is itself
 * walkable, at the end of a straight line that enters no prop, is taken as is,
 * so the room's copy follows a client round a corner that the axis-separated
 * step would snag on for good. Anything else moves like
 * `moveBodyWithCollision`.
 */
export function moveBodyToReported(
  current: { x: number; z: number },
  target: { x: number; z: number },
  rotation: number,
  world: WorldGeometry = PLAZA_GEOMETRY,
): { x: number; z: number } {
  const dx = target.x - current.x;
  const dz = target.z - current.z;
  if (isBodyWalkable(target, rotation, PLAYER_RADIUS, world)) {
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / REPORTED_LINE_STEP));
    let clear = true;
    for (let i = 1; clear && i < steps; i += 1) {
      const point = { x: current.x + (dx * i) / steps, z: current.z + (dz * i) / steps };
      clear = isCircleClear(point, PLAYER_RADIUS, world);
    }
    if (clear) return { x: target.x, z: target.z };
  }
  return moveBodyWithCollision(current, dx, dz, rotation, world);
}

/**
 * Eases a walking body's rotation toward `desired` (rad/s rate 12). With
 * `holdIfBlocked` the turn is skipped on a frame where it would turn a free
 * body into one that overlaps a prop: `moveBodyWithCollision` refuses every
 * step from an overlapping pose, so such a turn next to a corner would freeze
 * the avatar for good. The turn resumes as soon as the body has moved on.
 */
export function easeBodyRotation(
  position: { x: number; z: number },
  rotation: number,
  desired: number,
  deltaSeconds: number,
  world: WorldGeometry = PLAZA_GEOMETRY,
  holdIfBlocked = false,
): number {
  const difference = Math.atan2(Math.sin(desired - rotation), Math.cos(desired - rotation));
  const next = rotation + difference * Math.min(1, deltaSeconds * 12);
  if (
    holdIfBlocked &&
    isBodyWalkable(position, rotation, PLAYER_RADIUS, world) &&
    !isBodyWalkable(position, next, PLAYER_RADIUS, world)
  ) {
    return rotation;
  }
  return next;
}

/**
 * Seated blocking shape: the body circle at the seat plus a forward leg circle.
 * The seated clip reaches forward about `CHARACTER_SEATED_LEG_REACH` from the
 * hip; another player cannot walk through the shins.
 */
export function seatedObstacleCircles(
  seatPosition: { x: number; z: number },
  seatRotation: number,
): readonly { x: number; z: number; radius: number }[] {
  const cos = Math.cos(seatRotation);
  const sin = Math.sin(seatRotation);
  return [
    { x: seatPosition.x, z: seatPosition.z, radius: PLAYER_COLLISION_RADIUS },
    {
      x: seatPosition.x + sin * CHARACTER_SEATED_LEG_REACH,
      z: seatPosition.z + cos * CHARACTER_SEATED_LEG_REACH,
      radius: CHARACTER_SEATED_LEG_RADIUS,
    },
  ];
}
