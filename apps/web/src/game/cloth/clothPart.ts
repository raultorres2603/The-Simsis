import type { BodyRig } from '../wardrobe/bodyRig';
import * as THREE from 'three';
import { bodyCapsules, poseCapsules, type BodyCapsule, type CapsuleName } from './bodyCapsules';
import type { BoundPart } from './clothBinding';
import { CAPSULE_SIZE, createColliders, type ClothColliders } from './clothColliders';
import type { ClothPartKind } from './clothFile';
import { createClothModel } from './clothModel';
import type { ClothSkeleton } from './clothSkeleton';
import type { Fabric } from './fabrics';
import { XpbdCloth, type ClothPose, type ClothSolver } from './xpbdSolver';

/** How the body rests: on its feet, on a seat or on its back. */
export type BodySupport = 'feet' | 'seat' | 'back';

/** How far each kind of part may swing: share of its length and most metres. */
const SWING: Readonly<Record<ClothPartKind, readonly [number, number]>> = {
  skirt: [0.5, 0.35],
  coat: [0.6, 0.4],
  hem: [0.35, 0.12],
  ends: [0.6, 0.35],
  legLeft: [0.3, 0.08],
  legRight: [0.3, 0.08],
  sleeveLeft: [0.3, 0.07],
  sleeveRight: [0.3, 0.07],
};

const AROUND_LEGS: readonly CapsuleName[] = [
  'pelvis',
  'waist',
  'thighLeft',
  'thighRight',
  'calfLeft',
  'calfRight',
  'footLeft',
  'footRight',
  'forearmLeft',
  'forearmRight',
];
const CAPSULES: Readonly<Record<ClothPartKind, readonly CapsuleName[]>> = {
  skirt: AROUND_LEGS,
  coat: AROUND_LEGS,
  hem: [...AROUND_LEGS, 'chest'],
  ends: [...AROUND_LEGS, 'chest'],
  legLeft: ['thighLeft', 'calfLeft'],
  legRight: ['thighRight', 'calfRight'],
  sleeveLeft: ['armLeft', 'forearmLeft', 'pelvis', 'waist', 'chest'],
  sleeveRight: ['armRight', 'forearmRight', 'pelvis', 'waist', 'chest'],
};

/** Centimetres to the body from which a fabric starts to be loose, and is entirely. */
const LOOSE = [0.8, 4] as const;
/**
 * Centimetres of the clothes under a part that is worn over others. A hem lies on the trousers, so
 * it only moves outwards.
 */
const UNDER: Partial<Record<ClothPartKind, number>> = { coat: 2.5, hem: Infinity, ends: 2.5 };
/** Room between the skin and the cloth, in metres: the triangles of the skin are flat. */
const SKIN_ROOM = 0.008;
/** Bind units: a leg of a usual width, to know how much a flat cell cuts into it. */
const LIMB_RADIUS = 7;
/** Metres in a frame that count as rest, and the seconds of it before the cloth sleeps. */
const STILL_SPEED = 0.025;
const STILL_SECONDS = 0.6;
/** Metres a limb moves before the cloth wakes. */
const WAKE = 0.008;
/** How much less on the bones or on the cloth counts as the same. */
const SAME_BLEND = 0.02;
/** The seat found under the thighs, in metres. `least` is the length of a thigh seen from above. */
const SEAT = { behind: 0.18, side: 0.3, depth: 0.2, least: 0.25 } as const;

export interface ClothFrame {
  readonly delta: number;
  readonly support: BodySupport;
  /** Height of the ground in the world. */
  readonly ground: number;
}

/** The particles of one loose part of a garment, for one character. */
export class ClothPart {
  private readonly solver: ClothSolver;
  private readonly colliders: ClothColliders;
  private readonly capsules: readonly BodyCapsule[];
  private readonly targets: Float32Array;
  private readonly normals: Float32Array;
  private readonly pose: ClothPose;
  private readonly drawn: Float32Array;
  /** Turn that takes the rest frame of each particle to the axes, row by row. */
  private readonly restFrames: Float32Array;
  private readonly drawnBefore: Float32Array;
  private readonly slept: Float32Array;
  /** The matrices of the particles seen from the hips, while it sleeps. */
  private readonly frozen: Float32Array;
  private readonly frames: Float32Array;
  private readonly hips: number;
  /** Where the numbers of these capsules start. The thighs are missing in a sleeve. */
  private readonly forearms: readonly number[];
  private readonly thighs: readonly number[];
  private stillFor = 0;
  private isAsleep = false;
  private blendBefore = 0;
  /** 1 when the frames of the grid look away from the body. */
  private readonly outward: number;

