import * as THREE from 'three';

/**
 * TASK-059 selective Verlet cloth for skirt and dress hems.
 *
 * A cylindrical particle grid (`columns` around, `rows` from the waist down)
 * with structural, shear and bending distance constraints. The waist row is
 * pinned to an animated anchor (the hips bone); the rest follows Verlet
 * integration with damping and gravity, a weak pull back to the tailored rest
 * shape (so pleats and flare survive), and capsule collisions against the legs.
 *
 * Deterministic: a fixed timestep, a fixed constraint order and no random
 * input. `kinematic()` is the cheap fallback (Low tier, out of budget): the
 * rest shape follows the anchor and is only pushed out of the legs.
 */

export interface CapsuleCollider {
  readonly a: THREE.Vector3;
  readonly b: THREE.Vector3;
  readonly radius: number;
}

/**
 * Optional blend of the rest target toward extra anchors (the thighs), as
 * linear-blend skinning of the tailored shape: `weights` holds one weight per
 * particle and anchor (`particles * anchors.length`); the hips anchor keeps the
 * remainder. Lets a skirt drape over raised thighs when seated.
 */
export interface ClothSkin {
  readonly anchors: readonly THREE.Matrix4[];
  readonly weights: Float32Array;
  /** Optional per-anchor rest shapes (same layout as the cloth rest). */
  readonly rests?: readonly Float32Array[];
}

export interface ClothOptions {
  readonly columns: number;
  readonly rows: number;
  /** Rest positions in the anchor's local space, row-major (`rows * columns * 3`). */
  readonly rest: Float32Array;
  readonly iterations: number;
  /** Velocity kept per step (0..1). */
  readonly damping: number;
  /** Gravity in metres per second squared (world -Y), already in world units. */
  readonly gravity: number;
  /** Fraction of the distance back to the rest shape removed each step (0..1). */
  readonly shapeStiffness: number;
}

const MAX_STEPS_PER_FRAME = 3;
const TELEPORT_DISTANCE = 1.5;

const tmpA = new THREE.Vector3();
const tmpB = new THREE.Vector3();
const tmpP = new THREE.Vector3();
const tmpClosest = new THREE.Vector3();
const tmpAnchorPos = new THREE.Vector3();

export class VerletCloth {
  readonly columns: number;
  readonly rows: number;
  /** World positions, `rows * columns * 3`. */
  readonly positions: Float32Array;
  private readonly previous: Float32Array;
  private readonly target: Float32Array;
  /** Per particle: total skin weight toward the extra anchors (0 = pure cloth). */
  private readonly blend: Float32Array;
  private readonly rest: Float32Array;
  private readonly constraintA: Uint16Array;
  private readonly constraintB: Uint16Array;
  private readonly restLength: Float32Array;
  private iterations: number;
  private readonly damping: number;
  private readonly gravity: number;
  private readonly shapeStiffness: number;
  private accumulator = 0;
  private seeded = false;
  private readonly lastAnchor = new THREE.Vector3();
  stepCount = 0;

