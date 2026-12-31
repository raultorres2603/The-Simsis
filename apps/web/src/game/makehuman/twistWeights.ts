/**
 * TASK-089: hands part of the arm's skin to the twist joints.
 *
 * A forearm bone turns as one piece, so a turned palm used to wring the wrist like a towel, and a
 * raised arm rolled the shoulder with it. The skin between elbow and wrist follows
 * `<side>ForeArmTwist`, which rolls part of the way with the hand, and the skin next to the shoulder
 * follows `<side>ArmTwist`, which rolls back. The body file has its weights split already; garments
 * are split with the same rule when they are first worn, so cloth and skin stay together.
 *
 * TASK-099: the same rule keeps the skin round the neck and the chest from following the upper arm.
 * MakeHuman gives the arm a part of it that tore the neckline and pinched the armpit when the arm
 * rose; the collarbone, that rises with the arm, takes what is over the limit.
 *
 * Plain numbers only: `scripts/makehuman/upgrade-bodies.mjs` imports this file too.
 */

export type Point = readonly [x: number, y: number, z: number];

interface TwistSpan {
  /** Joint indices. */
  readonly bone: number;
  readonly twist: number;
  /** From the bone's joint to the next one, in bind space. */
  readonly from: Point;
  readonly axis: Point;
  /** Share of the bone's weight that the twist joint takes, from 0 at the joint to 1 at the next. */
  readonly share: (along: number) => number;
  /** The joint before this bone, that takes what the bone may not have of the skin behind it. */
  readonly before: number;
}

type TwistRig = readonly TwistSpan[];

const smoothstep = (from: number, to: number, value: number): number => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** Shares of the upper arm, before and after the shoulder joint, where the skin becomes its own. */
const OWN_SKIN = 0.22;

const SPANS = [
  {
    bone: 'Arm',
    next: 'ForeArm',
    before: 'Shoulder',
    share: (t: number) => 1 - smoothstep(0, 0.6, t),
  },
  { bone: 'ForeArm', next: 'Hand', before: null, share: (t: number) => smoothstep(0.15, 0.95, t) },
] as const;

/** Empty when the skeleton has no twist joints. `names` are in joint order, without a prefix. */
export function createTwistRig(
  names: readonly string[],
  pointOf: (name: string) => Point | undefined,
): TwistRig {
  return ['Left', 'Right'].flatMap((side) =>
    SPANS.flatMap(({ bone, next, before, share }): TwistSpan[] => {
      const from = pointOf(side + bone);
      const to = pointOf(side + next);
      const twist = names.indexOf(`${side}${bone}Twist`);
      if (!from || !to || twist < 0) return [];
      const [x, y, z] = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
      const squared = x * x + y * y + z * z;
      const axis: Point = [x / squared, y / squared, z / squared];
      return [
        {
          bone: names.indexOf(side + bone),
          twist,
          from,
          axis,
          share,
          before: before ? names.indexOf(side + before) : -1,
        },
      ];
    }),
  );
}

/** Where the weight `amount` for `joint` goes: its own slot, a free one or the lightest one. */
function give(joints: number[], weights: number[], joint: number, amount: number): void {
  let slot = joints.findIndex((other, k) => other === joint && weights[k]! > 0);
  if (slot < 0) slot = weights.indexOf(Math.min(...weights));
  if (joints[slot] === joint) weights[slot]! += amount;
  else if (weights[slot]! < amount) {
    joints[slot] = joint;
    weights[slot] = amount;
  }
}

/**
 * Splits the four influences of one vertex in place. Returns false when nothing changed.
 * The weights still add up to what they did.
 */
export function splitTwist(
  rig: TwistRig,
  point: Point,
  joints: number[],
  weights: number[],
): boolean {
  let changed = false;
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  for (const { bone, twist, from, axis, share, before } of rig) {
    const slot = joints.findIndex((joint, k) => joint === bone && weights[k]! > 0);
    if (slot < 0) continue;
    const along =
      (point[0] - from[0]) * axis[0] +
      (point[1] - from[1]) * axis[1] +
      (point[2] - from[2]) * axis[2];
    const excess = before < 0 ? 0 : weights[slot]! - smoothstep(-OWN_SKIN, OWN_SKIN, along);
    if (excess >= 1 / 255) {
      weights[slot]! -= excess;
      give(joints, weights, before, excess);
      changed = true;
    }
    // Without any weight left, its slot may already be that of the collarbone.
    if (joints[slot] !== bone) continue;
    const amount = weights[slot]! * share(along);
    if (amount < 1 / 255) continue;
    weights[slot]! -= amount;
    give(joints, weights, twist, amount);
    changed = true;
  }
  if (!changed) return false;
  // A fifth influence had no slot: the rest share what it had.
  const left = weights.reduce((sum, weight) => sum + weight, 0);
  for (let k = 0; k < weights.length; k += 1) weights[k]! *= total / left;
  return true;
}
