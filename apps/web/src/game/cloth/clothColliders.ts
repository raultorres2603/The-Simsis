/** TASK-096: what a cloth cannot go through. Plain numbers, in metres of the world. */

/** Numbers of one capsule in `ClothColliders.capsules`: both ends, each with its radius. */
export const CAPSULE_SIZE = 8;
/** Numbers of one box: centre, half sizes and the sine and cosine of its turn about the vertical. */
export const BOX_SIZE = 8;

export interface ClothColliders {
  /** Of the body: `ax ay az ra bx by bz rb`. */
  readonly capsules: Float32Array;
  /** The same capsules where the last frame left them. */
  readonly capsulesBefore: Float32Array;
  /** Height of the floor. -Infinity without one. */
  floor: number;
  /** A seat, a mattress: `x y z halfX halfY halfZ sin cos`. */
  readonly boxes: Float32Array;
  /** How many of the boxes are there. */
  boxCount: number;
}

export function createColliders(capsules: number, boxes: number): ClothColliders {
  return {
    capsules: new Float32Array(capsules * CAPSULE_SIZE),
    capsulesBefore: new Float32Array(capsules * CAPSULE_SIZE),
    floor: -Infinity,
    boxes: new Float32Array(boxes * BOX_SIZE),
    boxCount: 0,
  };
}

/** The particles a collider may move. */
export interface Particles {
  readonly positions: Float32Array;
  /** Where they were when the step began. */
  readonly before: Float32Array;
  /** 1 for the ones that something else holds. */
  readonly fixed: Uint8Array;
  /** Metres each one keeps from the capsules, under 0 for the ones that start inside. */
  readonly margin: Float32Array;
}

/** Overlapping capsules push into each other: this many rounds leave nothing inside. */
const ROUNDS = 6;
/** Pushed this much further than needed, so that rounding leaves nothing inside. */
const SKIN = 1e-5;
/** End a, radius, axis, growth of the radius, 1 / length², travel of a, travel of b. */
const NOW_SIZE = 15;

/** The capsules of a body at one step, between where the last frame and this one have them. */
export class CapsuleSet {
  private readonly now: Float32Array;
  /** A sphere around each capsule, `x y z` and radius: most of the cloth is far from most of them. */
  private readonly spheres: Float32Array;

  constructor(readonly count: number) {
    this.now = new Float32Array(count * NOW_SIZE);
    this.spheres = new Float32Array(count * 4);
  }

  /** `at` of the way to this frame, after a step that covered `share` of it. */
  moveTo({ capsules, capsulesBefore }: ClothColliders, at: number, share: number): void {
    const { now, spheres } = this;
    for (let i = 0; i < this.count; i += 1) {
      const c = i * CAPSULE_SIZE;
      const n = i * NOW_SIZE;
      let squared = 0;
      for (let k = 0; k < 3; k += 1) {
        const moveA = capsules[c + k]! - capsulesBefore[c + k]!;
        const moveB = capsules[c + 4 + k]! - capsulesBefore[c + 4 + k]!;
        const a = capsulesBefore[c + k]! + moveA * at;
        const axis = capsulesBefore[c + 4 + k]! + moveB * at - a;
        now[n + k] = a;
        now[n + 4 + k] = axis;
        now[n + 9 + k] = moveA * share;
        now[n + 12 + k] = moveB * share;
        squared += axis * axis;
        spheres[i * 4 + k] = a + axis / 2;
      }
      now[n + 3] = capsules[c + 3]!;
      now[n + 7] = capsules[c + 7]! - capsules[c + 3]!;
      now[n + 8] = squared > 0 ? 1 / squared : 0;
      const radius = Math.max(capsules[c + 3]!, capsules[c + 7]!);
      spheres[i * 4 + 3] = Math.sqrt(squared) / 2 + radius;
    }
  }

  /** What touches a capsule is dragged along with it by the friction. */
  pushOut(particles: Particles, friction: number): void {
    const { spheres, count } = this;
    const { positions, fixed, margin } = particles;
    for (let i = 0; i < fixed.length; i += 1) {
      if (fixed[i] === 1) continue;
      const p = i * 3;
      let last = -1;
      // Until every capsule in a row lets it be, starting after the last one that pushed.
      for (
        let c = 0, tests = 0;
        tests < ROUNDS * count;
        tests += 1, c = c + 1 === count ? 0 : c + 1
      ) {
        if (c === last) break;
        const x = positions[p]! - spheres[c * 4]!;
        const y = positions[p + 1]! - spheres[c * 4 + 1]!;
        const z = positions[p + 2]! - spheres[c * 4 + 2]!;
        const near = spheres[c * 4 + 3]! + margin[i]!;
        const isNear = x * x + y * y + z * z < near * near;
        if (isNear && this.pushOne(particles, i, c * NOW_SIZE, friction)) last = c;
        else if (last < 0 && c + 1 === count) break;
      }
    }
  }

