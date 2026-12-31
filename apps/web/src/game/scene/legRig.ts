import * as THREE from 'three';
import { solveElbow } from './armRig';
import { limitHip } from './jointLimits';

/**
 * Two-bone legs (TASK-082, shared since TASK-089). They work on the pose of the frame, so no bone axis
 * is assumed: each bone is turned from where it points to where it has to point.
 */

export interface LegChain {
  readonly side: 'Left' | 'Right';
  readonly thigh: THREE.Object3D;
  readonly shin: THREE.Object3D;
  readonly foot: THREE.Object3D;
  readonly toe: THREE.Object3D | null;
}

interface LegSolver {
  readonly legs: readonly LegChain[];
  /** Remembers the pose of the frame. Call before the first `reach` of a frame. */
  save(): void;
  /** Gives the pose of the frame back. Call before the mixer. */
  restore(): void;
  /**
   * Puts the ankle at `ankle` (world), as far as the leg reaches, with the knee towards `pole`, and
   * leaves the sole turned as it was, or by `tilt` when it is given.
   */
  reach(leg: LegChain, ankle: THREE.Vector3, pole: THREE.Vector3, tilt?: THREE.Quaternion): void;
}

export interface LegRig {
  /** Undoes the last frame. Call before the mixer. */
  restore(): void;
  /** Remembers where the feet are and how their soles lie, before the hips are moved. */
  hold(): void;
  /**
   * Puts the feet back where they were, `drop` metres higher: what the whole body was lowered. The knees go
   * towards `forward` and, the more the body goes down, apart.
   */
  plant(drop: number, forward: THREE.Vector3, how?: PlantHow): void;
}

/** For who does not simply crouch (TASK-091). */
export interface PlantHow {
  /** Share of how far apart the knees go: less for who sits. */
  readonly knees?: number;
  /** Metres each foot goes from where it was, in the world: over the edge of a bathtub. */
  readonly moved?: { readonly Left: THREE.Vector3; readonly Right: THREE.Vector3 } | null;
  /** Where on the ground each foot belongs, in the world, and how much of the way it is there. */
  readonly placed?: {
    readonly Left: THREE.Vector3;
    readonly Right: THREE.Vector3;
    readonly share: number;
  } | null;
}

/** How far the knees go apart for each metre the hips go down. */
const KNEES_APART = 1.1;
const KNEE = [0, 140] as const;

const baseName = (name: string): string => name.replace(/^mixamorig:?/, '');

function findLegs(root: THREE.Object3D): LegChain[] {
  const bones = new Map<string, THREE.Object3D>();
  root.traverse((object) => {
    const name = baseName(object.name);
    if (!bones.has(name)) bones.set(name, object);
  });
  return (['Left', 'Right'] as const).flatMap((side): LegChain[] => {
    const [thigh, shin, foot] = [`${side}UpLeg`, `${side}Leg`, `${side}Foot`].map((name) =>
      bones.get(name),
    );
    const toe = bones.get(`${side}ToeBase`) ?? null;
    return thigh && shin && foot ? [{ side, thigh, shin, foot, toe }] : [];
  });
}

const hinge = new THREE.Vector3();

/**
 * Where a knee goes, for a leg along `line`. The asked way says nothing when the foot is just opposite to it, as
 * when a leg trails over the edge of a bathtub: the knee would go round. There the axis of the knee tells.
 */
function kneeWay(
  pelvis: THREE.Quaternion,
  line: THREE.Vector3,
  asked: THREE.Vector3,
  out: THREE.Vector3,
): void {
  out.copy(asked).normalize();
  const share = THREE.MathUtils.smoothstep(-out.dot(line), 0.3, 0.8);
  if (share === 0) return;
  hinge.set(1, 0, 0).applyQuaternion(pelvis);
  out.addScaledVector(line, -out.dot(line)).multiplyScalar(1 - share);
  out.addScaledVector(hinge.crossVectors(line, hinge), share);
}

