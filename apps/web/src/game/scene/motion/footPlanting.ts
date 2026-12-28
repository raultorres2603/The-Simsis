import * as THREE from 'three';
import { createLegSolver } from '../legRig';
import { fadeOf } from '../locomotion';
import { FootTrack, type Ground, type TrackInput } from './footTrack';

export type { Ground } from './footTrack';

/**
 * TASK-089: keeps feet where they were put and on the ground that is really there.
 *
 * While a foot is down, whatever the clip would slide it over the floor is added to a correction, and
 * the leg is bent to it. When the foot leaves the floor the correction dies away. The same correction
 * lifts a foot out of the floor and lowers it onto a step or a slope, tilts the sole, and the hips go
 * down as far as the lower foot needs. Whoever stands with a foot out of place brings it back with a
 * small step, one foot at a time.
 */

/** The floor of every map of the game today. */
export const FLAT_GROUND: Ground = { height: () => 0 };

interface PlantInput {
  /** Which feet should hold their place. */
  readonly planted: readonly [left: boolean, right: boolean];
  /** The character stands: a foot that was left away from the body is brought back with a step. */
  readonly settle: boolean;
  /** On a chair the hips stay where they are, and feet that do not reach the floor hang. */
  readonly seated: boolean;
  /** 0 leaves the pose alone, for example while lying. */
  readonly weight: number;
  readonly ground: Ground;
  /** World units the whole body was lowered by somebody who puts the feet back later (crouching). */
  readonly lowered: number;
  readonly delta: number;
}

interface FootPlanting {
  /** Gives the bones back the pose they had. Call before the mixer. */
  restore(): void;
  apply(input: PlantInput): void;
}

/** Metres the character may move in one frame before it counts as having been moved. */
const TELEPORT = 0.6;
const HIPS_HALF_LIFE = 0.08;
/** Below this a correction cannot be seen, in metres. */
const NOTHING = 0.0015;
/** Share of its length that a leg may use before the hips have to come down. */
const STRETCH = 0.985;
/** The hips never go down further than this, in metres. */
const DEEPEST_HIPS = 0.35;

const worldScale = (root: THREE.Object3D): number => root.matrixWorld.getMaxScaleOnAxis();

/**
 * Height of a joint over the root while the character stands, in the units of the skeleton. The skin
 * was fitted to the bind pose, whose legs are a little apart, so that is where the sole is flat.
 */
function standingHeight(root: THREE.Object3D, bone: THREE.Object3D | null): number {
  if (!bone) return 0;
  let inverse: THREE.Matrix4 | undefined;
  root.traverse((object) => {
    if (inverse || !(object instanceof THREE.SkinnedMesh)) return;
    inverse = object.skeleton.boneInverses[object.skeleton.bones.indexOf(bone as THREE.Bone)];
  });
  if (inverse) return new THREE.Vector3().setFromMatrixPosition(inverse.clone().invert()).y;
  const height = bone.getWorldPosition(new THREE.Vector3()).y;
  return (height - root.getWorldPosition(new THREE.Vector3()).y) / worldScale(root);
}

function findHips(root: THREE.Object3D): THREE.Object3D | null {
  let hips: THREE.Object3D | null = null;
  root.traverse((object) => {
    if (!hips && /Hips$/.test(object.name)) hips = object;
  });
  return hips;
}

const hip = new THREE.Vector3();
const knee = new THREE.Vector3();
const pole = new THREE.Vector3();
const goal = new THREE.Vector3();

/** How far the hips have to come down for one foot to reach its place. */
function missingReach({ leg, held, ankle }: FootTrack, weight: number): number {
  hip.setFromMatrixPosition(leg.thigh.matrixWorld);
  knee.setFromMatrixPosition(leg.shin.matrixWorld);
  const length = (hip.distanceTo(knee) + knee.distanceTo(ankle)) * STRETCH;
  goal.copy(ankle).addScaledVector(held, weight);
  const across = Math.hypot(goal.x - hip.x, goal.z - hip.z);
  const reach = Math.sqrt(Math.max(0, length * length - across * across));
  // A leg the clip itself stretches is left alone: only what the correction adds counts.
  const natural = Math.max(0, hip.distanceTo(ankle) - length);
  return hip.y - goal.y - reach - natural;
}

