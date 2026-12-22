import {
  DINE_SERVE_SECONDS,
  mealPortions,
  mealProgress,
  mealStyle,
  type MealPlace,
  type MealProgress,
  type MealSpot,
} from '@the-simsis/game-config';
import * as THREE from 'three';
import { buildSaucer } from '../cosmetics/heldDrinkMesh';
import {
  CUTLERY_LENGTH,
  PLATE_SURFACE_Y,
  buildFork,
  buildKnife,
  buildMealItem,
  buildMorsel,
  buildPlate,
  type MealItemVisual,
} from '../cosmetics/mealMeshes';
import { createHandTarget, type ArmRig, type ArmSide, type HandTarget } from './armRig';

/**
 * Carrying, serving, eating and drinking (TASK-070).
 *
 * The item is posed first, in world space and always upright unless it is tilted to drink; the
 * hands then follow it through the arm rig. So a cup never spills while walking and both hands
 * stay on a bowl. It runs after the mixer, over whatever the legs are doing.
 */

/** Where a dining character is in the dine action. */
export type DiningStage = 'none' | 'serving' | 'sitting-down' | 'seated' | 'leaving';

export interface MealFrame {
  readonly itemId: string | null;
  /** The confirmed meal, or null while the item is only carried. */
  readonly meal: { readonly place: MealPlace; readonly elapsedMs: number } | null;
  readonly stage: DiningStage;
  /** Seconds since the dine action started. */
  readonly stageSeconds: number;
  readonly spot: MealSpot | null;
  /** True while the body lies down or the item must not show. */
  readonly hidden: boolean;
  /** The right hand is waving: a one-hand item moves to the left hand. */
  readonly waving: boolean;
  readonly delta: number;
}

export interface MealLayer {
  restore(): void;
  /** Returns true while an item occupies the hands or the table. */
  apply(frame: MealFrame): boolean;
  /** Adds the props to the character; returns the cleanup. */
  attach(): () => void;
}

const UP = new THREE.Vector3(0, 1, 0);
const DEFAULT_ROOT_FORWARD = new THREE.Vector3(0, 0, 1);

/** Mouth relative to the head bone: up and forward, in metres. */
const MOUTH_UP = 0.018;
const MOUTH_FORWARD = 0.115;

function smooth(value: number, from: number, to: number): number {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
}

