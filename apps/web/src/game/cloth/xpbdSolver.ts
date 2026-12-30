import { CapsuleSet, pushOutOfBoxes, type ClothColliders, type Particles } from './clothColliders';

/**
 * TASK-096: cloth as particles held together by XPBD constraints (Macklin et al. 2016), with small
 * steps and one pass over the constraints in each (Macklin et al. 2019).
 *
 * Compliance is in physical units and is divided by the square of the step, so a fabric is about as
 * stiff on every quality although each one has its own step. Plain numbers only: nothing here knows
 * about three.js, characters or garments, and nothing is allocated after the constructor.
 */

/** What a cloth is made of. It never changes; several cloths may share one. */
export interface ClothModel {
  readonly count: number;
  /** 1 / kg. */
  readonly inverseMass: Float32Array;
  /** Pairs of particles that keep their distance: along the threads and across them. */
  readonly links: Uint16Array;
  readonly linkLength: Float32Array;
  /** m/N. */
  readonly linkCompliance: Float32Array;
  /** Three particles in a row (before, middle, after) that keep how much they are bent. */
  readonly bends: Uint16Array;
  /** Metres from the middle one to the point halfway between the others. */
  readonly bendHeight: Float32Array;
  /** m/N. */
  readonly bendCompliance: Float32Array;
  /** The particle each one hangs from, and how far from it the fabric lets it get. */
  readonly tether: Uint16Array;
  readonly tetherLength: Float32Array;
  /** The one it hangs from directly, always before it in the list, and the same limit to that one. */
  readonly above: Uint16Array;
  readonly aboveLength: Float32Array;
  /** How far a particle may be from where the animation has it, in metres. 0 sews it there. */
  readonly reach: Float32Array;
  /** How far behind that place, towards the body, it may be. Infinity where nothing is behind. */
  readonly backstop: Float32Array;
  /** Metres it keeps from the body; under 0 where the fabric starts closer than the capsules. */
  readonly margin: Float32Array;
}

/** Where the animation has the cloth and what it can touch, at the moment of a frame. */
export interface ClothPose {
  /** World places and outward directions, three numbers for each particle. */
  readonly targets: Float32Array;
  readonly normals: Float32Array;
  readonly colliders: ClothColliders;
}

export interface ClothSettings {
  readonly stepSeconds: number;
  /** Share of the speed lost each second, relative to the wearer. */
  readonly drag: number;
  readonly friction: number;
}

/** What draws the cloth needs from whoever solves it: the one place to put another solver. */
export interface ClothSolver {
  /** Advances to the pose of this frame and returns the steps taken. */
  advance(delta: number, pose: ClothPose): number;
  /** World places to draw in this frame, three numbers for each particle. */
  draw(pose: ClothPose, out: Float32Array): void;
  /** Forgets all motion: the next frame starts at rest in its pose. */
  reset(): void;
  /** Holds a particle at a place of the world until it is released. */
  hold(particle: number, x: number, y: number, z: number): void;
  release(particle: number): void;
}

const GRAVITY = 9.81;
/** A frame longer than this is a pause, not motion. */
const LONGEST_FRAME = 0.25;
/** Steps a frame may take: a slow device gets slower cloth, never a slower frame each time. */
const MOST_STEPS = 24;
/** Moving further than this in one frame is a change of place. */
const TELEPORT = 1;
/** No particle goes faster, in m/s: it would cross a leg between two steps. */
const TOP_SPEED = 9;
const SETTLE_SECONDS = 0.5;
const AIR_FOLLOWS = 0.5;
/**
 * How much of the way of the wearer the cloth makes with them. It feels the rest as inertia: with
 * all of it, one pass over the threads cannot pull a hem along with a jog, and it stretches.
 */
const CARRIED = 0.7;

export class XpbdCloth implements ClothSolver {
  readonly positions: Float32Array;
  private readonly before: Float32Array;
  /** How far from its pose each particle was one step ago. */
  private readonly offBefore: Float32Array;
  private readonly velocity: Float32Array;
  /** The pose the last frame ended in; the steps of a frame go from it to the new one. */
  private readonly from: Float32Array;
  private readonly target: Float32Array;
  private readonly held: Uint8Array;
  private readonly fixed: Uint8Array;
  /** Inverse masses, 0 for what is fixed. */
  private readonly weights: Float32Array;
  /** How much of its error each constraint corrects in a step, worked out when something changes. */
  private readonly linkGain: Float32Array;
  private readonly bendGain: Float32Array;
  private areGainsKnown = false;
  private readonly heldAt: Float32Array;
  private readonly heldFrom: Float32Array;
  private readonly particles: Particles;
  private readonly capsules: CapsuleSet;
  /** What the wearer takes the cloth along in one step. */
  private readonly carry = new Float32Array(3);
  private readonly sewnCount: number;
  private clock = 0;
  private isPlaced = false;

