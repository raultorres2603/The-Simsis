import * as THREE from 'three';
import { createHandTarget, type ArmSide, type HandTarget } from '../../armRig';
import type { WorkPose } from '../../workLayer';

/**
 * Where a worker puts the hands (TASK-082), in the frame of the character: +x is their left, +y up and
 * +z ahead. The back and the knees follow from how low the hands go.
 */

/** From the wrist to the middle of the palm. */
const PALM = 0.075;
/** Hands at this height need no bending, and at the lower one all of it. */
const BEND = { from: 1.05, to: 0.3 } as const;
const MOST = { lean: 0.72, crouch: 0.44 } as const;
/** Hands never go lower: the arms would not reach. */
const LOWEST = 0.3;
/**
 * Who builds bends as little as each hand needs to get where it goes (TASK-084). The figures are of the
 * body: height of the shoulder, from the hip to it, and an arm that is not quite straight.
 */
const BUILDER = {
  shoulder: 1.4,
  back: 0.48,
  arm: 0.52,
  lean: 0.78,
  crouch: 0.58,
  lowest: 0.09,
} as const;
/** The knees bend from the first of these heights of the hands, and all they can at the second one. */
const KNEES = { from: 1.05, to: 0.35 } as const;

const outwards = (side: ArmSide): 1 | -1 => (side === 'left' ? 1 : -1);

export class Hands {
  private readonly targets: Record<ArmSide, HandTarget> = {
    left: createHandTarget(),
    right: createHandTarget(),
  };
  private readonly scratch = new THREE.Vector3();
  private readonly used: Record<ArmSide, boolean> = { left: false, right: false };

  /** `canSquat`: to the floor, as who puts furniture together. */
  constructor(private readonly canSquat = false) {}

  reset(): void {
    this.used.left = false;
    this.used.right = false;
  }

  /** The middle of the palm at a point, with the fingers and the palm in the directions given. */
  private put(
    side: ArmSide,
    at: { x: number; y: number; z: number },
    fingers: readonly [number, number, number],
    palm: readonly [number, number, number],
    curl: number,
  ): void {
    const target = this.targets[side];
    const out = outwards(side);
    target.fingers.set(fingers[0] * out, fingers[1], fingers[2]).normalize();
    target.palm.set(palm[0] * out, palm[1], palm[2]).normalize();
    const lowest = this.canSquat ? BUILDER.lowest : LOWEST;
    target.wrist.set(at.x, Math.max(lowest, at.y), at.z).addScaledVector(target.fingers, -PALM);
    target.curl = curl;
    this.used[side] = true;
  }

  /** Round a handle of the hand truck. */
  grip(side: ArmSide, at: THREE.Vector3): void {
    this.put(side, at, [-0.1, -0.35, 0.9], [-0.15, -0.9, -0.35], 0.85);
  }

  /** Both hands on the sides of something whose middle is at x, y, z. */
  carry(x: number, y: number, z: number, half: number): void {
    for (const side of ['left', 'right'] as const) {
      this.put(side, { x: x + outwards(side) * half, y, z }, [-0.05, -0.1, 1], [-1, 0.15, 0], 0.12);
    }
  }

  /** A roll on the right shoulder. */
  shoulder({ x, y, z }: THREE.Vector3): void {
    this.put(
      'right',
      { x: x - 0.06, y: y - 0.06, z: z + 0.22 },
      [-0.35, 0.8, 0.4],
      [-0.6, 0.5, -0.3],
      0.35,
    );
  }

  /** Both hands down on an edge, as low as `lowest`. */
  push({ x, y, z }: THREE.Vector3, lowest: number): void {
    for (const side of ['left', 'right'] as const) {
      const at = { x: x + outwards(side) * 0.17, y: Math.max(lowest, y), z };
      this.put(side, at, [-0.1, -0.35, 0.9], [0, -1, -0.2], 0.2);
    }
  }