function mix(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Everything the layer shows for one item. */
interface ItemProps {
  readonly item: MealItemVisual;
  /** Plate or saucer; a bowl is its own dish. */
  readonly dish: THREE.Object3D | null;
  readonly fork: THREE.Group | null;
  readonly knife: THREE.Group | null;
  readonly morsel: THREE.Mesh | null;
}

function buildProps(itemId: string): ItemProps | null {
  const item = buildMealItem(itemId);
  if (!item) return null;
  const tableStyle = mealStyle(itemId, 'table');
  const fork = tableStyle === 'fork' || tableStyle === 'forkKnife' ? buildFork() : null;
  const morsel = fork ? buildMorsel(itemId) : null;
  if (fork && morsel) fork.add(morsel);
  return {
    item,
    dish: item.shape === 'cup' ? buildSaucer() : item.shape === 'bread' ? buildPlate() : null,
    fork,
    knife: tableStyle === 'forkKnife' ? buildKnife() : null,
    morsel,
  };
}

/** One arm for a frame: the target and how much of it applies. */
interface ArmState {
  readonly target: HandTarget;
  wanted: number;
  weight: number;
}

export function createMealLayer(root: THREE.Object3D, rig: ArmRig): MealLayer {
  const group = new THREE.Group();
  group.name = 'meal-props';

  let shownId: string | null = null;
  let props: ItemProps | null = null;
  /** 1 while the left hand carries a one-hand item because the right one waves. */
  let swap = 0;

  const arms: Record<ArmSide, ArmState> = {
    left: { target: createHandTarget(), wanted: 0, weight: 0 },
    right: { target: createHandTarget(), wanted: 0, weight: 0 },
  };

  const forward = new THREE.Vector3();
  const leftward = new THREE.Vector3();
  const rootQuaternion = new THREE.Quaternion();
  const shoulders: Record<ArmSide, THREE.Vector3> = {
    left: new THREE.Vector3(),
    right: new THREE.Vector3(),
  };
  const chest = new THREE.Vector3();
  const mouth = new THREE.Vector3();
  const spotForward = new THREE.Vector3();
  const spotPoint = new THREE.Vector3();
  const itemPosition = new THREE.Vector3();
  const itemQuaternion = new THREE.Quaternion();
  const carryPosition = new THREE.Vector3();
  const mouthPosition = new THREE.Vector3();
  const grip = new THREE.Vector3();
  const tip = new THREE.Vector3();
  const tipAtMouth = new THREE.Vector3();
  const toolDirection = new THREE.Vector3();
  const toolAtMouth = new THREE.Vector3();
  const pole = new THREE.Vector3();
  const scratch = new THREE.Vector3();
  const basisX = new THREE.Vector3();
  const basis = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion();
  const parentInverse = new THREE.Matrix4();
  const worldMatrix = new THREE.Matrix4();
  const one = new THREE.Vector3(1, 1, 1);
  const tipBasisZ = new THREE.Vector3();
  const tipBasisY = new THREE.Vector3();
  const forkPoint = new THREE.Vector3();

  /** Character-space direction: towards the midline for that side, up, forward. */
  const direction = (
    side: ArmSide,
    inward: number,
    up: number,
    ahead: number,
    out: THREE.Vector3,
  ): THREE.Vector3 =>
    out
      .set(0, 0, 0)
      .addScaledVector(leftward, side === 'right' ? inward : -inward)
      .addScaledVector(UP, up)
      .addScaledVector(forward, ahead)
      .normalize();

  /** Blends the hand direction between two poses. */
  const blendDirection = (
    side: ArmSide,
    from: readonly [number, number, number],
    to: readonly [number, number, number],
    t: number,
    out: THREE.Vector3,
  ): THREE.Vector3 =>
    direction(side, mix(from[0], to[0], t), mix(from[1], to[1], t), mix(from[2], to[2], t), out);

  /** Puts an object at a world pose whatever the rig's own scale is. */
  const place = (object: THREE.Object3D, at: THREE.Vector3, turned: THREE.Quaternion): void => {
    object.visible = true;
    object.matrixAutoUpdate = false;
    object.matrix.multiplyMatrices(parentInverse, worldMatrix.compose(at, turned, one));
    object.matrixWorldNeedsUpdate = true;
  };

  /** Orientation with local +Z along `ahead` and +Y as close to `up` as possible. */
  const lookAlong = (ahead: THREE.Vector3, up: THREE.Vector3, out: THREE.Quaternion) => {
    const z = tipBasisZ.copy(ahead).normalize();
    basisX.crossVectors(up, z);
    if (basisX.lengthSq() < 1e-8) basisX.crossVectors(forward, z);
    basisX.normalize();
    return out.setFromRotationMatrix(basis.makeBasis(basisX, tipBasisY.crossVectors(z, basisX), z));
  };

  /** Wrist that puts `point` in the palm, `radius` away from its skin. */
  const holdAt = (target: HandTarget, point: THREE.Vector3, radius: number, side: ArmSide) => {
    const palmLength = rig.lengths(side)[2];
    target.wrist
      .copy(point)
      .addScaledVector(target.fingers, -palmLength)
      .addScaledVector(target.palm, -(radius + 0.012));
  };

  const setItem = (itemId: string | null): void => {
    if (itemId === shownId) return;
    group.clear();
    shownId = itemId;
    props = itemId ? buildProps(itemId) : null;
    if (!props) return;
    for (const object of [props.item.object, props.dish, props.fork, props.knife]) {
      if (object) group.add(object);
    }
  };

  const hideAll = (): void => {
    if (!props) return;
    for (const object of [props.item.object, props.dish, props.fork, props.knife]) {
      if (object) object.visible = false;
    }
  };

  /** Cutlery lying beside the plate. */
  const restCutlery = (): void => {
    if (!props) return;
    lookAlong(spotForward, UP, quaternion);
    // A lone fork lies on the right, where the hand that uses it is.
    const forkSide = props.knife ? 1 : -1;
    for (const [tool, side] of [
      [props.fork, forkSide],
      [props.knife, -1],
    ] as const) {
      if (!tool) continue;
      basisX.crossVectors(UP, spotForward);
      scratch
        .copy(spotPoint)
        .addScaledVector(basisX, side * 0.14)
        .addScaledVector(spotForward, -CUTLERY_LENGTH / 2)
        .addScaledVector(UP, 0.004);
      place(tool, scratch, quaternion);
    }
    if (props.morsel) props.morsel.visible = false;
  };

  /** Bread rides on the hand: its long axis follows the thumb, its top follows the fingers. */
  const breadFromHand = (target: HandTarget, side: ArmSide, out: THREE.Quaternion) => {
    if (side === 'right') scratch.crossVectors(target.fingers, target.palm);
    else scratch.crossVectors(target.palm, target.fingers);
    return lookAlong(scratch, target.fingers, out);
  };

  const passHands = (waving: number): void => {
    // Halfway through the swap both hands meet in front of the chest.
    const meeting = 1 - Math.abs(waving * 2 - 1);
    scratch.copy(chest).addScaledVector(UP, -0.25).addScaledVector(forward, 0.34);
    carryPosition.lerp(scratch, meeting);
  };

  /** Carry pose and, for hand meals, the way to the mouth. */
  const poseInHand = (visual: MealItemVisual, progress: MealProgress | null, waving: number) => {
    const reach = progress?.reach ?? 0;
    const taken = progress?.taken ?? 0;
    const side: ArmSide = waving > 0.5 ? 'left' : 'right';
    const { target } = arms[side];
    const [upper, fore, palm] = rig.lengths(side);

    if (visual.shape === 'cup') {
      // Upper arm down, forearm level: the elbow is at 90 degrees and the cup stays upright.
      blendDirection(side, [0.12, 0, 1], [0.62, 0.5, -0.1], reach, target.fingers);
      blendDirection(side, [1, 0, -0.12], [0.45, -0.35, -0.8], reach, target.palm);
      target.curl = 0.62;
      carryPosition
        .copy(shoulders[side])
        .addScaledVector(UP, -upper - visual.size * 0.45)
        .addScaledVector(forward, fore + palm)
        .addScaledVector(leftward, (side === 'right' ? 1 : -1) * (visual.radius + 0.012));
      passHands(waving);
      drinkAtMouth(visual, taken);
      itemPosition.lerpVectors(carryPosition, mouthPosition, reach);
      itemQuaternion.identity().slerp(quaternion, reach);
      grip
        .set(0, visual.size * 0.45, 0)
        .applyQuaternion(itemQuaternion)
        .add(itemPosition);
      holdAt(target, grip, visual.radius, side);
      arms[side].wanted = 1;
      return;
    }

    if (visual.shape === 'bread') {
      const twoHands = visual.size > 0.17 && progress !== null;
      const lift = smooth(reach, 0, 1);
      blendDirection(side, [0.25, 0.1, 1], [0.35, 0.85, 0.1], lift, target.fingers);
      blendDirection(side, [0.45, 0.85, 0], [1, -0.15, 0.1], lift, target.palm);
      target.curl = 0.6;
      breadFromHand(target, side, itemQuaternion);
      carryPosition
        .copy(shoulders[side])
        .addScaledVector(UP, -upper + 0.03)
        .addScaledVector(forward, fore + palm);
      passHands(waving);
      if (twoHands) {
        // Both hands meet in front of the chest while the sandwich is being eaten.
        scratch.copy(chest).addScaledVector(UP, -0.2).addScaledVector(forward, 0.3);
        carryPosition.lerp(scratch, progress.grip);
      }
      biteAtMouth(visual, taken);
      itemPosition.lerpVectors(carryPosition, mouthPosition, reach);
      // Hold the end that is not eaten yet.
      const hold = -visual.size * (twoHands ? 0.22 : 0.14);
      grip.set(0, 0, hold).applyQuaternion(itemQuaternion).add(itemPosition);
      holdAt(target, grip, visual.radius * 0.8, side);
      arms[side].wanted = 1;
      if (twoHands) {
        const other: ArmSide = side === 'right' ? 'left' : 'right';
        const second = arms[other].target;
        blendDirection(other, [0.35, 0.1, 1], [0.35, 0.85, 0.1], lift, second.fingers);
        blendDirection(other, [0.6, 0.8, 0], [1, -0.15, 0.1], lift, second.palm);
        second.curl = 0.6;
        grip
          .set(0, 0, mix(0.02, hold, lift))
          .applyQuaternion(itemQuaternion)
          .add(itemPosition);
        holdAt(second, grip, visual.radius * 0.8, other);
        arms[other].wanted = progress.grip;
      }
      return;
    }

    // A bowl rests on both palms; to eat, the left hand keeps it and the right one uses the fork.
    const eating = progress?.grip ?? 0;
    itemPosition
      .copy(chest)
      .addScaledVector(UP, mix(-0.32, -0.25, eating))
      .addScaledVector(forward, 0.3);
    itemQuaternion.identity();
    bowlHand('left', visual, 1);
    bowlHand('right', visual, 1 - swap);
    if (progress && props?.fork) {
      scratch.copy(itemPosition).addScaledVector(UP, visual.size * 0.8);
      poseFork('right', scratch, progress, eating);
    }
  };

  const bowlHand = (side: ArmSide, visual: MealItemVisual, weight: number): void => {
    const { target } = arms[side];
    direction(side, 0.45, 0.05, 0.9, target.fingers);
    direction(side, 0.75, 0.66, -0.35, target.palm);
    target.curl = 0.28;
    grip
      .copy(itemPosition)
      .addScaledVector(leftward, (side === 'right' ? -1 : 1) * visual.radius * 0.72)
      .addScaledVector(UP, visual.size * 0.3);
    holdAt(target, grip, 0.004, side);
    arms[side].wanted = weight;
  };

  /** Cup pose with the rim on the lips; it tilts further as it empties. */
  const drinkAtMouth = (visual: MealItemVisual, taken: number): void => {
    const tilt = 0.55 + Math.min(0.6, taken * 0.13);
    // Turning up towards the face happens about the character's right.
    quaternion.setFromAxisAngle(scratch.copy(leftward).negate(), tilt);
    mouthPosition
      .copy(forward)
      .multiplyScalar(-visual.radius)
      .addScaledVector(UP, visual.size)
      .applyQuaternion(quaternion)
      .negate()
      .add(mouth);
  };

  /** Bread origin that puts its current bitten end between the lips. */
  const biteAtMouth = (visual: MealItemVisual, taken: number): void => {
    const portions = shownId ? mealPortions(shownId) : 1;
    const end = visual.size * (0.5 - Math.min(taken, portions - 1) / portions);
    mouthPosition
      .set(0, 0, -end + 0.012)
      .applyQuaternion(itemQuaternion)
      .add(mouth);
  };

  /** Fork from the dish to the mouth. `on` blends the hand from its rest to the fork. */
  const poseFork = (
    side: ArmSide,
    dishPoint: THREE.Vector3,
    progress: MealProgress,
    on: number,
  ): void => {
    if (!props?.fork) return;
    const { target } = arms[side];
    const { reach, work } = progress;
    direction(side, 0.3, -0.75, 0.6, toolDirection);
    direction(side, 0.55, 0.05, -0.8, toolAtMouth);
    tip
      .copy(dishPoint)
      .addScaledVector(UP, 0.03 - work * 0.03)
      .addScaledVector(leftward, (side === 'right' ? -1 : 1) * 0.02);
    tipAtMouth.copy(mouth).addScaledVector(forward, 0.004);
    tip.lerp(tipAtMouth, reach);
    // Arc outwards so the fork does not cut through the chest.
    tip.addScaledVector(forward, Math.sin(reach * Math.PI) * 0.06);
    toolDirection.lerp(toolAtMouth, reach).normalize();
    grip.copy(tip).addScaledVector(toolDirection, -CUTLERY_LENGTH * 0.78);

    const fingers = blendDirection(side, [0.25, -0.35, 0.9], [0.6, 0.62, -0.25], reach, scratch);
    target.fingers.lerp(fingers, on).normalize();
    const palmTo = blendDirection(side, [0.35, -0.9, -0.2], [0.35, -0.3, -0.85], reach, scratch);
    target.palm.lerp(palmTo, on).normalize();
    target.curl = mix(target.curl, 0.7, on);
    const palmLength = rig.lengths(side)[2];
    scratch
      .copy(grip)
      .addScaledVector(target.fingers, -palmLength)
      .addScaledVector(target.palm, -0.014);
    target.wrist.lerp(scratch, on);
    arms[side].wanted = Math.max(arms[side].wanted, on);

    // The fork appears in the hand once the fingers have closed on it.
    if (on > 0.5) {
      scratch.copy(tip).addScaledVector(toolDirection, -CUTLERY_LENGTH);
      place(props.fork, scratch, lookAlong(toolDirection, UP, quaternion));
      // Loaded from the stab until the lips close around it.
      if (props.morsel) props.morsel.visible = progress.loaded;
    }
  };

  /** Knife sawing beside the fork. */
  const poseKnife = (side: ArmSide, progress: MealProgress, on: number): void => {
    if (!props?.knife) return;
    const { target } = arms[side];
    direction(side, 0.35, -0.6, 0.72, toolDirection);
    const saw = Math.sin(progress.work * Math.PI * 6) * 0.018;
    tip
      .copy(spotPoint)
      .addScaledVector(UP, mix(0.06, 0.022, progress.work))
      .addScaledVector(leftward, (side === 'right' ? -1 : 1) * 0.035)
      .addScaledVector(spotForward, saw);
    grip.copy(tip).addScaledVector(toolDirection, -CUTLERY_LENGTH * 0.72);
    direction(side, 0.25, -0.35, 0.9, target.fingers);
    direction(side, 0.35, -0.9, -0.2, target.palm);
    target.curl = 0.7;
    const palmLength = rig.lengths(side)[2];
    target.wrist
      .copy(grip)
      .addScaledVector(target.fingers, -palmLength)
      .addScaledVector(target.palm, -0.014);
    arms[side].wanted = on;
    if (on > 0.5) {
      scratch.copy(tip).addScaledVector(toolDirection, -CUTLERY_LENGTH);
      place(props.knife, scratch, lookAlong(toolDirection, UP, quaternion));
    }
  };

  /** Rests on the table: the pose of the item when no hand holds it. */
  const tablePose = (visual: MealItemVisual, position: THREE.Vector3, turned: THREE.Quaternion) => {
    position.copy(spotPoint);
    if (visual.shape === 'bread') {
      position.y += PLATE_SURFACE_Y + visual.radius * 0.72;
      basisX.crossVectors(UP, spotForward);
      lookAlong(scratch.copy(basisX).negate(), UP, turned);
    } else {
      if (visual.shape === 'cup') position.y += 0.008;
      turned.identity();
    }
  };

  /** Standing at the table: both hands (one for a cup) lower the dish and let go. */
  const poseServing = (visual: MealItemVisual, seconds: number): void => {
    const down = smooth(seconds, 0.45, 1.15);
    const release = smooth(seconds, 1.25, DINE_SERVE_SECONDS);
    if (visual.shape === 'cup') {
      poseInHand(visual, null, 0);
      tablePose(visual, mouthPosition, quaternion);
      itemPosition.lerp(mouthPosition, down);
      itemQuaternion.identity();
      const { target } = arms.right;
      direction('right', 0.12, -0.25 * down, 1, target.fingers);
      direction('right', 1, 0, -0.12, target.palm);
      grip.copy(itemPosition).addScaledVector(UP, visual.size * 0.5);
      holdAt(target, grip, visual.radius, 'right');
      target.curl = mix(0.62, 0.15, release);
      arms.right.wanted = 1 - release;
    } else {
      carryPosition.copy(chest).addScaledVector(UP, -0.32).addScaledVector(forward, 0.32);
      grip.copy(carryPosition).lerp(spotPoint, down);
      const dishAt = mouthPosition.copy(grip);
      const width = visual.shape === 'bowl' ? visual.radius : 0.112;
      for (const side of ['left', 'right'] as const) {
        const { target } = arms[side];
        direction(side, 0.4, -0.2 * down, 0.9, target.fingers);
        direction(side, 0.85, mix(0.5, 0.1, down), -0.35, target.palm);
        target.curl = mix(0.25, 0.1, release);
        scratch
          .copy(dishAt)
          .addScaledVector(leftward, (side === 'right' ? -1 : 1) * (width + release * 0.05))
          .addScaledVector(UP, 0.014 + release * 0.08);
        holdAt(target, scratch, 0.002, side);
        arms[side].wanted = 1 - release;
      }
      tablePose(visual, itemPosition, itemQuaternion);
      itemPosition.sub(spotPoint).add(dishAt);
      if (props?.dish) place(props.dish, dishAt, quaternion.identity());
    }
  };

  /** Seated at the table with a confirmed meal. */
  const poseAtTable = (visual: MealItemVisual, progress: MealProgress): void => {
    tablePose(visual, itemPosition, itemQuaternion);
    if (visual.shape === 'cup' || (visual.shape === 'bread' && !props?.fork)) {
      const side: ArmSide = 'right';
      const { target } = arms[side];
      const { reach } = progress;
      if (visual.shape === 'cup') {
        blendDirection(side, [0.3, -0.1, 1], [0.62, 0.5, -0.1], reach, target.fingers);
        blendDirection(side, [1, 0, -0.3], [0.45, -0.35, -0.8], reach, target.palm);
        target.curl = 0.62;
        drinkAtMouth(visual, progress.taken);
        itemPosition.lerp(mouthPosition, reach);
        itemQuaternion.slerp(quaternion, reach);
        grip
          .set(0, visual.size * 0.5, 0)
          .applyQuaternion(itemQuaternion)
          .add(itemPosition);
        holdAt(target, grip, visual.radius, side);
      } else {
        // Picked up from the plate, held over it between bites.
        blendDirection(side, [0.3, 0.1, 1], [0.35, 0.85, 0.1], reach, target.fingers);
        blendDirection(side, [0.45, 0.85, 0], [1, -0.15, 0.1], reach, target.palm);
        target.curl = 0.6;
        breadFromHand(target, side, quaternion);
        const lifted = progress.grip;
        itemQuaternion.slerp(quaternion, lifted);
        scratch.copy(spotPoint).addScaledVector(UP, 0.13).addScaledVector(spotForward, -0.08);
        itemPosition.lerp(scratch, lifted);
        biteAtMouth(visual, progress.taken);
        itemPosition.lerp(mouthPosition, reach);
        grip
          .set(0, 0, -visual.size * 0.14)
          .applyQuaternion(itemQuaternion)
          .add(itemPosition);
        holdAt(target, grip, visual.radius * 0.8, side);
      }
      arms[side].wanted = progress.grip;
      return;
    }

    // Spanish table manners: fork in the left hand when there is a knife, otherwise in the right.
    const forkSide: ArmSide = props?.knife ? 'left' : 'right';
    const { target } = arms[forkSide];
    direction(forkSide, 0.25, -0.35, 0.9, target.fingers);
    direction(forkSide, 0.35, -0.9, -0.2, target.palm);
    scratch
      .copy(spotPoint)
      .addScaledVector(UP, visual.shape === 'bowl' ? visual.size * 0.85 : 0.03);
    if (visual.shape === 'bread') {
      // The fork works at the end that is eaten next.
      const portions = shownId ? mealPortions(shownId) : 1;
      const end = visual.size * (0.5 - progress.taken / portions);
      basisX.crossVectors(UP, spotForward);
      scratch.addScaledVector(basisX, -end * 0.6);
    }
    tip.copy(scratch);
    target.wrist.copy(spotPoint).addScaledVector(spotForward, -0.2).addScaledVector(UP, 0.1);
    poseFork(forkSide, forkPoint.copy(tip), progress, progress.grip);
    if (props?.knife) {
      poseKnife('right', progress, progress.grip);
    } else {
      // The free hand steadies the bowl.
      bowlHand('left', visual, progress.grip);
    }
  };
  return {
    restore: () => rig.restore(),
    apply(frame) {
      setItem(frame.itemId);
      const { delta, stage, meal } = frame;
      const ease = 1 - Math.exp(-9 * Math.max(0, delta));
      const progress =
        meal && frame.itemId ? mealProgress(frame.itemId, meal.place, meal.elapsedMs) : null;
      const dining = stage !== 'none' && frame.spot !== null;
      // A finished hand meal is gone; at a table the empty dish stays until the diner leaves.
      const finished = progress?.done === true && !dining;
      const orphaned = meal?.place === 'table' && !dining;
      const active = props !== null && !frame.hidden && !finished && !orphaned;

      arms.left.wanted = 0;
      arms.right.wanted = 0;
      let lean = 0;
      let nod = 0;

      if (active && props) {
        root.updateWorldMatrix(true, false);
        parentInverse.copy(root.matrixWorld).invert();
        root.getWorldQuaternion(rootQuaternion);
        forward.copy(DEFAULT_ROOT_FORWARD).applyQuaternion(rootQuaternion).setY(0).normalize();
        leftward.crossVectors(UP, forward);
        if (frame.spot) {
          spotPoint.set(frame.spot.x, frame.spot.y, frame.spot.z);
          spotForward.set(Math.sin(frame.spot.rotation), 0, Math.cos(frame.spot.rotation));
        }

        const seatedMeal = dining && stage === 'seated' && progress !== null;
        if (stage === 'serving') {
          const down = smooth(frame.stageSeconds, 0.45, 1.15);
          const back = smooth(frame.stageSeconds, 1.2, DINE_SERVE_SECONDS);
          lean = 0.52 * down * (1 - back);
          nod = 0.25 * (1 - back);
        } else if (seatedMeal) {
          lean = 0.2 * progress.grip;
          nod = mix(0.22, 0.02, progress.reach) * progress.grip;
        } else if (progress && !dining) {
          nod = mix(0.12, 0, progress.reach) * progress.grip;
        }
        if (progress && mealStyle(frame.itemId!, meal!.place) === 'sip')
          nod -= 0.16 * progress.reach;
        if (progress?.chewing) nod += Math.sin(meal!.elapsedMs * 0.014) * 0.018;
      }

      swap += ((frame.waving && !dining ? 1 : 0) - swap) * ease;
      rig.bend(forward, lean, nod);

      if (active && props) {
        rig.shoulder('left', shoulders.left);
        rig.shoulder('right', shoulders.right);
        chest.lerpVectors(shoulders.left, shoulders.right, 0.5);
        rig.head.updateWorldMatrix(true, false);
        rig.head
          .getWorldPosition(mouth)
          .addScaledVector(UP, MOUTH_UP)
          .addScaledVector(forward, MOUTH_FORWARD);

        hideAll();
        const { item } = props;
        item.setTaken(progress?.taken ?? 0);
        if (dining) {
          if (stage === 'serving') {
            poseServing(item, frame.stageSeconds);
            if (item.shape === 'cup' && props.dish) {
              // The saucer travels under the cup.
              scratch.copy(itemPosition);
              scratch.y -= 0.008;
              place(props.dish, scratch, quaternion.identity());
            }
          } else {
            if (props.dish) place(props.dish, spotPoint, quaternion.identity());
            if (stage === 'seated' && progress && !progress.done) {
              restCutlery();
              poseAtTable(item, progress);
            } else {
              restCutlery();
              tablePose(item, itemPosition, itemQuaternion);
            }
          }
        } else {
          poseInHand(item, progress, swap);
        }
        place(item.object, itemPosition, itemQuaternion);
      } else {
        hideAll();
      }

      for (const side of ['left', 'right'] as const) {
        const arm = arms[side];
        arm.weight += (arm.wanted - arm.weight) * ease;
        // Elbows hang down and slightly out.
        pole
          .set(0, -1, 0)
          .addScaledVector(leftward, side === 'right' ? -0.35 : 0.35)
          .addScaledVector(forward, -0.25);
        rig.pose(side, arm.target, pole, arm.weight);
      }
      return active;
    },
    attach() {
      root.add(group);
      return () => {
        rig.restore();
        root.remove(group);
      };
    },
  };
}