  constructor(
    private readonly part: BoundPart,
    rig: BodyRig,
    fabric: Fabric,
    /** Metres per bind unit of this character. */
    private readonly scale: number,
    stepSeconds: number,
  ) {
    const { places, columns, rows, isRing } = part;
    const count = columns * rows;
    const known = bodyCapsules(rig);
    this.capsules = CAPSULES[part.kind].map((name) => known.get(name)!);
    const { reach, backstop } = swingRoom(part, this.capsules, scale);
    const margin = bodyMargins(part, this.capsules, scale);
    const metres = places.map((value) => value * scale);
    this.solver = new XpbdCloth(
      createClothModel({ columns, rows, isRing, places: metres, reach, backstop, margin, fabric }),
      { stepSeconds, drag: fabric.drag, friction: fabric.friction },
      this.capsules.length,
    );
    this.colliders = createColliders(this.capsules.length, 1);
    this.targets = new Float32Array(count * 3);
    this.normals = new Float32Array(count * 3);
    this.pose = {
      targets: this.targets,
      normals: this.normals,
      colliders: this.colliders,
    };
    this.drawn = new Float32Array(count * 3);
    this.slept = new Float32Array(this.capsules.length * CAPSULE_SIZE);
    this.frozen = new Float32Array(count * 16);
    this.restFrames = new Float32Array(count * 9);
    this.frames = new Float32Array(count * 9);
    this.drawnBefore = new Float32Array(count * 3);
    this.hips = rig.boneIndex.get('Hips')! * 16;
    const startOf = (limb: string) =>
      this.capsules.flatMap(({ name }, i) => (name.startsWith(limb) ? i * CAPSULE_SIZE : []));
    this.forearms = part.kind.startsWith('sleeve') ? [] : startOf('forearm');
    this.thighs = startOf('thigh');
    writeFrames(part, places, this.restFrames);
    this.outward = facesOut(part, this.restFrames) ? 1 : -1;
  }

  get particles(): number {
    return this.part.columns * this.part.rows;
  }

  /** Where it is, for the bench. Asleep it is where it went to sleep. */
  view() {
    return { drawn: this.drawn, capsules: this.colliders.capsules, size: this.part };
  }

  reset(): void {
    this.solver.reset();
    this.isAsleep = false;
    this.stillFor = 0;
  }

  /** `bones` has the matrices of the body. Returns the steps taken: 0 while it sleeps. */
  update(bones: Float32Array, frame: ClothFrame, blend: number, skeleton: ClothSkeleton): number {
    const { colliders, capsules } = this;
    poseCapsules(capsules, bones, this.scale, colliders.capsules);
    if (this.isAsleep && this.isBlendedAs(blend) && !this.hasMoved()) {
      this.follow(bones, skeleton);
      return 0;
    }
    if (this.isAsleep) {
      this.isAsleep = false;
      colliders.capsulesBefore.set(colliders.capsules);
    }
    this.poseTargets(bones);
    this.setSupport(frame);
    const steps = this.solver.advance(frame.delta, this.pose);
    this.solver.draw(this.pose, this.drawn);
    this.writeMatrices(skeleton);
    if (blend < 1) this.blendToBones(bones, skeleton, 1 - blend);
    if (this.isStill(frame.delta, blend)) this.sleep(bones, skeleton);
    return steps;
  }

  private isBlendedAs(blend: number): boolean {
    return Math.abs(blend - this.blendBefore) < SAME_BLEND;
  }

  private hasMoved(): boolean {
    const { capsules } = this.colliders;
    for (let i = 0; i < capsules.length; i += 4) {
      const x = capsules[i]! - this.slept[i]!;
      const y = capsules[i + 1]! - this.slept[i + 1]!;
      const z = capsules[i + 2]! - this.slept[i + 2]!;
      if (x * x + y * y + z * z > WAKE * WAKE) return true;
    }
    return false;
  }

