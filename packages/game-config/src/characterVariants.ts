/**
 * Data-driven character animation variants (TASK-057). Plain data plus a small deterministic
 * scheduler: no Three.js, no React, no imports, so the web runtime, the tests and the asset
 * preview tool can all read it.
 *
 * A variant is what one semantic pose (idle, sitting, sleeping...) looks like for a while. It can
 * swap the clip (`clip`), bend the current clip with bone offsets (`bones`), or both. Adding a
 * variant never adds a gameplay action or a network message: every client derives the schedule
 * from a seed both of them already have.
 */

/** Degrees about the character's own axes: +x tips forward, +y turns left, +z rolls. */
export type BoneOffset = readonly [x: number, y: number, z: number];

/** Bone names without the `mixamorig:` prefix. */
export type PoseBone =
  | 'Hips'
  | 'Spine'
  | 'Spine1'
  | 'Spine2'
  | 'Neck'
  | 'Head'
  | 'LeftArm'
  | 'RightArm'
  | 'LeftForeArm'
  | 'RightForeArm'
  | 'LeftUpLeg'
  | 'RightUpLeg'
  | 'LeftLeg'
  | 'RightLeg'
  | 'LeftFoot'
  | 'RightFoot';

export type PoseOffsets = Partial<Record<PoseBone, BoneOffset>>;

/** Extra clip roles that only variants use. */
export type VariantClipRole =
  | 'IdleArmsFolded'
  | 'IdleHandOnHip'
  | 'IdleShift'
  | 'IdleLook'
  | 'IdleSigh'
  | 'TalkHappy'
  | 'TalkShrug'
  | 'TalkLaugh'
  | 'TalkExplain'
  | 'Acknowledge'
  | 'TalkingGesture'
  | 'TalkingNod'
  | 'WaveGreeting'
  | 'SittingChat';

export interface AnimationVariant {
  readonly id: string;
  /** Selection weight; higher is more frequent. */
  readonly weight: number;
  /** Clip to play; absent keeps the semantic clip of the pose. */
  readonly clip?: VariantClipRole;
  /** True plays `clip` once, then the base clip shows until the slot ends. */
  readonly oneShot?: boolean;
  /** Bone offsets layered over the playing clip. */
  readonly bones?: PoseOffsets;
  /** Visual lift in metres, for lying poses that are thicker than the flat one. */
  readonly lift?: number;
  /** How many following slots must not pick this variant again. At least 1. */
  readonly cooldown?: number;
}

export interface VariantSet {
  /** Average seconds one variant stays; boundaries are jittered around it. */
  readonly periodSeconds: number;
  /** Seconds to blend bone offsets from one variant to the next. */
  readonly blendSeconds: number;
  /** The first entry is the neutral variant: it opens every schedule block. */
  readonly variants: readonly [AnimationVariant, ...AnimationVariant[]];
}

export type VariantSetId =
  'idle' | 'talking' | 'sittingTalking' | 'wave' | 'sitting' | 'sittingGesture' | 'sleeping';