/** The knee keeps the direction the clip gives it; a straight leg folds towards the toes. */
function kneeDirection({ leg, ankle }: FootTrack): THREE.Vector3 {
  hip.setFromMatrixPosition(leg.thigh.matrixWorld);
  knee.setFromMatrixPosition(leg.shin.matrixWorld);
  pole.subVectors(knee, hip).add(goal.subVectors(knee, ankle));
  if (!leg.toe) return pole;
  goal.setFromMatrixPosition(leg.toe.matrixWorld).sub(ankle).setY(0).normalize();
  return pole.addScaledVector(goal, 0.05);
}

/**
 * Call at rest, before the first animation frame. Null when the rig has no legs.
 * `soleOffset` is how far the model was lifted so that its soles touch the floor, in world units.
 */
export function createFootPlanting(root: THREE.Object3D, soleOffset = 0): FootPlanting | null {
  const solver = createLegSolver(root);
  root.updateWorldMatrix(true, true);
  const hips = findHips(root);
  if (!solver || !hips) return null;
  const feet = solver.legs.map(
    (leg) =>
      new FootTrack(leg, {
        ankle: standingHeight(root, leg.foot),
        toe: standingHeight(root, leg.toe),
      }),
  );
  const place = new THREE.Vector3();
  const lastPlace = new THREE.Vector3();
  const savedHips = new THREE.Vector3();
  let known = false;
  let lowered = 0;
  let hipsTouched = false;

  const forget = (): void => {
    known = false;
    lowered = 0;
    for (const foot of feet) foot.reset();
  };

  const lowerHips = (drop: number, delta: number, scale: number): void => {
    lowered = drop + (lowered - drop) * fadeOf(HIPS_HALF_LIFE, delta);
    if (lowered < NOTHING) return;
    savedHips.copy(hips.position);
    hipsTouched = true;
    hips.position.y -= lowered / scale;
    hips.updateWorldMatrix(false, true);
  };

  const bendLeg = (foot: FootTrack, weight: number): void => {
    const still = foot.held.length() * weight < NOTHING && foot.slope < 0.01;
    if (still && lowered < NOTHING) return;
    const towards = kneeDirection(foot);
    goal.copy(foot.ankle).addScaledVector(foot.held, weight);
    solver.reach(foot.leg, goal, towards, foot.slope < 0.01 ? undefined : foot.tilt);
  };

  return {
    restore() {
      solver.restore();
      if (hipsTouched) hips.position.copy(savedHips);
      hipsTouched = false;
    },
    apply({ planted, settle, seated, weight, ground, lowered: crouch, delta }) {
      if (weight < 0.001) {
        forget();
        return;
      }
      root.updateWorldMatrix(true, true);
      place.setFromMatrixPosition(root.matrixWorld);
      if (known && place.distanceTo(lastPlace) > TELEPORT) forget();
      lastPlace.copy(place);
      const scale = worldScale(root);
      const base = soleOffset - crouch;
      if (settle && !feet.some((foot) => foot.stepping))
        feet.reduce((a, b) => (b.away > a.away ? b : a)).beginStep();
      const input: TrackInput = {
        ground,
        base,
        rootHeight: place.y,
        scale,
        seated,
        settle,
        known,
        delta,
      };
      feet.forEach((foot, side) => foot.follow(planted[side]!, input));
      known = true;
      const drop = Math.max(0, ...feet.map((foot) => missingReach(foot, weight)));
      lowerHips(seated ? 0 : Math.min(DEEPEST_HIPS, drop), delta, scale);
      solver.save();
      for (const foot of feet) bendLeg(foot, weight);
    },
  };
}
