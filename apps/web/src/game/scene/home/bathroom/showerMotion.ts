import * as THREE from 'three';
import type { ArmSide } from '../../armRig';
import { ramp } from '../delivery/jobTimeline';
import { pivotFeet, SHOWER_TURNS } from './bathroomTurn';
import type { VisitScene } from './bathroomActs';

type Point = readonly [number, number, number];
type Pose = readonly [left: Point, right: Point, lean: number, crouch: number];

// Palm centres, in body metres. Transitions interpolate between gestures rather than
// asking IK to reach a new target in the middle of a scrub.
const REST: Point = [0.23, 0.94, 0.12];
const OTHER_REST: Point = [-0.23, 0.94, 0.12];
const REST_POSE: Pose = [REST, OTHER_REST, 0, 0];
const HAIR: Pose = [[0.106, 1.66, 0.1], [-0.106, 1.67, 0.075], 0.03, 0];
const LEFT_ARM: Pose = [[0.24, 1.15, 0.36], [0.21, 1.25, 0.26], 0.08, 0];
const RIGHT_ARM: Pose = [[-0.21, 1.24, 0.26], [-0.24, 1.12, 0.36], 0.08, 0];
const TORSO: Pose = [[0.11, 1.23, 0.17], [-0.1, 1.12, 0.16], 0.11, 0];
const KNEES: Pose = [[0.11, 0.63, 0.245], [-0.11, 0.69, 0.23], 0.52, 0.21];
const RINSE: Pose = [[0.18, 1.56, 0.15], [-0.19, 1.58, 0.08], 0.06, 0];

interface Beat {
  readonly at: number;
  readonly pose: Pose;
  readonly stroke?: Point;
}

const BEATS: readonly Beat[] = [
  { at: 0, pose: REST_POSE },
  { at: 0.11, pose: REST_POSE },
  { at: 0.18, pose: HAIR, stroke: [0.007, 0.022, 0.028] },
  { at: 0.29, pose: HAIR, stroke: [0.01, 0.026, 0.023] },
  { at: 0.36, pose: LEFT_ARM, stroke: [0.025, -0.035, 0.05] },
  { at: 0.43, pose: RIGHT_ARM, stroke: [-0.028, -0.044, 0.05] },
  { at: 0.48, pose: REST_POSE },
  { at: 0.56, pose: REST_POSE },
  { at: 0.62, pose: TORSO, stroke: [0.037, 0.068, 0.004] },
  { at: 0.69, pose: KNEES, stroke: [0.014, 0.06, 0.024] },
  { at: 0.73, pose: KNEES, stroke: [0.011, 0.048, 0.02] },
  { at: 0.78, pose: REST_POSE },
  { at: 0.83, pose: REST_POSE },
  { at: 0.9, pose: RINSE, stroke: [0.01, 0.019, 0.02] },
  { at: 0.97, pose: REST_POSE },
  { at: 1, pose: REST_POSE },
];

const ZERO: Point = [0, 0, 0];
const SIDES = ['left', 'right'] as const;

function washHands({ bench, t, clock }: VisitScene): void {
  const next = BEATS.findIndex(({ at }) => at > t);
  const after = BEATS[next < 0 ? BEATS.length - 1 : next] ?? BEATS[1]!;
  const before = BEATS[next < 0 ? BEATS.length - 2 : next - 1] ?? BEATS[0]!;
  const blend = ramp(t, before.at, after.at);
  const mix = (a: number, b: number) => THREE.MathUtils.lerp(a, b, blend);
  const lean = mix(before.pose[2], after.pose[2]);
  const crouch = mix(before.pose[3], after.pose[3]);
  bench.bend(lean, crouch);
  for (const [index, side] of SIDES.entries()) {
    const offset = (axis: 0 | 1 | 2) => {
      const a = before.pose[side === 'left' ? 0 : 1][axis];
      const b = after.pose[side === 'left' ? 0 : 1][axis];
      const stroke = mix((before.stroke ?? ZERO)[axis], (after.stroke ?? ZERO)[axis]);
      const wave = Math.sin(clock * (4.6 + axis * 0.41) + index * 1.5 + Math.sin(clock * 2.2));
      return mix(a, b) + stroke * wave;
    };
    washPalm(bench, side, offset(0), offset(1), offset(2));
  }
}

function washPalm(bench: VisitScene['bench'], side: ArmSide, x: number, y: number, z: number) {
  const high = ramp(y, 1.47, 1.59);
  const outward = side === 'left' ? 1 : -1;
  const onHead = high * 0.85;
  const point = y > 1 ? bench.onChest(x, y, z) : bench.onBody(x, y, z);
  bench.touch(side, point, [-outward * onHead, -0.25 * high, -1 + 0.6 * high], 0.2);
}

export function showerMotion(scene: VisitScene): void {
  const { bench, moment, t } = scene;
  bench.choreograph();
  washHands(scene);
  const turn = SHOWER_TURNS.find(({ start, end }) => t >= start && t <= end);
  if (!turn) return;
  pivotFeet(bench, {
    start: moment.position,
    end: moment.position,
    from: moment.step.heading + turn.from,
    to: moment.step.heading + turn.to,
    phase: (t - turn.start) / (turn.end - turn.start),
  });
}

/** Lather accumulates at the points washed, before being rinsed away. */
export function showerLather(t: number, zone: number): number {
  const from = [0.16, 0.32, 0.6, 0.67][zone] ?? 0;
  return ramp(t, from, from + 0.09) * (1 - ramp(t, 0.83 + zone * 0.02, 0.96 + zone * 0.01));
}
