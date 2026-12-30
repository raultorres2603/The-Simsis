import * as THREE from 'three';
import type { Vec2 } from '@the-simsis/game-types';
import { ramp, turned } from '../delivery/jobTimeline';
import type { Workbench } from '../activity/Workbench';

/** Each foot takes two short steps. The other foot stays where it last landed. */
const STRIDES = [
  { start: 0.02, end: 0.24, side: 'left', share: 0.5 },
  { start: 0.26, end: 0.48, side: 'right', share: 0.5 },
  { start: 0.51, end: 0.73, side: 'left', share: 1 },
  { start: 0.76, end: 0.99, side: 'right', share: 1 },
] as const;

export const SHOWER_TURNS = [
  { start: 0.47, end: 0.57, from: 0, to: Math.PI },
  { start: 0.77, end: 0.87, from: Math.PI, to: 0 },
] as const;

/** Keep the rotation and step clocks related, even after a seek or a late join. */
export const turnProgress = (phase: number): number => ramp(phase, 0.08, 0.94);

interface Turn {
  readonly from: number;
  readonly to: number;
  readonly start: Vec2;
  readonly end: Vec2;
  readonly phase: number;
}

const FOOT_APART_METRES = 0.1;
const LIFT_METRES = 0.055;

function footInTurn(turn: Turn, side: 'left' | 'right'): THREE.Vector3 {
  const { from, to, start, end, phase } = turn;
  const sideSign = side === 'left' ? 1 : -1;
  const at = (share: number) => {
    const yaw = turned(from, to, share);
    return new THREE.Vector3(
      THREE.MathUtils.lerp(start.x, end.x, share) + sideSign * FOOT_APART_METRES * Math.cos(yaw),
      0,
      THREE.MathUtils.lerp(start.z, end.z, share) - sideSign * FOOT_APART_METRES * Math.sin(yaw),
    );
  };
  let previous = 0;
  for (const stride of STRIDES) {
    if (stride.side !== side) continue;
    if (phase <= stride.end) {
      const share = ramp(phase, stride.start, stride.end);
      const foot = at(previous).lerp(at(stride.share), share);
      foot.y = LIFT_METRES * Math.sin(Math.PI * share);
      return foot;
    }
    previous = stride.share;
  }
  return at(1);
}

export function pivotFeet(bench: Workbench, turn: Turn): void {
  const offset = (side: 'left' | 'right') => {
    const foot = footInTurn(turn, side);
    const rest = bench.onBody(side === 'left' ? FOOT_APART_METRES : -FOOT_APART_METRES, 0, 0);
    return foot.setX(foot.x - rest.x).setZ(foot.z - rest.z);
  };
  bench.joinFeet(1);
  bench.step(offset('left'), offset('right'));
  const shift = Math.sin(turn.phase * 4 * Math.PI) * 0.035;
  const lift = Math.sin(Math.PI * turn.phase) * 0.09;
  bench.bend(lift, lift * 0.45);
  bench.shiftWeight(shift);
}