  constructor(
    readonly model: ClothModel,
    private settings: ClothSettings,
    capsuleCount: number,
  ) {
    const size = model.count * 3;
    this.positions = new Float32Array(size);
    this.before = new Float32Array(size);
    this.offBefore = new Float32Array(size);
    this.velocity = new Float32Array(size);
    this.from = new Float32Array(size);
    this.target = new Float32Array(size);
    this.held = new Uint8Array(model.count);
    this.fixed = new Uint8Array(model.count);
    for (let i = 0; i < model.count; i += 1) this.fixed[i] = this.isSewn(i) ? 1 : 0;
    this.sewnCount = this.fixed.reduce((sum, isFixed) => sum + isFixed, 0);
    this.weights = new Float32Array(model.count);
    this.linkGain = new Float32Array(model.linkLength.length);
    this.bendGain = new Float32Array(model.bendHeight.length);
    this.heldAt = new Float32Array(size);
    this.heldFrom = new Float32Array(size);
    this.particles = {
      positions: this.positions,
      before: this.before,
      fixed: this.fixed,
      margin: model.margin,
    };
    this.capsules = new CapsuleSet(capsuleCount);
  }

  setSettings(settings: ClothSettings): void {
    this.settings = settings;
    this.areGainsKnown = false;
  }

  reset(): void {
    this.isPlaced = false;
  }

  hold(particle: number, x: number, y: number, z: number): void {
    const p = particle * 3;
    this.heldAt[p] = x;
    this.heldAt[p + 1] = y;
    this.heldAt[p + 2] = z;
    if (this.held[particle]) return;
    this.held[particle] = 1;
    this.fixed[particle] = 1;
    this.areGainsKnown = false;
    for (let k = 0; k < 3; k += 1) this.heldFrom[p + k] = this.positions[p + k]!;
  }

  release(particle: number): void {
    this.held[particle] = 0;
    this.fixed[particle] = this.isSewn(particle) ? 1 : 0;
    this.areGainsKnown = false;
  }

  advance(delta: number, pose: ClothPose): number {
    if (!this.isPlaced || !(delta <= LONGEST_FRAME) || this.hasJumped(pose.targets)) {
      this.place(pose);
      return 0;
    }
    if (!(delta > 0)) return 0;
    const { stepSeconds } = this.settings;
    this.clock += delta;
    const due = Math.floor(this.clock / stepSeconds + 1e-6);
    this.clock = Math.max(0, this.clock - due * stepSeconds);
    const steps = Math.min(MOST_STEPS, due);
    if (steps > 0) this.findCarry(pose.targets, 1 / steps);
    for (let step = 1; step <= steps; step += 1) this.step(pose, step / steps, 1 / steps);
    if (steps > 0) this.endFrame(pose);
    return steps;
  }

  /**
   * Between the last two steps, by what is left of the clock, and around the pose of this frame:
   * where the cloth is sewn it never leaves the body, at any frame rate.
   */
  draw({ targets }: ClothPose, out: Float32Array): void {
    const { positions, target, offBefore } = this;
    const at = this.clock / this.settings.stepSeconds;
    for (let i = 0; i < out.length; i += 1) {
      const off = positions[i]! - target[i]!;
      out[i] = targets[i]! + offBefore[i]! + (off - offBefore[i]!) * at;
    }
  }

  private endFrame({ targets, colliders }: ClothPose): void {
    this.from.set(targets);
    this.heldFrom.set(this.heldAt);
    colliders.capsulesBefore.set(colliders.capsules);
  }

  private hasJumped(targets: Float32Array): boolean {
    const [x, y, z] = [targets[0]!, targets[1]!, targets[2]!];
    const moved = Math.hypot(x - this.from[0]!, y - this.from[1]!, z - this.from[2]!);
    return !(moved < TELEPORT);
  }

  /** Starts in the pose, already hanging: what is seen first has fallen for a while. */
  private place(pose: ClothPose): void {
    this.positions.set(pose.targets);
    this.target.set(pose.targets);
    this.endFrame(pose);
    this.velocity.fill(0);
    this.carry.fill(0);
    this.clock = 0;
    this.isPlaced = pose.targets.every(Number.isFinite);
    if (!this.isPlaced) return;
    const steps = Math.round(SETTLE_SECONDS / this.settings.stepSeconds);
    for (let step = 0; step < steps; step += 1) this.step(pose, 1, 0);
    this.keepOffset();
    this.velocity.fill(0);
  }

