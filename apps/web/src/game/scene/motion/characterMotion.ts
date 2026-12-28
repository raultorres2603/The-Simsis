import * as THREE from 'three';
import { createFootPlanting, FLAT_GROUND, type Ground } from './footPlanting';
import { createGaitController, type GaitMode } from './gaitController';
import { createInertialBlend } from './inertialBlend';
import type { LocomotionClip } from './motionTable';
import { createTwistLayer } from './twistLayer';

/**
 * TASK-089: everything about the body of a character that is not a single clip.
 *
 * The pose of a frame is built in this order and undone backwards before the next one, so no layer ever sees what another left behind:
 *
 * 1. `drive`: the gait controller sets the walking clips on the mixer, or leaves the body.
 * 2. the mixer writes the pose of the clips;
 * 3. `blend`: the jump between two motions dies away;
 * 4. posture offsets (`variantLayer.ts`), owned by the caller;
 * 5. `plant`: legs and hips meet the floor;
 * 6. the arms of the meal and work layers, owned by the caller;
 * 7. `finish`: the twist joints follow the arms as they ended up.
 */

interface MotionInput {
  readonly delta: number;
  /** Ground speed in metres per second. */
  readonly speed: number;
  /** Where the character stands in the world and where it faces, in radians. */
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
}

export interface PlantOptions {
  readonly delta: number;
  /** Whether the feet are on the floor, and whether the hips may give in to them. */
  readonly stance: 'standing' | 'seated' | 'none';
  /** Metres the body was lowered for work that puts the feet back itself. */
  readonly lowered: number;
  /** False leaves the legs as the clips have them (lowest graphics, other people). */
  readonly enabled: boolean;
}

interface CharacterMotion {
  readonly mode: GaitMode;
  /** True while the walking clips have the body. */
  readonly walking: boolean;
  readonly bodyLag: number;
  /** Feet that are holding their place on the floor. */
  readonly planted: readonly [left: boolean, right: boolean];
  /** Advances the gait. Returns true on the frame in which it gives the body back to the idle clips. */
  drive(input: MotionInput): boolean;
  /** Another animation has the body on this frame: where the character goes meanwhile is no step or turn. */
  pause(): void;
  /** Another animation takes the body: `next` starts under it at full weight. */
  release(next: THREE.AnimationAction | undefined): void;
  restorePlanting(): void;
  restoreBlend(): void;
  blend(delta: number): void;
  plant(options: PlantOptions): void;
  finish(): void;
}

interface CharacterMotionOptions {
  readonly scene: THREE.Object3D;
  readonly mixer: THREE.AnimationMixer;
  readonly clips: ReadonlyMap<LocomotionClip, THREE.AnimationClip>;
  readonly seed: string;
  /** World height of the hips of the standing character, in metres. */
  readonly hipHeight: number;
  /** How far the model was lifted so that its soles touch the floor, in metres. */
  readonly soleOffset: number;
  readonly ground?: Ground;
}

/**
 * Frame priority of whoever moves a character: before the character is posed, so that its feet meet the
 * floor where it stands now and not where it stood one frame ago. Being negative, it leaves drawing to
 * the canvas.
 */
export const MOVE_FIRST = -1;

/** Seconds the feet take to be let go or taken hold of. */
const STANCE_SECONDS = 0.18;
/** Joints that get a twist of their own or are never animated by a clip. */
const NOT_BLENDED = /(Twist|Eye|_End|Hand\w+4)$/;

function blendedBones(scene: THREE.Object3D): {
  bones: THREE.Object3D[];
  hips: THREE.Object3D | null;
} {
  const bones: THREE.Object3D[] = [];
  let hips: THREE.Object3D | null = null;
  scene.traverse((object) => {
    if (!(object instanceof THREE.Bone) || !/^mixamorig/.test(object.name)) return;
    if (/Hips$/.test(object.name)) hips = object;
    if (!NOT_BLENDED.test(object.name)) bones.push(object);
  });
  return { bones, hips };
}