  /** Where the animation has the cloth: skinned as the garment itself. */
  private poseTargets(bones: Float32Array): void {
    const { targets, normals, frames, part, outward } = this;
    const { places, bones: joints, weights } = part;
    for (let i = 0; i < weights.length / 4; i += 1) {
      const p = i * 3;
      const px = places[p]!;
      const py = places[p + 1]!;
      const pz = places[p + 2]!;
      let x = 0;
      let y = 0;
      let z = 0;
      for (let k = i * 4; k < i * 4 + 4; k += 1) {
        const w = weights[k]!;
        if (w === 0) break;
        const m = joints[k]! * 16;
        x += w * (bones[m]! * px + bones[m + 4]! * py + bones[m + 8]! * pz + bones[m + 12]!);
        y += w * (bones[m + 1]! * px + bones[m + 5]! * py + bones[m + 9]! * pz + bones[m + 13]!);
        z += w * (bones[m + 2]! * px + bones[m + 6]! * py + bones[m + 10]! * pz + bones[m + 14]!);
      }
      targets[p] = x;
      targets[p + 1] = y;
      targets[p + 2] = z;
    }
    writeFrames(part, targets, frames);
    for (let i = 0; i < normals.length / 3; i += 1)
      for (let k = 0; k < 3; k += 1) normals[i * 3 + k] = frames[i * 9 + 6 + k]! * outward;
  }

  /** The floor, the seat under the thighs, or what the back lies on. */
  private setSupport({ support, ground }: ClothFrame): void {
    const { colliders } = this;
    const { capsules: at, boxes } = colliders;
    colliders.floor = ground;
    colliders.boxCount = 0;
    if (support === 'feet') return;
    this.dropArms();
    if (support === 'back') {
      let lowest = Infinity;
      for (let i = 0; i < at.length; i += 4) lowest = Math.min(lowest, at[i + 1]! - at[i + 3]!);
      colliders.floor = lowest;
      return;
    }
    const [left, right] = this.thighs;
    if (left === undefined || right === undefined) return;
    const hipX = (at[left]! + at[right]!) / 2;
    const hipZ = (at[left + 2]! + at[right + 2]!) / 2;
    const kneeX = (at[left + 4]! + at[right + 4]!) / 2;
    const kneeZ = (at[left + 6]! + at[right + 6]!) / 2;
    const length = Math.hypot(kneeX - hipX, kneeZ - hipZ);
    // Still on the way down or up: the thighs are not on anything yet.
    if (length < SEAT.least) return;
    const [sin, cos] = [(kneeX - hipX) / length, (kneeZ - hipZ) / length];
    const top = Math.min(
      at[left + 1]! - at[left + 3]!,
      at[right + 1]! - at[right + 3]!,
      at[left + 5]! - at[left + 7]!,
      at[right + 5]! - at[right + 7]!,
    );
    const end = length - at[left + 7]!;
    const middle = (end - SEAT.behind) / 2;
    boxes[0] = hipX + sin * middle;
    boxes[1] = top - SEAT.depth;
    boxes[2] = hipZ + cos * middle;
    boxes[3] = SEAT.side;
    boxes[4] = SEAT.depth;
    boxes[5] = (end + SEAT.behind) / 2;
    boxes[6] = sin;
    boxes[7] = cos;
    colliders.boxCount = 1;
  }

  /**
   * Hands that rest on a lap lie on the cloth: they would lift it, or catch it from below. A radius
   * under zero touches nothing.
   */
  private dropArms(): void {
    for (const at of this.forearms) {
      this.colliders.capsules[at + 3] = -1;
      this.colliders.capsules[at + 7] = -1;
    }
  }

  /** From rest to where each particle is, turned as the cloth around it. */
  private writeMatrices(skeleton: ClothSkeleton): void {
    const { part, drawn, frames, restFrames, scale } = this;
    const { places } = part;
    const out = skeleton.boneMatrices!;
    writeFrames(part, drawn, frames);
    for (let i = 0; i < drawn.length / 3; i += 1) {
      const f = i * 9;
      const p = i * 3;
      const o = skeleton.offsetOf(part.first + i);
      for (let row = 0; row < 3; row += 1) {
        let moved = 0;
        for (let column = 0; column < 3; column += 1) {
          const turn =
            (frames[f + row]! * restFrames[f + column]! +
              frames[f + 3 + row]! * restFrames[f + 3 + column]! +
              frames[f + 6 + row]! * restFrames[f + 6 + column]!) *
            scale;
          out[o + column * 4 + row] = turn;
          moved += turn * places[p + column]!;
        }
        out[o + 12 + row] = drawn[p + row]! - moved;
      }
      out[o + 3] = 0;
      out[o + 7] = 0;
      out[o + 11] = 0;
      out[o + 15] = 1;
    }
  }