  /** `at` is how much of the way from the last pose to this one has gone by the end of the step. */
  private step(pose: ClothPose, at: number, share: number): void {
    const { stepSeconds: h, friction } = this.settings;
    if (!this.areGainsKnown) this.findGains(1 / (h * h));
    this.keepOffset();
    this.moveTargets(pose.targets, at);
    this.predict(h, share, pose.targets);
    this.solveLinks();
    this.solveBends();
    this.solveTethers();
    this.stayInReach(pose);
    pushOutOfBoxes(this.particles, pose.colliders, friction);
    this.capsules.moveTo(pose.colliders, at, share);
    this.capsules.pushOut(this.particles, friction);
    this.takeVelocity(h);
  }

  /** The way of what the cloth is sewn to. A loose sheet goes nowhere by itself. */
  private findCarry(targets: Float32Array, share: number): void {
    const { carry, from, sewnCount } = this;
    carry.fill(0);
    if (sewnCount === 0) return;
    const part = (share * CARRIED) / sewnCount;
    for (let i = 0; i < this.fixed.length; i += 1) {
      if (!this.isSewn(i)) continue;
      for (let k = 0; k < 3; k += 1) carry[k]! += (targets[i * 3 + k]! - from[i * 3 + k]!) * part;
    }
  }

  private keepOffset(): void {
    const { offBefore, positions, target } = this;
    for (let i = 0; i < offBefore.length; i += 1) offBefore[i] = positions[i]! - target[i]!;
  }

  private moveTargets(targets: Float32Array, at: number): void {
    const { target, from } = this;
    for (let i = 0; i < target.length; i += 1) target[i] = from[i]! + (targets[i]! - from[i]!) * at;
  }

  private predict(h: number, share: number, targets: Float32Array): void {
    const { positions, before, velocity, target, from, held, heldAt, heldFrom, carry } = this;
    const kept = Math.exp(-this.settings.drag * h);
    before.set(positions);
    for (let i = 0; i < this.fixed.length; i += 1) {
      const p = i * 3;
      for (let k = p; k < p + 3; k += 1) {
        if (held[i] === 1) {
          // To the hand at the pace of the frame, or at once when there is no motion.
          const left = heldAt[k]! - heldFrom[k]!;
          positions[k] = share > 0 ? positions[k]! + left * share : heldAt[k]!;
        } else if (this.fixed[i] === 1) {
          positions[k] = target[k]!;
        } else {
          // The air moves with the wearer by half: a run does not blow a skirt up to the waist.
          // Like the velocity, it is measured from what carries the cloth.
          const along = carry[k - p]!;
          const wind = ((targets[k]! - from[k]!) * share * AIR_FOLLOWS - along) / h;
          velocity[k] = wind + (velocity[k]! - wind) * kept - (k === p + 1 ? GRAVITY * h : 0);
          positions[k]! += velocity[k]! * h + along;
        }
      }
    }
  }

  private findGains(rate: number): void {
    const { weights, fixed, linkGain, bendGain } = this;
    const { inverseMass, links, linkCompliance, bends, bendCompliance } = this.model;
    for (let i = 0; i < weights.length; i += 1) weights[i] = fixed[i] === 1 ? 0 : inverseMass[i]!;
    for (let c = 0; c < linkGain.length; c += 1) {
      const total = weights[links[c * 2]!]! + weights[links[c * 2 + 1]!]!;
      linkGain[c] = total === 0 ? 0 : 1 / (total + linkCompliance[c]! * rate);
    }
    for (let c = 0; c < bendGain.length; c += 1) {
      const ends = weights[bends[c * 3]!]! + weights[bends[c * 3 + 2]!]!;
      const total = ends / 4 + weights[bends[c * 3 + 1]!]!;
      bendGain[c] = total === 0 ? 0 : 1 / (total + bendCompliance[c]! * rate);
    }
    this.areGainsKnown = true;
  }

  private solveLinks(): void {
    const { positions, weights, linkGain } = this;
    const { links, linkLength } = this.model;
    for (let c = 0; c < linkGain.length; c += 1) {
      const a = links[c * 2]!;
      const b = links[c * 2 + 1]!;
      const p = a * 3;
      const q = b * 3;
      const x = positions[p]! - positions[q]!;
      const y = positions[p + 1]! - positions[q + 1]!;
      const z = positions[p + 2]! - positions[q + 2]!;
      const length = Math.sqrt(x * x + y * y + z * z);
      if (length < 1e-7) continue;
      const push = (linkLength[c]! / length - 1) * linkGain[c]!;
      const wa = push * weights[a]!;
      const wb = push * weights[b]!;
      positions[p]! += x * wa;
      positions[p + 1]! += y * wa;
      positions[p + 2]! += z * wa;
      positions[q]! -= x * wb;
      positions[q + 1]! -= y * wb;
      positions[q + 2]! -= z * wb;
    }
  }