  private pushOne(particles: Particles, i: number, n: number, friction: number): boolean {
    const { positions, before, margin } = particles;
    const p = i * 3;
    const { now } = this;
    const px = positions[p]! - now[n]!;
    const py = positions[p + 1]! - now[n + 1]!;
    const pz = positions[p + 2]! - now[n + 2]!;
    const ux = now[n + 4]!;
    const uy = now[n + 5]!;
    const uz = now[n + 6]!;
    const along = (px * ux + py * uy + pz * uz) * now[n + 8]!;
    const t = along < 0 ? 0 : along > 1 ? 1 : along;
    const x = px - ux * t;
    const y = py - uy * t;
    const z = pz - uz * t;
    const radius = now[n + 3]! + now[n + 7]! * t + margin[i]!;
    const squared = x * x + y * y + z * z;
    if (radius <= 0 || squared >= radius * radius) return false;
    const distance = Math.sqrt(squared);
    const depth = radius - distance + SKIN;
    // On the axis itself any way out is good.
    const nx = distance > 1e-6 ? x / distance : 1;
    const ny = distance > 1e-6 ? y / distance : 0;
    const nz = distance > 1e-6 ? z / distance : 0;
    positions[p]! += nx * depth;
    positions[p + 1]! += ny * depth;
    positions[p + 2]! += nz * depth;
    // Along the surface, and relative to it: the leg has moved in this step too.
    let sx = positions[p]! - before[p]! - now[n + 9]! * (1 - t) - now[n + 12]! * t;
    let sy = positions[p + 1]! - before[p + 1]! - now[n + 10]! * (1 - t) - now[n + 13]! * t;
    let sz = positions[p + 2]! - before[p + 2]! - now[n + 11]! * (1 - t) - now[n + 14]! * t;
    const out = sx * nx + sy * ny + sz * nz;
    sx -= out * nx;
    sy -= out * ny;
    sz -= out * nz;
    const slid = Math.sqrt(sx * sx + sy * sy + sz * sz);
    if (slid < 1e-9) return true;
    const grip = Math.min(1, (friction * depth) / slid);
    positions[p]! -= sx * grip;
    positions[p + 1]! -= sy * grip;
    positions[p + 2]! -= sz * grip;
    return true;
  }
}

/** The floor and the boxes. They go before the body, which must never show through the cloth. */
export function pushOutOfBoxes(
  { positions, before, fixed }: Particles,
  colliders: ClothColliders,
  friction: number,
): void {
  const { floor, boxes, boxCount } = colliders;
  if (floor === -Infinity && boxCount === 0) return;
  const grip = Math.min(1, friction * 2);
  for (let i = 0; i < fixed.length; i += 1) {
    if (fixed[i] === 1) continue;
    const p = i * 3;
    if (positions[p + 1]! < floor) {
      positions[p + 1] = floor;
      positions[p]! += (before[p]! - positions[p]!) * grip;
      positions[p + 2]! += (before[p + 2]! - positions[p + 2]!) * grip;
    }
    for (let b = 0; b < boxCount * BOX_SIZE; b += BOX_SIZE) pushOutOfBox(positions, p, boxes, b);
  }
}

/** Out by the nearest side, but never downwards: under a seat there is no way out. */
function pushOutOfBox(positions: Float32Array, p: number, boxes: Float32Array, b: number): void {
  const y = positions[p + 1]! - boxes[b + 1]!;
  const halfY = boxes[b + 4]!;
  if (Math.abs(y) >= halfY) return;
  const dx = positions[p]! - boxes[b]!;
  const dz = positions[p + 2]! - boxes[b + 2]!;
  const sin = boxes[b + 6]!;
  const cos = boxes[b + 7]!;
  const x = dx * cos - dz * sin;
  const z = dx * sin + dz * cos;
  const outX = boxes[b + 3]! - Math.abs(x);
  const outZ = boxes[b + 5]! - Math.abs(z);
  if (outX <= 0 || outZ <= 0) return;
  const up = halfY - y;
  if (up <= outX && up <= outZ) {
    positions[p + 1]! += up;
    return;
  }
  const mx = outX < outZ ? Math.sign(x) * outX : 0;
  const mz = outX < outZ ? 0 : Math.sign(z) * outZ;
  positions[p]! += mx * cos + mz * sin;
  positions[p + 2]! += mz * cos - mx * sin;
}