  constructor(options: ClothOptions) {
    const { columns, rows, rest } = options;
    if (rest.length !== columns * rows * 3) {
      throw new Error(`cloth rest has ${rest.length / 3} particles, expected ${columns * rows}`);
    }
    this.columns = columns;
    this.rows = rows;
    this.rest = rest;
    this.positions = new Float32Array(rest.length);
    this.previous = new Float32Array(rest.length);
    this.target = new Float32Array(rest.length);
    this.blend = new Float32Array(columns * rows);
    this.iterations = options.iterations;
    this.damping = options.damping;
    this.gravity = options.gravity;
    this.shapeStiffness = options.shapeStiffness;

    const pairs: [number, number][] = [];
    const id = (r: number, c: number) => r * columns + (((c % columns) + columns) % columns);
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < columns; c += 1) {
        pairs.push([id(r, c), id(r, c + 1)]); // around
        if (r + 1 < rows) {
          pairs.push([id(r, c), id(r + 1, c)]); // down
          pairs.push([id(r, c), id(r + 1, c + 1)]); // shear
          pairs.push([id(r, c + 1), id(r + 1, c)]); // shear
        }
        if (r + 2 < rows) pairs.push([id(r, c), id(r + 2, c)]); // bend
      }
    }
    this.constraintA = new Uint16Array(pairs.map((pair) => pair[0]));
    this.constraintB = new Uint16Array(pairs.map((pair) => pair[1]));
    this.restLength = new Float32Array(pairs.length);
    for (let i = 0; i < pairs.length; i += 1) {
      const a = pairs[i]![0] * 3;
      const b = pairs[i]![1] * 3;
      this.restLength[i] = Math.hypot(
        rest[a]! - rest[b]!,
        rest[a + 1]! - rest[b + 1]!,
        rest[a + 2]! - rest[b + 2]!,
      );
    }
  }

  get particleCount(): number {
    return this.columns * this.rows;
  }

  get constraintCount(): number {
    return this.restLength.length;
  }

  setIterations(iterations: number): void {
    this.iterations = iterations;
  }

  /** Optional thigh blend of the rest target; see {@link ClothSkin}. */
  skin: ClothSkin | null = null;

  /** Writes the anchored rest shape into `target`; the length scale of `anchor` applies. */
  private computeTarget(anchor: THREE.Matrix4): void {
    const e = anchor.elements;
    const rest = this.rest;
    const out = this.target;
    const skin = this.skin;
    const extra = skin ? skin.anchors.length : 0;
    for (let i = 0, particle = 0; i < rest.length; i += 3, particle += 1) {
      const x = rest[i]!;
      const y = rest[i + 1]!;
      const z = rest[i + 2]!;
      const hx = e[0]! * x + e[4]! * y + e[8]! * z + e[12]!;
      const hy = e[1]! * x + e[5]! * y + e[9]! * z + e[13]!;
      const hz = e[2]! * x + e[6]! * y + e[10]! * z + e[14]!;
      let ox = hx;
      let oy = hy;
      let oz = hz;
      let total = 0;
      for (let j = 0; j < extra; j += 1) {
        const w = skin!.weights[particle * extra + j]!;
        if (w <= 0) continue;
        total += w;
        const m = skin!.anchors[j]!.elements;
        const alt = skin!.rests?.[j];
        const ax = alt ? alt[i]! : x;
        const ay = alt ? alt[i + 1]! : y;
        const az = alt ? alt[i + 2]! : z;
        ox += (m[0]! * ax + m[4]! * ay + m[8]! * az + m[12]! - hx) * w;
        oy += (m[1]! * ax + m[5]! * ay + m[9]! * az + m[13]! - hy) * w;
        oz += (m[2]! * ax + m[6]! * ay + m[10]! * az + m[14]! - hz) * w;
      }
      out[i] = ox;
      out[i + 1] = oy;
      out[i + 2] = oz;
      this.blend[particle] = total;
    }
  }

  /** Snaps the cloth to its rest shape around `anchor` (world from anchor-local). */
  reset(anchor: THREE.Matrix4): void {
    this.computeTarget(anchor);
    this.positions.set(this.target);
    this.previous.set(this.target);
    this.accumulator = 0;
    tmpAnchorPos.setFromMatrixPosition(anchor);
    this.lastAnchor.copy(tmpAnchorPos);
    this.seeded = true;
  }

  /**
   * Advances by a rendered frame of `delta` seconds at `hz` fixed steps per
   * second. Returns the number of steps run.
   */
  update(
    delta: number,
    hz: number,
    anchor: THREE.Matrix4,
    colliders: readonly CapsuleCollider[],
  ): number {
    tmpAnchorPos.setFromMatrixPosition(anchor);
    if (!this.seeded || tmpAnchorPos.distanceTo(this.lastAnchor) > TELEPORT_DISTANCE) {
      this.reset(anchor);
    }
    this.lastAnchor.copy(tmpAnchorPos);
    if (hz <= 0) {
      this.kinematic(anchor, colliders);
      return 0;
    }
    const step = 1 / hz;
    this.accumulator += Number.isFinite(delta) ? Math.max(0, delta) : 0;
    let steps = 0;
    while (this.accumulator >= step && steps < MAX_STEPS_PER_FRAME) {
      this.accumulator -= step;
      this.step(step, anchor, colliders);
      steps += 1;
    }
    if (steps === MAX_STEPS_PER_FRAME) this.accumulator = Math.min(this.accumulator, step);
    return steps;
  }

  /** One fixed step. Public for deterministic tests. */
  step(dt: number, anchor: THREE.Matrix4, colliders: readonly CapsuleCollider[]): void {
    if (!this.seeded) this.reset(anchor);
    this.computeTarget(anchor);
    const p = this.positions;
    const q = this.previous;
    const t = this.target;
    const pinned = this.columns * 3; // the waist row
    const gravityStep = this.gravity * dt * dt;

    for (let i = 0; i < p.length; i += 3) {
      if (i < pinned) {
        p[i] = t[i]!;
        p[i + 1] = t[i + 1]!;
        p[i + 2] = t[i + 2]!;
        q[i] = t[i]!;
        q[i + 1] = t[i + 1]!;
        q[i + 2] = t[i + 2]!;
        continue;
      }
      // Skinned (draped) particles follow their target much more firmly.
      const pull = this.shapeStiffness + (1 - this.shapeStiffness) * 0.6 * this.blend[i / 3]!;
      for (let k = 0; k < 3; k += 1) {
        const current = p[i + k]!;
        const velocity = (current - q[i + k]!) * this.damping;
        q[i + k] = current;
        let next = current + velocity;
        if (k === 1) next -= gravityStep;
        next += (t[i + k]! - next) * pull;
        p[i + k] = next;
      }
    }

    for (let iteration = 0; iteration < this.iterations; iteration += 1) {
      this.solveConstraints();
      this.collide(colliders);
    }
    if (this.iterations === 0) this.collide(colliders);
    this.stepCount += 1;
  }

  /** The kinematic fallback: rest shape on the anchor, pushed out of the legs. */
  kinematic(anchor: THREE.Matrix4, colliders: readonly CapsuleCollider[]): void {
    this.computeTarget(anchor);
    this.positions.set(this.target);
    this.previous.set(this.target);
    this.collide(colliders);
    this.seeded = true;
  }

  private solveConstraints(): void {
    const p = this.positions;
    const pinnedCount = this.columns;
    for (let i = 0; i < this.restLength.length; i += 1) {
      const ia = this.constraintA[i]!;
      const ib = this.constraintB[i]!;
      const a = ia * 3;
      const b = ib * 3;
      const dx = p[b]! - p[a]!;
      const dy = p[b + 1]! - p[a + 1]!;
      const dz = p[b + 2]! - p[a + 2]!;
      const length = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (length < 1e-9) continue;
      const wa = ia < pinnedCount ? 0 : 1;
      const wb = ib < pinnedCount ? 0 : 1;
      const total = wa + wb;
      if (total === 0) continue;
      const correction = (length - this.restLength[i]!) / (length * total);
      p[a] = p[a]! + dx * correction * wa;
      p[a + 1] = p[a + 1]! + dy * correction * wa;
      p[a + 2] = p[a + 2]! + dz * correction * wa;
      p[b] = p[b]! - dx * correction * wb;
      p[b + 1] = p[b + 1]! - dy * correction * wb;
      p[b + 2] = p[b + 2]! - dz * correction * wb;
    }
  }

  private collide(colliders: readonly CapsuleCollider[]): void {
    if (colliders.length === 0) return;
    const p = this.positions;
    const t = this.target;
    for (let i = this.columns * 3; i < p.length; i += 3) {
      tmpP.set(p[i]!, p[i + 1]!, p[i + 2]!);
      const draped = this.blend[i / 3]! > 0.2;
      for (const capsule of colliders) {
        tmpA.copy(capsule.a);
        tmpB.subVectors(capsule.b, capsule.a);
        const lengthSq = tmpB.lengthSq();
        const s =
          lengthSq > 1e-12
            ? THREE.MathUtils.clamp(tmpClosest.subVectors(tmpP, tmpA).dot(tmpB) / lengthSq, 0, 1)
            : 0;
        tmpClosest.copy(tmpA).addScaledVector(tmpB, s);
        const dx = tmpP.x - tmpClosest.x;
        const dy = tmpP.y - tmpClosest.y;
        const dz = tmpP.z - tmpClosest.z;
        const distance = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (distance < capsule.radius && distance > 1e-9) {
          // A draped particle leaves on its target's side (over the lap), not
          // through the nearest surface (under the thigh).
          const tx = t[i]! - tmpClosest.x;
          const ty = t[i + 1]! - tmpClosest.y;
          const tz = t[i + 2]! - tmpClosest.z;
          const targetDistance = Math.sqrt(tx * tx + ty * ty + tz * tz);
          if (draped && targetDistance > 1e-9 && dx * tx + dy * ty + dz * tz < 0) {
            const push = capsule.radius / targetDistance;
            tmpP.set(tmpClosest.x + tx * push, tmpClosest.y + ty * push, tmpClosest.z + tz * push);
          } else {
            const push = capsule.radius / distance;
            tmpP.set(tmpClosest.x + dx * push, tmpClosest.y + dy * push, tmpClosest.z + dz * push);
          }
        }
      }
      p[i] = tmpP.x;
      p[i + 1] = tmpP.y;
      p[i + 2] = tmpP.z;
    }
  }

  /** Largest constraint stretch relative to rest (0 = perfect), for tests and stats. */
  maxStretch(): number {
    const p = this.positions;
    let worst = 0;
    for (let i = 0; i < this.restLength.length; i += 1) {
      const a = this.constraintA[i]! * 3;
      const b = this.constraintB[i]! * 3;
      const length = Math.hypot(p[b]! - p[a]!, p[b + 1]! - p[a + 1]!, p[b + 2]! - p[a + 2]!);
      const rest = this.restLength[i]!;
      if (rest > 1e-9) worst = Math.max(worst, Math.abs(length - rest) / rest);
    }
    return worst;
  }
}