  private solveBends(): void {
    const { positions, weights, bendGain } = this;
    const { bends, bendHeight } = this.model;
    for (let c = 0; c < bendGain.length; c += 1) {
      const a = bends[c * 3]!;
      const b = bends[c * 3 + 1]!;
      const d = bends[c * 3 + 2]!;
      const p = a * 3;
      const q = b * 3;
      const r = d * 3;
      const x = positions[q]! - (positions[p]! + positions[r]!) / 2;
      const y = positions[q + 1]! - (positions[p + 1]! + positions[r + 1]!) / 2;
      const z = positions[q + 2]! - (positions[p + 2]! + positions[r + 2]!) / 2;
      const height = Math.sqrt(x * x + y * y + z * z);
      if (height < 1e-7) continue;
      const push = (bendHeight[c]! / height - 1) * bendGain[c]!;
      const wa = (push * weights[a]!) / 2;
      const wb = push * weights[b]!;
      const wd = (push * weights[d]!) / 2;
      positions[p]! -= x * wa;
      positions[p + 1]! -= y * wa;
      positions[p + 2]! -= z * wa;
      positions[q]! += x * wb;
      positions[q + 1]! += y * wb;
      positions[q + 2]! += z * wb;
      positions[r]! -= x * wd;
      positions[r + 1]! -= y * wd;
      positions[r + 2]! -= z * wd;
    }
  }

  /**
   * A long skirt hangs from the waist at once, however few steps there are. Then each thread by
   * itself, from the top down: a jog pulls harder than one pass over the links can answer.
   */
  private solveTethers(): void {
    const { positions } = this;
    const { count, tether, tetherLength, above, aboveLength } = this.model;
    for (let i = 0; i < count; i += 1) {
      const anchor = tether[i]!;
      if (anchor === i || this.fixed[i] === 1) continue;
      this.keepWithin(i, positions, anchor * 3, tetherLength[i]!);
      this.keepWithin(i, positions, above[i]! * 3, aboveLength[i]!);
    }
  }

  private stayInReach({ normals }: ClothPose): void {
    const { positions, target } = this;
    const { count, reach, backstop } = this.model;
    for (let i = 0; i < count; i += 1) {
      if (this.fixed[i] === 1) continue;
      const p = i * 3;
      if (reach[i]! < Infinity) this.keepWithin(i, target, p, reach[i]!);
      const behind = backstop[i]!;
      if (behind === Infinity) continue;
      const x = normals[p]!;
      const y = normals[p + 1]!;
      const z = normals[p + 2]!;
      const out =
        (positions[p]! - target[p]!) * x +
        (positions[p + 1]! - target[p + 1]!) * y +
        (positions[p + 2]! - target[p + 2]!) * z;
      if (out >= -behind) continue;
      const push = -behind - out;
      positions[p]! += x * push;
      positions[p + 1]! += y * push;
      positions[p + 2]! += z * push;
    }
  }

  private keepWithin(particle: number, centres: Float32Array, c: number, radius: number): void {
    const { positions } = this;
    const p = particle * 3;
    const x = positions[p]! - centres[c]!;
    const y = positions[p + 1]! - centres[c + 1]!;
    const z = positions[p + 2]! - centres[c + 2]!;
    const squared = x * x + y * y + z * z;
    if (squared <= radius * radius) return;
    const scale = radius / Math.sqrt(squared);
    positions[p] = centres[c]! + x * scale;
    positions[p + 1] = centres[c + 1]! + y * scale;
    positions[p + 2] = centres[c + 2]! + z * scale;
  }

  private takeVelocity(h: number): void {
    const { positions, before, velocity, carry } = this;
    const most = TOP_SPEED * h;
    for (let p = 0; p < positions.length; p += 3) {
      const x = positions[p]! - before[p]! - carry[0]!;
      const y = positions[p + 1]! - before[p + 1]! - carry[1]!;
      const z = positions[p + 2]! - before[p + 2]! - carry[2]!;
      const moved = Math.sqrt(x * x + y * y + z * z);
      const scale = (moved > most ? most / moved : 1) / h;
      velocity[p] = x * scale;
      velocity[p + 1] = y * scale;
      velocity[p + 2] = z * scale;
    }
  }

  private isSewn(particle: number): boolean {
    return this.model.reach[particle] === 0 || this.model.inverseMass[particle] === 0;
  }
}