  /** Takes each cell towards the bones of the garment: with `share` 1 it is skinned as on Low. */
  private blendToBones(bones: Float32Array, skeleton: ClothSkeleton, share: number): void {
    const out = skeleton.boneMatrices!;
    const { bones: joints, weights, first } = this.part;
    for (let i = 0; i < this.particles; i += 1) {
      const o = skeleton.offsetOf(first + i);
      for (let e = 0; e < 16; e += 1) out[o + e]! *= 1 - share;
      for (let k = i * 4; k < i * 4 + 4; k += 1) {
        const weight = weights[k]! * share;
        const m = joints[k]! * 16;
        for (let e = 0; weight > 0 && e < 16; e += 1) out[o + e]! += bones[m + e]! * weight;
      }
    }
  }

  private isStill(delta: number, blend: number): boolean {
    const { drawn, drawnBefore } = this;
    let most = 0;
    for (let i = 0; i < drawn.length; i += 1)
      most = Math.max(most, Math.abs(drawn[i]! - drawnBefore[i]!));
    drawnBefore.set(drawn);
    // A number that is not one would stay in the cloth for good.
    if (Number.isNaN(most)) this.solver.reset();
    const isAtRest = most <= STILL_SPEED * delta && this.isBlendedAs(blend);
    this.stillFor = isAtRest ? this.stillFor + delta : 0;
    this.blendBefore = blend;
    return this.stillFor > STILL_SECONDS;
  }

  private sleep(bones: Float32Array, skeleton: ClothSkeleton): void {
    this.isAsleep = true;
    this.stillFor = 0;
    this.slept.set(this.colliders.capsules);
    hipsMatrix.fromArray(bones, this.hips).invert();
    for (let i = 0; i < this.particles; i += 1) {
      const from = skeleton.offsetOf(this.part.first + i);
      cellMatrix.fromArray(skeleton.boneMatrices!, from).premultiply(hipsMatrix);
      cellMatrix.toArray(this.frozen, i * 16);
    }
  }

  /** Asleep it is a stiff piece on the hips. */
  private follow(bones: Float32Array, skeleton: ClothSkeleton): void {
    hipsMatrix.fromArray(bones, this.hips);
    for (let i = 0; i < this.particles; i += 1) {
      cellMatrix.fromArray(this.frozen, i * 16).premultiply(hipsMatrix);
      cellMatrix.toArray(skeleton.boneMatrices!, skeleton.offsetOf(this.part.first + i));
    }
  }
}

const hipsMatrix = new THREE.Matrix4();
const cellMatrix = new THREE.Matrix4();

type Grid = Pick<BoundPart, 'columns' | 'rows' | 'isRing'>;

/** For each particle, three axes: down the cloth, across it and out of it. */
function writeFrames({ columns, rows, isRing }: Grid, at: Float32Array, out: Float32Array): void {
  for (let row = 0; row < rows; row += 1) {
    const above = Math.max(0, row - 1) * columns;
    const below = Math.min(rows - 1, row + 1) * columns;
    for (let column = 0; column < columns; column += 1) {
      const before = isRing ? (column + columns - 1) % columns : Math.max(0, column - 1);
      const after = isRing ? (column + 1) % columns : Math.min(columns - 1, column + 1);
      const here = row * columns;
      const [a, b] = [(here + before) * 3, (here + after) * 3];
      const [c, d] = [(above + column) * 3, (below + column) * 3];
      const ux = at[b]! - at[a]!;
      const uy = at[b + 1]! - at[a + 1]!;
      const uz = at[b + 2]! - at[a + 2]!;
      let dx = at[d]! - at[c]!;
      let dy = at[d + 1]! - at[c + 1]!;
      let dz = at[d + 2]! - at[c + 2]!;
      const down = 1 / (Math.sqrt(dx * dx + dy * dy + dz * dz) || 1);
      dx *= down;
      dy *= down;
      dz *= down;
      let nx = uy * dz - uz * dy;
      let ny = uz * dx - ux * dz;
      let nz = ux * dy - uy * dx;
      const normal = 1 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1);
      nx *= normal;
      ny *= normal;
      nz *= normal;
      const o = (here + column) * 9;
      out[o] = dx;
      out[o + 1] = dy;
      out[o + 2] = dz;
      out[o + 3] = ny * dz - nz * dy;
      out[o + 4] = nz * dx - nx * dz;
      out[o + 5] = nx * dy - ny * dx;
      out[o + 6] = nx;
      out[o + 7] = ny;
      out[o + 8] = nz;
    }
  }
}

