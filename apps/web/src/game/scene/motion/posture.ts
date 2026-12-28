import * as THREE from 'three';

/**
 * How a body bends to get its hands somewhere (TASK-090), in the frame of the character and in metres. It
 * folds as people do: near things with the hips against the worktop, far ones by leaning over it, and low ones
 * with the knees and the back up, because there is furniture where the head would go.
 */
export interface Posture {
  /** Radians the back bends forward, the hips included. */
  readonly lean: number;
  /** Metres the hips go down. */
  readonly crouch: number;
}

/** Share of a lean that is in the hips; the rest is in the joints of the back. */
export const HIPS_SHARE = 0.6;
/** The hips go this far ahead before the back leans, and back again when it leans a lot. */
const AHEAD = { most: 0.075, by: 0.22, backFrom: 0.35, back: 0.16 } as const;
/**
 * Sizes of the smaller body: height of the shoulder, how far it goes for each radian of a lean that is shared by the
 * hips and the back, and an arm to the wrist, a little bent.
 */
const BODY = { shoulder: 1.37, back: 0.33, ahead: 0.02, arm: 0.49 } as const;
/** The knees bend from the first of these heights of the hands, and all they can at the second one. */
const KNEES = { from: 0.86, to: 0.38, most: 0.54 } as const;
const MOST_LEAN = 0.95;
/** Height the back bends about, and how much of that turn what is carried takes: it is kept away. */
const WAIST = 0.95;
const CARRY_TURN = 0.35;

const { clamp, smoothstep } = THREE.MathUtils;

/** Metres that the hips are ahead of the feet. */
export function hipsAhead({ lean, crouch }: Posture): number {
  const standing = 1 - smoothstep(crouch, 0, 0.25);
  return (
    AHEAD.most * smoothstep(lean, 0, AHEAD.by) * standing -
    AHEAD.back * Math.max(0, lean - AHEAD.backFrom)
  );
}

function shoulderOf(posture: Posture): { y: number; z: number } {
  const { lean, crouch } = posture;
  return {
    y: BODY.shoulder - crouch - BODY.back * (1 - Math.cos(lean)),
    z: BODY.back * Math.sin(lean) + BODY.ahead + hipsAhead(posture),
  };
}

/** As little bending as it takes for the wrists to get to some points, of which `height` is the lowest. */
export function postureFor(
  wrists: readonly { readonly y: number; readonly z: number }[],
  height: number,
): Posture {
  const crouch = KNEES.most * smoothstep(-height, -KNEES.from, -KNEES.to);
  const isEnough = (lean: number): boolean => {
    const shoulder = shoulderOf({ lean, crouch });
    return wrists.every(({ y, z }) => Math.hypot(y - shoulder.y, z - shoulder.z) <= BODY.arm);
  };
  let lean = 0;
  while (lean < MOST_LEAN && !isEnough(lean)) lean += 0.02;
  return { lean: clamp(lean, 0, MOST_LEAN), crouch };
}

/** Where a point before the chest of who stands is when they bend. Changes the point. */
export function withPosture(point: THREE.Vector3, posture: Posture): THREE.Vector3 {
  const { lean, crouch } = posture;
  const up = point.y - WAIST;
  const ahead = point.z;
  point.y = WAIST - crouch + up * Math.cos(lean) - ahead * Math.sin(lean) * CARRY_TURN;
  point.z = ahead + up * Math.sin(lean) + Math.max(0, hipsAhead(posture));
  return point;
}