export const VARIANT_SETS: Record<VariantSetId, VariantSet> = {
  idle: {
    periodSeconds: 9,
    blendSeconds: 0.45,
    variants: [
      { id: 'neutral', weight: 5 },
      { id: 'armsFolded', weight: 2, clip: 'IdleArmsFolded', cooldown: 2 },
      { id: 'handOnHip', weight: 2, clip: 'IdleHandOnHip', cooldown: 2 },
      { id: 'shift', weight: 5, clip: 'IdleShift' },
      { id: 'look', weight: 2, clip: 'IdleLook', oneShot: true, cooldown: 3 },
      { id: 'sigh', weight: 1, clip: 'IdleSigh', oneShot: true, cooldown: 6 },
      { id: 'lookLeft', weight: 1, bones: { Neck: [0, 18, 0], Head: [0, 22, 0] }, cooldown: 2 },
      { id: 'lookRight', weight: 1, bones: { Neck: [0, -18, 0], Head: [0, -22, 0] }, cooldown: 2 },
    ],
  },
  talking: {
    periodSeconds: 4,
    blendSeconds: 0.35,
    variants: [
      { id: 'talk', weight: 3 },
      { id: 'gesture', weight: 3, clip: 'TalkingGesture' },
      { id: 'nod', weight: 1, clip: 'TalkingNod', cooldown: 2 },
      { id: 'explain', weight: 3, clip: 'TalkExplain' },
      { id: 'happy', weight: 1, clip: 'TalkHappy', cooldown: 3 },
      { id: 'shrug', weight: 1, clip: 'TalkShrug', cooldown: 3 },
      { id: 'laugh', weight: 1, clip: 'TalkLaugh', cooldown: 4 },
    ],
  },
  sittingTalking: {
    periodSeconds: 4,
    blendSeconds: 0.35,
    variants: [
      { id: 'talk', weight: 1 },
      { id: 'chat', weight: 1, clip: 'SittingChat' },
    ],
  },
  wave: {
    periodSeconds: 1,
    blendSeconds: 0.2,
    variants: [
      { id: 'wave', weight: 2 },
      { id: 'greeting', weight: 1, clip: 'WaveGreeting' },
      { id: 'acknowledge', weight: 1, clip: 'Acknowledge' },
    ],
  },
  sitting: {
    periodSeconds: 22,
    blendSeconds: 1.4,
    variants: [
      { id: 'neutral', weight: 4 },
      {
        id: 'relaxed',
        weight: 3,
        bones: {
          Spine: [-7, 0, 0],
          Spine1: [-5, 0, 0],
          Neck: [5, 0, 0],
          Head: [4, 0, 0],
        },
      },
      {
        id: 'leanForward',
        weight: 2,
        cooldown: 2,
        bones: {
          Spine: [11, 0, 0],
          Spine1: [9, 0, 0],
          Spine2: [5, 0, 0],
          Neck: [-9, 0, 0],
          Head: [-8, 0, 0],
          LeftArm: [-8, 0, 0],
          RightArm: [-8, 0, 0],
        },
      },
      {
        id: 'casualLegs',
        weight: 2,
        cooldown: 2,
        bones: {
          LeftLeg: [-22, 0, 0],
          LeftUpLeg: [0, 6, 0],
          RightLeg: [14, 0, 0],
          RightUpLeg: [0, -4, 0],
          Spine: [-3, 0, 3],
        },
      },
    ],
  },
  sittingGesture: {
    periodSeconds: 7,
    blendSeconds: 0.7,
    variants: [
      { id: 'still', weight: 7 },
      { id: 'lookLeft', weight: 2, bones: { Neck: [0, 16, 0], Head: [0, 24, 0] }, cooldown: 2 },
      { id: 'lookRight', weight: 2, bones: { Neck: [0, -16, 0], Head: [0, -24, 0] }, cooldown: 2 },
      {
        id: 'overShoulder',
        weight: 1,
        cooldown: 4,
        bones: { Spine1: [0, 12, 0], Spine2: [0, 12, 0], Neck: [0, 22, 0], Head: [0, 28, 0] },
      },
      { id: 'headTilt', weight: 1, bones: { Head: [6, 0, 9] }, cooldown: 2 },
      { id: 'shift', weight: 1, bones: { Spine: [0, 0, -4], Spine1: [0, 0, -3], Head: [0, 0, 4] } },
    ],
  },
  sleeping: {
    periodSeconds: 34,
    blendSeconds: 2.2,
    variants: [
      { id: 'onBack', weight: 3 },
      {
        id: 'onSide',
        weight: 3,
        lift: 0.1,
        bones: {
          Hips: [0, 0, 80],
          Neck: [6, 0, 0],
          LeftArm: [-18, 0, -22],
          RightArm: [-45, 0, 30],
          LeftUpLeg: [-26, 0, -11],
          LeftLeg: [34, 0, 0],
          RightUpLeg: [-10, 0, 11],
          RightLeg: [18, 0, 0],
        },
      },
      {
        id: 'curled',
        weight: 2,
        lift: 0.1,
        bones: {
          Hips: [0, 0, -70],
          Spine: [13, 0, 0],
          Spine1: [16, 0, 0],
          Neck: [10, 0, 0],
          Head: [8, 0, 0],
          LeftArm: [-48, -30, -40],
          RightArm: [-4, 30, 40],
          LeftUpLeg: [-53, 12, -15],
          LeftLeg: [78, 0, 0],
          RightUpLeg: [-35, 13, 30],
          RightLeg: [73, 0, 0],
        },
      },
    ],
  },
};