/** Whether the frames look away from the middle of the grid. */
function facesOut({ places }: BoundPart, frames: Float32Array): boolean {
  const count = places.length / 3;
  const middle = [0, 0, 0];
  for (let i = 0; i < places.length; i += 1) middle[i % 3]! += places[i]! / count;
  let out = 0;
  for (let i = 0; i < count; i += 1)
    for (let k = 0; k < 3; k += 1)
      out += (places[i * 3 + k]! - middle[k]!) * frames[i * 9 + 6 + k]!;
  return out > 0;
}

/** How far each particle may go from the animation, and how far in, in metres. */
function swingRoom(part: BoundPart, capsules: readonly BodyCapsule[], scale: number) {
  const { columns, places, gaps, kind } = part;
  // Trousers are tight on a knee that bends, however wide they are: they hang from there.
  const calf = kind.startsWith('leg') && capsules.find(({ name }) => name.startsWith('calf'));
  const top = calf ? calf.a.y : Infinity;
  const [share, most] = SWING[kind];
  const reach = new Float32Array(gaps.length);
  const backstop = new Float32Array(gaps.length);
  const hanging = new Float32Array(gaps.length);
  for (let i = 0; i < gaps.length; i += 1) {
    backstop[i] = Math.max(0, gaps[i]! - (UNDER[kind] ?? 0)) * scale;
    if (i < columns || places[i * 3 + 1]! > top) continue;
    const above = i - columns;
    let squared = 0;
    for (let k = 0; k < 3; k += 1) squared += (places[i * 3 + k]! - places[above * 3 + k]!) ** 2;
    const loose = kind === 'ends' ? 1 : THREE.MathUtils.smoothstep(gaps[i]!, LOOSE[0], LOOSE[1]);
    // Only what is loose adds to the swing: a tube skirt stays where the legs are.
    hanging[i] = hanging[above]! + Math.sqrt(squared) * scale * loose;
    reach[i] = Math.min(share * hanging[i]!, most);
  }
  return { reach, backstop };
}

/**
 * How far each particle stays from the capsules, in metres: enough for the flat cells between
 * particles to clear a round leg, but never more than there is at rest.
 */
function bodyMargins(part: BoundPart, capsules: readonly BodyCapsule[], scale: number) {
  const { columns, places } = part;
  const margin = new Float32Array(places.length / 3);
  const point = new THREE.Vector3();
  const beside = new THREE.Vector3();
  const axis = new THREE.Vector3();
  for (let i = 0; i < margin.length; i += 1) {
    const next = i % columns === columns - 1 ? i - 1 : i + 1;
    const below = i + columns < margin.length ? i + columns : i - columns;
    point.fromArray(places, i * 3);
    // A knee is round both ways, so the cells cut into it along the cloth too.
    const width = beside.fromArray(places, next * 3).distanceToSquared(point);
    const height = beside.fromArray(places, below * 3).distanceToSquared(point);
    let room = SKIN_ROOM / scale + (width + height) / (8 * LIMB_RADIUS);
    for (const { a, b, radiusA, radiusB } of capsules) {
      axis.subVectors(b, a);
      point.fromArray(places, i * 3).sub(a);
      const t = THREE.MathUtils.clamp(point.dot(axis) / axis.lengthSq(), 0, 1);
      const radius = THREE.MathUtils.lerp(radiusA, radiusB, t);
      room = Math.min(room, point.addScaledVector(axis, -t).length() - radius);
    }
    margin[i] = room * scale;
  }
  return margin;
}