/** Create it before the first animation frame, while the skeleton is at rest. */
export function createCharacterMotion(options: CharacterMotionOptions): CharacterMotion {
  const { scene, mixer, clips, seed, hipHeight } = options;
  const gait = createGaitController(seed, hipHeight);
  const { bones, hips } = blendedBones(scene);
  const inertia = createInertialBlend(bones, hips);
  const feet = createFootPlanting(scene, options.soleOffset);
  const twist = createTwistLayer(scene);
  const ground = options.ground ?? FLAT_GROUND;
  const actions = new Map<LocomotionClip, THREE.AnimationAction>();
  let playing = new Set<LocomotionClip>();
  let cut = false;
  let last: { x: number; z: number; yaw: number } | null = null;
  let hold = 0;

  const actionOf = (name: LocomotionClip): THREE.AnimationAction | null => {
    const known = actions.get(name);
    if (known) return known;
    const clip = clips.get(name);
    if (!clip) return null;
    const action = mixer.clipAction(clip);
    // The controller says which moment to show; the mixer only mixes.
    action.setLoop(THREE.LoopRepeat, Infinity).setEffectiveTimeScale(0);
    actions.set(name, action);
    return action;
  };

  const silence = (keep: ReadonlySet<LocomotionClip>): void => {
    for (const name of playing) if (!keep.has(name)) actions.get(name)?.stop();
  };

  const play = (): void => {
    const now = new Set<LocomotionClip>();
    for (const { clip, weight, seconds } of gait.played) {
      const action = actionOf(clip);
      if (!action) continue;
      if (!action.isScheduled()) action.reset().setEffectiveTimeScale(0).play();
      action.setEffectiveWeight(weight);
      action.time = Math.min(seconds, action.getClip().duration - 1e-4);
      now.add(clip);
    }
    silence(now);
    playing = now;
  };

  return {
    get mode() {
      return gait.mode;
    },
    get walking() {
      return playing.size > 0;
    },
    get bodyLag() {
      return gait.bodyLag;
    },
    get planted() {
      return gait.planted;
    },
    drive({ delta, speed, x, z, yaw }) {
      const [dx, dz] = last ? [x - last.x, z - last.z] : [0, 0];
      const turned = last ? Math.atan2(Math.sin(yaw - last.yaw), Math.cos(yaw - last.yaw)) : 0;
      // A character that was put somewhere else, or has just appeared, goes on at its speed.
      const moved = last !== null && Math.hypot(dx, dz) < Math.max(0.05, speed * delta * 3);
      const covered = moved ? dx * Math.sin(yaw) + dz * Math.cos(yaw) : speed * delta;
      last = { x, z, yaw };
      const walked = playing.size > 0;
      gait.update({ delta, speed, covered, turned });
      cut = gait.cut;
      // Whatever else was fading in or out would mix with the steps.
      if (!walked && gait.played.length > 0) mixer.stopAllAction();
      play();
      return walked && playing.size === 0;
    },
    pause() {
      last = null;
      gait.release();
    },
    release(next) {
      if (playing.size === 0) return;
      gait.release();
      play();
      next?.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).play();
      cut = true;
    },
    restorePlanting() {
      feet?.restore();
    },
    restoreBlend() {
      inertia.restore();
    },
    blend(delta) {
      inertia.apply(cut, delta);
      cut = false;
    },
    plant({ delta, stance, lowered, enabled }) {
      if (!feet) return;
      hold = THREE.MathUtils.clamp(
        hold + (stance === 'none' || !enabled ? -delta : delta) / STANCE_SECONDS,
        0,
        1,
      );
      feet.apply({
        planted: stance === 'seated' ? BOTH_FEET : gait.planted,
        settle: stance === 'standing' && gait.resting,
        seated: stance === 'seated',
        weight: hold,
        ground,
        lowered,
        delta,
      });
    },
    finish() {
      twist?.apply();
    },
  };
}

const BOTH_FEET = [true, true] as const;