/** Null when the character has no legs with the names of the rig. */
export function createLegSolver(root: THREE.Object3D): LegSolver | null {
  const legs = findLegs(root);
  if (legs.length !== 2) return null;
  const saved = legs.flatMap((leg) =>
    [leg.thigh, leg.shin, leg.foot].map((bone) => ({ bone, turn: new THREE.Quaternion() })),
  );
  let touched = false;
  const hip = new THREE.Vector3();
  const knee = new THREE.Vector3();
  const at = new THREE.Vector3();
  const goal = new THREE.Vector3();
  const bent = new THREE.Vector3();
  const worldDirection = new THREE.Vector3();
  const way = new THREE.Vector3();
  const from = new THREE.Vector3();
  const to = new THREE.Vector3();
  const turn = new THREE.Quaternion();
  const world = new THREE.Quaternion();
  const parent = new THREE.Quaternion();
  const sole = new THREE.Quaternion();

  const setWorld = (bone: THREE.Object3D, target: THREE.Quaternion): void => {
    bone.parent!.getWorldQuaternion(parent);
    bone.quaternion.copy(parent.invert().multiply(target));
    bone.updateWorldMatrix(false, true);
  };
  /** Turns `bone` so that what was at `was` is towards `now`. */
  const aim = (
    bone: THREE.Object3D,
    origin: THREE.Vector3,
    was: THREE.Vector3,
    now: THREE.Vector3,
  ): void => {
    turn.setFromUnitVectors(
      from.subVectors(was, origin).normalize(),
      to.subVectors(now, origin).normalize(),
    );
    setWorld(bone, bone.getWorldQuaternion(world).premultiply(turn));
  };

  return {
    legs,
    save() {
      for (const entry of saved) entry.turn.copy(entry.bone.quaternion);
      touched = true;
    },
    restore() {
      if (!touched) return;
      for (const { bone, turn: before } of saved) bone.quaternion.copy(before);
      touched = false;
    },
    reach({ thigh, shin, foot }, ankle, pole, tilt) {
      foot.updateWorldMatrix(true, false);
      hip.setFromMatrixPosition(thigh.matrixWorld);
      knee.setFromMatrixPosition(shin.matrixWorld);
      at.setFromMatrixPosition(foot.matrixWorld);
      foot.getWorldQuaternion(sole);
      if (tilt) sole.premultiply(tilt);
      goal.copy(ankle);
      const upper = hip.distanceTo(knee);
      const lower = knee.distanceTo(at);
      thigh.parent!.getWorldQuaternion(parent);
      kneeWay(parent, worldDirection.subVectors(goal, hip).normalize(), pole, way);
      solveElbow(hip, goal, upper, lower, way, bent, KNEE);
      from.subVectors(bent, hip).normalize();
      to.subVectors(goal, bent).normalize();
      limitHip(parent, from, to);
      bent.copy(hip).addScaledVector(from, upper);
      const toward = worldDirection.subVectors(goal, bent).normalize();
      // The hip took the knee to another place. The shin goes to the foot from there, and never past straight.
      const isForwards = to.dot(toward) - from.dot(to) * from.dot(toward) < 0;
      if (isForwards && from.dot(toward) > 0) to.copy(from);
      else if (!isForwards && from.angleTo(toward) <= THREE.MathUtils.degToRad(KNEE[1]))
        to.copy(toward);
      goal.copy(bent).addScaledVector(to, lower);
      aim(thigh, hip, knee, bent);
      at.setFromMatrixPosition(foot.matrixWorld);
      aim(shin, bent, at, goal);
      setWorld(foot, sole);
    },
  };
}

/** Bends the knees while the feet stay where they are. */
export function createLegRig(root: THREE.Object3D): LegRig | null {
  const solver = createLegSolver(root);
  if (!solver) return null;
  const held = solver.legs.map((leg) => ({
    leg,
    ankle: new THREE.Vector3(),
    sole: new THREE.Quaternion(),
  }));
  const now = new THREE.Quaternion();
  const pole = new THREE.Vector3();
  const apart = new THREE.Vector3();
  return {
    restore: () => solver.restore(),
    hold() {
      for (const { leg, ankle, sole } of held) {
        leg.foot.updateWorldMatrix(true, false);
        ankle.setFromMatrixPosition(leg.foot.matrixWorld);
        leg.foot.getWorldQuaternion(sole);
      }
    },
    plant(drop, forward, { knees = 1, moved = null, placed = null } = {}) {
      solver.save();
      apart.set(forward.z, 0, -forward.x);
      for (const { leg, ankle, sole } of held) {
        ankle.y += drop;
        if (placed) {
          ankle.x += (placed[leg.side].x - ankle.x) * placed.share;
          ankle.z += (placed[leg.side].z - ankle.z) * placed.share;
        }
        if (moved) ankle.add(moved[leg.side]);
        const side = (leg.side === 'Left' ? KNEES_APART : -KNEES_APART) * knees;
        pole.copy(forward).addScaledVector(apart, side * drop);
        // With the legs along the ground, ahead says nothing: the knees of who sits go up.
        pole.y += 1 - knees;
        leg.foot.updateWorldMatrix(true, false);
        // The sole lies as it did, however the hips have turned since.
        const tilt = leg.foot.getWorldQuaternion(now).invert().premultiply(sole);
        solver.reach(leg, ankle, pole, tilt);
      }
    },
  };
}
