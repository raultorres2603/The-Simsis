import * as THREE from 'three';
import { createHandTarget, type ArmRig, type ArmSide, type HandTarget } from './armRig';
import { createLegRig } from './legRig';

/**
 * Hands on things, bending and crouching (TASK-082). It runs after the mixer, over whatever the clip
 * does with the rest of the body. Everything is in the frame of the character: origin between the feet,
 * looking to +z, in metres.
 */
export interface WorkPose {
  readonly left: HandTarget | null;
  readonly right: HandTarget | null;
  /** Radians the back bends forward. */
  readonly lean: number;
  /** Metres the hips go down. */
  readonly crouch: number;
}

export interface WorkLayer {
  /** Undoes the last frame. Call before the mixer. */
  restore(): void;
  /** Eases towards a pose; the result is how much the body has to be lowered before `apply`. */
  advance(pose: WorkPose | null, delta: number): number;
  /** `anchor` is the object that places the character. */
  apply(anchor: THREE.Object3D): void;
}

const SIDES = ['left', 'right'] as const satisfies readonly ArmSide[];
/** Seconds an arm takes to leave the clip, or to go back to it. */
const ARM_SECONDS = 0.35;
/** How fast the hands and the body follow what they are told, per second. */
const FOLLOW = 11;
const BODY_FOLLOW = 6;

interface Arm {
  /** Where the hand is, on its way to the target. */
  readonly shown: HandTarget;
  readonly world: HandTarget;
  wanted: HandTarget | null;
  weight: number;
}

const newArm = (): Arm => ({
  shown: createHandTarget(),
  world: createHandTarget(),
  wanted: null,
  weight: 0,
});

function follow(shown: HandTarget, target: HandTarget, amount: number): void {
  shown.wrist.lerp(target.wrist, amount);
  shown.fingers.lerp(target.fingers, amount).normalize();
  shown.palm.lerp(target.palm, amount).normalize();
  shown.curl += (target.curl - shown.curl) * amount;
}

export function createWorkLayer(root: THREE.Object3D, arms: ArmRig): WorkLayer {
  const legs = createLegRig(root);
  const state: Record<ArmSide, Arm> = { left: newArm(), right: newArm() };
  let lean = 0;
  let crouch = 0;
  const forward = new THREE.Vector3();
  const across = new THREE.Vector3();
  const pole = new THREE.Vector3();
  const turn = new THREE.Quaternion();
  const smooth = (value: number) => value * value * (3 - 2 * value);

  return {
    restore() {
      legs?.restore();
    },
    advance(pose, delta) {
      const step = Math.max(0, delta);
      for (const side of SIDES) {
        const arm = state[side];
        arm.wanted = pose?.[side] ?? null;
        // From the clip straight to the target: the weight already eases it.
        if (arm.wanted)
          follow(arm.shown, arm.wanted, arm.weight === 0 ? 1 : 1 - Math.exp(-FOLLOW * step));
        const change = step / ARM_SECONDS;
        arm.weight = Math.min(1, Math.max(0, arm.weight + (arm.wanted ? change : -change)));
      }
      const ease = 1 - Math.exp(-BODY_FOLLOW * step);
      lean += ((pose?.lean ?? 0) - lean) * ease;
      crouch += ((legs ? (pose?.crouch ?? 0) : 0) - crouch) * ease;
      return crouch;
    },
    apply(anchor) {
      const idle = state.left.weight + state.right.weight < 1e-3 && lean < 1e-3 && crouch < 1e-3;
      if (idle) return;
      root.updateWorldMatrix(true, false);
      anchor.getWorldQuaternion(turn);
      forward.set(0, 0, 1).applyQuaternion(turn);
      across.set(1, 0, 0).applyQuaternion(turn);
      legs?.plant(crouch, forward);
      // The head keeps looking at the hands and not at the floor.
      arms.bend(forward, lean, 0.18 - lean * 0.25);
      for (const side of SIDES) {
        const { shown, world, weight } = state[side];
        if (weight === 0) continue;
        world.wrist.copy(shown.wrist).applyMatrix4(anchor.matrixWorld);
        world.fingers.copy(shown.fingers).applyQuaternion(turn);
        world.palm.copy(shown.palm).applyQuaternion(turn);
        world.curl = shown.curl;
        // Elbows down and slightly out. The left of the character is +x.
        pole
          .set(0, -1, 0)
          .addScaledVector(across, side === 'left' ? 0.5 : -0.5)
          .addScaledVector(forward, -0.35);
        arms.pose(side, world, pole, smooth(weight));
      }
    },
  };
}