/** Slots per schedule block; each block restarts from the neutral variant. */
const BLOCK_SLOTS = 16;
/** Share of the period a slot boundary may move either way. */
const BOUNDARY_JITTER = 0.35;

/** Stable 32-bit hash of a string (FNV-1a). */
export function hashSeed(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** Uniform value in [0, 1) for a seed and an index. */
function noise(seed: number, index: number): number {
  let x = (seed ^ Math.imul(index | 0, 0x9e3779b1)) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  return ((x ^ (x >>> 16)) >>> 0) / 0x100000000;
}

function boundary(set: VariantSet, seed: number, slot: number): number {
  return (slot + (noise(seed, slot) - 0.5) * 2 * BOUNDARY_JITTER) * set.periodSeconds;
}

/**
 * The slot that contains `seconds`. Slot lengths differ (0.3 to 1.7 periods) and every seed has
 * its own phase, so two characters never change posture together.
 */
export function variantSlot(set: VariantSet, seed: number, seconds: number): number {
  const phase = noise(seed, -1) * set.periodSeconds;
  const time = seconds + phase;
  let slot = Math.floor(time / set.periodSeconds);
  if (time < boundary(set, seed, slot)) slot -= 1;
  else if (time >= boundary(set, seed, slot + 1)) slot += 1;
  return slot;
}

/**
 * The variant index for one slot: weighted, never the same twice in a row, honouring cooldowns.
 * It depends only on the set, the seed and the slot, so every client agrees without messages.
 */
export function pickVariant(set: VariantSet, seed: number, slot: number): number {
  const position = ((slot % BLOCK_SLOTS) + BLOCK_SLOTS) % BLOCK_SLOTS;
  const start = slot - position;
  const { variants } = set;
  // lastUsed[i] is the block position that last picked variant i.
  const lastUsed: number[] = variants.map(() => Number.NEGATIVE_INFINITY);
  lastUsed[0] = 0;
  let picked = 0;
  for (let step = 1; step <= position; step += 1) {
    const weights = variants.map((variant, index) => {
      // The block's last slot avoids the neutral variant, which opens the next block.
      if (index === 0 && step === BLOCK_SLOTS - 1) return 0;
      return step - lastUsed[index]! > (variant.cooldown ?? 1) ? variant.weight : 0;
    });
    let total = weights.reduce((sum, weight) => sum + weight, 0);
    // Everything cooling down: fall back to anything but the previous pick.
    if (total <= 0) {
      for (let i = 0; i < weights.length; i += 1) {
        weights[i] = i === picked ? 0 : variants[i]!.weight;
        total += weights[i]!;
      }
    }
    let roll = noise(seed, start + step + 7919) * total;
    for (let i = 0; i < weights.length; i += 1) {
      roll -= weights[i]!;
      if (roll < 0 && weights[i]! > 0) {
        picked = i;
        break;
      }
    }
    lastUsed[picked] = step;
  }
  return picked;
}

/** The variant showing at `seconds`. */
export function variantAt(set: VariantSet, seed: number, seconds: number): AnimationVariant {
  return set.variants[pickVariant(set, seed, variantSlot(set, seed, seconds))]!;
}