  /** Both hands on the edge of a wide flap. */
  press({ x, y, z }: THREE.Vector3, apart: number): void {
    for (const side of ['left', 'right'] as const) {
      this.put(
        side,
        { x: x + outwards(side) * apart, y, z },
        [-0.1, 0.3, 0.9],
        [0, -0.8, 0.4],
        0.3,
      );
    }
  }

  /** One hand holding something thin, as a cutter or the edge of a flap. */
  pinch(side: ArmSide, at: THREE.Vector3): void {
    this.put(side, at, [-0.3, -0.45, 0.8], [-0.7, -0.6, 0], 0.6);
  }

  /** One hand resting on the box. */
  rest(side: ArmSide, { x, y, z }: THREE.Vector3): void {
    this.put(
      side,
      { x: x + outwards(side) * 0.2, y, z: z + 0.04 },
      [-0.2, -0.15, 0.95],
      [0, -1, 0],
      0.1,
    );
  }

  /**
   * A hand flat on something at a point, or round it when it is small (TASK-084). `inwards` goes from the
   * hand into it.
   */
  hold(side: ArmSide, at: THREE.Vector3, inwards: THREE.Vector3, curl: number): void {
    // The fingers go ahead and a little up or down, along the surface.
    const fingers = this.scratch
      .set(-0.15 * outwards(side), at.y < 0.5 ? -0.55 : 0.2, 0.9)
      .addScaledVector(inwards, -this.scratch.dot(inwards));
    if (fingers.lengthSq() < 0.05) fingers.set(0, 1, 0.2);
    fingers.normalize();
    const out = outwards(side);
    this.put(
      side,
      at,
      [fingers.x * out, fingers.y, fingers.z],
      [inwards.x * out, inwards.y, inwards.z],
      curl,
    );
  }

  /** The right hand up beside the head, moving from side to side. */
  wave(seconds: number): void {
    const sway = Math.sin(seconds * 11) * 0.09;
    this.put('right', { x: -0.36 + sway, y: 1.72, z: 0.2 }, [-sway * 2.5, 1, 0.1], [0, 0, 1], 0.05);
  }

  /** Null when the hands are free. */
  pose(): WorkPose | null {
    const used = (['left', 'right'] as const).filter((side) => this.used[side]);
    if (used.length === 0) return null;
    const height = Math.min(...used.map((side) => this.targets[side].wrist.y));
    const body = this.canSquat ? this.squat(used, height) : this.stoop(height);
    return {
      left: this.used.left ? this.targets.left : null,
      right: this.used.right ? this.targets.right : null,
      ...body,
    };
  }

  private stoop(height: number): Pick<WorkPose, 'lean' | 'crouch'> {
    const bent = THREE.MathUtils.clamp((BEND.from - height) / (BEND.from - BEND.to), 0, 1);
    return { lean: MOST.lean * bent, crouch: MOST.crouch * bent };
  }

  private squat(used: readonly ArmSide[], height: number): Pick<WorkPose, 'lean' | 'crouch'> {
    const knees = THREE.MathUtils.clamp((KNEES.from - height) / (KNEES.from - KNEES.to), 0, 1);
    const bodyAt = (amount: number) => ({
      lean: BUILDER.lean * amount,
      crouch: BUILDER.crouch * amount * knees,
    });
    const isEnough = (amount: number) => {
      const { lean, crouch } = bodyAt(amount);
      const y = BUILDER.shoulder - crouch - BUILDER.back * (1 - Math.cos(lean));
      const z = BUILDER.back * Math.sin(lean);
      return used.every((side) => {
        const { wrist } = this.targets[side];
        return Math.hypot(wrist.y - y, wrist.z - z) <= BUILDER.arm;
      });
    };
    let amount = 0;
    while (amount < 1 && !isEnough(amount)) amount += 0.025;
    return bodyAt(Math.min(1, amount));
  }
}
