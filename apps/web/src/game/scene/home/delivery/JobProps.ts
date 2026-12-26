import {
  WORKER_STEP_SECONDS,
  pathLength,
  type DeliveryJob,
  type FurnitureDefinition,
} from '@the-simsis/game-config';
import type { HomeItem, Vec2 } from '@the-simsis/game-types';
import * as THREE from 'three';
import type { DetailLevel } from '../../../settings/GraphicsConfig';
import { boundsOf, type SlotGeometries } from '../../mall/geometryKit';
import type { WorkPose } from '../../workLayer';
import type { AssemblyStage, Performance } from '../assembly/AssemblyStage';
import type { AssemblyStages } from '../assembly/AssemblyStages';
import { workerSecondsOf } from '../assembly/playerPace';
import type { HomeKit } from '../HomeFurniture';
import { disposeHomeGeometries, type HomeGeometries, type HomeSlot } from '../homeGeometry';
import { CLOSED, Carton } from './carton';
import { Hands } from './hands';
import { openingAt, ramp, unrolledAt, type JobMoment, type Opening } from './jobTimeline';
import { flatPackage, packageOf, type Package } from './packages';
import { Pose } from './pose';
import {
  BUNDLE,
  ROLL,
  TRUCK_GRIP,
  TRUCK_PLATE,
  buildBundle,
  buildFoam,
  buildHandTruck,
  buildRoll,
} from './props';

/** Between the worker and the axle of the truck in front, in metres. */
const TRUCK_AHEAD = 0.74;
/** How much the truck leans back on the worker while it rolls, in radians. */
const TRUCK_TILT = 0.36;
/** Where the truck waits, beside the worker. */
const TRUCK_PARKED = { x: 0.56, z: 0.02 } as const;
/** Metres before the furniture at which the truck goes to the side, when the box goes on top of it. */
const TURN_ASIDE = 0.9;
/** Height of the underside of a box in the arms, and its distance from the body. */
const ARMS = { y: 0.84, z: 0.19 } as const;
/** A rug on the right shoulder. */
const SHOULDER = { x: -0.21, y: 1.55, z: 0.1 } as const;
const UP = new THREE.Vector3(0, 1, 0);
const RIGHT = new THREE.Vector3(1, 0, 0);
const ONE = new THREE.Vector3(1, 1, 1);

interface JobPropsOptions {
  readonly job: DeliveryJob;
  readonly item: HomeItem;
  /** The boxes of the flat, where what comes in parts is put together. */
  readonly stages: AssemblyStages;
  readonly piece: FurnitureDefinition;
  readonly kit: HomeKit;
  readonly cardboard: THREE.Material;
  readonly detail: DetailLevel;
  /** Whether the hand truck can be left at a point of the floor. */
  readonly isFree: (point: Vec2) => boolean;
}

/**
 * Everything one worker handles in one job (TASK-082): the hand truck, the box with the piece inside,
 * or the rolled rug, and the cardboard that is left. `update` puts all of it where it is at a moment
 * and tells where the hands go. The owner calls `dispose`.
 */
export class JobProps {
  readonly group = new THREE.Group();
  private readonly pack: Package;
  private readonly truck: THREE.Group | null = null;
  private readonly box = new THREE.Group();
  /** The piece, from the middle of the underside of the box. */
  private readonly content = new THREE.Group();
  private readonly carton: Carton | null = null;
  private readonly cartonMesh: THREE.Mesh | null = null;
  private readonly foam: THREE.Group | null = null;
  private readonly bundle: THREE.Mesh;
  private readonly roll: THREE.Group | null = null;
  private readonly hands = new Hands();
  private readonly geometries: (HomeGeometries | SlotGeometries)[] = [];
  /** Side of the worker on which the truck waits. */
  private readonly parkedSide: 1 | -1;
  /** Where the piece is put together, if it comes in parts. */
  private readonly stage: AssemblyStage | null = null;
  /** What the body does while it is: it walks round, unlike with what comes whole. */
  performance: Performance | null = null;

  // Written again each frame.
  private readonly worker = new THREE.Matrix4();
  private readonly toWorker = new THREE.Matrix4();
  private readonly truckPose = new Pose();
  private readonly carried = new Pose();
  private readonly placed = new Pose();
  private readonly shown = new Pose();
  private readonly scratch = new Pose();
  private readonly point = new THREE.Vector3();
  private readonly turn = new THREE.Quaternion();

  constructor(private readonly options: JobPropsOptions) {
    const { job, detail, cardboard } = options;
    this.parkedSide = this.pickSide();
    this.pack = this.packPiece();
    const { size, base, kind } = this.pack;
    this.box.add(this.content);
    if (kind === 'box') {
      this.carton = new Carton(size);
      this.cartonMesh = new THREE.Mesh(this.carton.geometry, cardboard);
      this.cartonMesh.castShadow = true;
      // The hard shadows of Low draw stripes on something this thin.
      this.cartonMesh.receiveShadow = detail !== 'low';
      this.box.add(this.cartonMesh);
    } else {
      this.roll = this.meshes(buildRoll(size.x, detail));
      this.group.add(this.roll);
    }
    if (this.pack.foam) {
      this.foam = this.meshes(buildFoam(size.x, size.z, detail));
      this.group.add(this.foam);
    }
    if (!this.pack.byHand && this.bringsSomething) {
      this.truck = this.meshes(buildHandTruck(detail));
      this.group.add(this.truck);
    }
    this.bundle = buildBundle(size, cardboard);
    this.group.add(this.box, this.bundle);

    // Where the box is opened: its middle, over the place of the piece.
    this.placed.turn.setFromAxisAngle(UP, job.box.rotation);
    this.placed.position
      .set(base.x, 0, base.z)
      .applyQuaternion(this.placed.turn)
      .add(this.point.set(job.box.x, job.box.y, job.box.z));
    this.stage = this.borrowStage();
  }

  /** The whole piece in its box, or a flat box that says nothing of what is inside until it is opened. */
  private packPiece(): Package {
    const { job, piece, kit } = this.options;
    if (piece.assembly && job.work !== 'unpack') {
      return flatPackage(new THREE.Vector3(...piece.assembly.box));
    }
    const geometries = kit.library.single(piece);
    const pack = packageOf(piece, boundsOf(geometries as SlotGeometries));
    this.content.add(this.meshes(geometries));
    this.content.children[0]!.position.copy(pack.base).negate();
    return pack;
  }

  private get bringsSomething(): boolean {
    return this.options.job.work !== 'finish';
  }

  private borrowStage(): AssemblyStage | null {
    const { job, item, stages } = this.options;
    if (job.work !== 'assemble' && job.work !== 'finish') return null;
    const stage = stages.borrow(item);
    stage?.begin(job.done, {
      from: job.route.at(-1)!,
      secondsOf: workerSecondsOf,
      takesCardboard: true,
    });
    // Nothing is there until the box is; one from before is as the player left it.
    if (stage && job.work === 'assemble') stage.group.visible = false;
    else if (job.done > 0) stage?.rest(job.done);
    else stage?.closed();
    return stage;
  }

  private meshes(geometries: HomeGeometries | SlotGeometries): THREE.Group {
    this.geometries.push(geometries);
    const group = new THREE.Group();
    for (const [slot, geometry] of Object.entries(geometries)) {
      const mesh = new THREE.Mesh(geometry, this.options.kit.palette.get(slot as HomeSlot));
      mesh.castShadow = slot !== 'glass';
      mesh.receiveShadow = true;
      group.add(mesh);
    }
    return group;
  }

  private pickSide(): 1 | -1 {
    const { job, isFree } = this.options;
    const stand = job.route.at(-1)!;
    const beside = (side: 1 | -1): Vec2 => ({
      x: stand.x + Math.cos(job.facing) * TRUCK_PARKED.x * side,
      z: stand.z - Math.sin(job.facing) * TRUCK_PARKED.x * side,
    });
    return isFree(beside(-1)) || !isFree(beside(1)) ? -1 : 1;
  }

  /** Puts everything where it is, and says what the worker does with the hands; null for nothing. */
  update(moment: JobMoment): WorkPose | null {
    const { position, heading, stage, progress } = moment;
    // The load waits on the landing while the first worker greets.
    this.group.visible = !moment.hidden && stage !== 'gone' && stage !== 'greeting';
    if (!this.group.visible) return null;
    this.turn.setFromAxisAngle(UP, heading);
    this.worker.compose(this.point.set(position.x, 0, position.z), this.turn, ONE);
    this.toWorker.copy(this.worker).invert();
    this.hands.reset();
    this.performance = null;
    if (stage === 'unpacking' && this.stage) return this.assemble(this.stage, moment);
    if (stage === 'leaving') this.leave(progress);
    else if (stage === 'unpacking') this.unpack(progress);
    else if (stage === 'dropping') this.bring(progress, this.isRaised ? 1 : 0);
    else {
      const left = (1 - progress) * pathLength(this.options.job.route);
      this.bring(0, this.isRaised ? 1 - ramp(left, 0, TURN_ASIDE) : 0);
    }
    return this.hands.pose();
  }

  // -------------------------------------------------------------------------
  // The way in
  // -------------------------------------------------------------------------

  /** The box goes on a table or a worktop, where the truck would run into it. */
  private get isRaised(): boolean {
    return this.options.job.box.y > 0.2;
  }

  /**
   * Carrying the load and, from `drop` 0 to 1, leaving it in its place. `aside` 1 has the truck beside
   * the worker already.
   */
  private bring(drop: number, aside: number): void {
    this.bundle.visible = false;
    this.box.visible = this.bringsSomething;
    if (!this.bringsSomething) return;
    if (this.foam) this.foam.visible = false;
    const parked = Math.max(aside, ramp(drop, 0.62, 1));
    this.poseTruck((1 - ramp(drop, 0, 0.25)) * (1 - aside), parked);
    if (this.roll) {
      this.carryRoll(ramp(drop, 0, 0.9));
      return;
    }
    this.carton!.pose(CLOSED);
    this.content.visible = false;
    this.poseCarried();
    const slide = ramp(drop, 0.12, 0.85);
    this.boxAt(this.shown.between(this.carried, this.centred(this.placed), slide), slide);

    if (this.truck) {
      const held = 1 - ramp(drop, 0.3, 0.45);
      this.holdTruck();
      if (held < 1) this.holdBox(this.shown);
    } else this.holdBox(this.shown);
  }

  /** `rolling` 1 leans on the worker and 0 stands; `parked` 1 is beside them. */
  private poseTruck(rolling: number, parked: number): void {
    if (!this.truck) return;
    const { position, turn } = this.truckPose;
    position
      .set(
        this.parkedSide * TRUCK_PARKED.x * parked,
        0,
        TRUCK_AHEAD + (TRUCK_PARKED.z - TRUCK_AHEAD) * parked,
      )
      .applyMatrix4(this.worker);
    turn.copy(this.turn).multiply(this.scratch.turn.setFromAxisAngle(RIGHT, -TRUCK_TILT * rolling));
    this.truckPose.putOn(this.truck);
  }

  /** The middle of the box on the truck, or in the arms. */
  private poseCarried(): void {
    const { carrySize, carryTurn } = this.pack;
    const { position, turn } = this.carried;
    if (this.truck) {
      position
        .set(0, TRUCK_PLATE.y + carrySize.y / 2, TRUCK_PLATE.z + carrySize.z / 2)
        .applyQuaternion(this.truckPose.turn)
        .add(this.truckPose.position);
      turn.copy(this.truckPose.turn).multiply(carryTurn);
      return;
    }
    position.set(0, ARMS.y + carrySize.y / 2, ARMS.z + carrySize.z / 2).applyMatrix4(this.worker);
    turn.copy(this.turn).multiply(carryTurn);
  }

  /** A place on the floor of the box as one of its middle. */
  private centred(pose: Pose): Pose {
    this.scratch.position.copy(pose.position);
    this.scratch.position.y += this.pack.size.y / 2;
    this.scratch.turn.copy(pose.turn);
    return this.scratch;
  }

  /** Puts the box by its middle, a little up while it is on its way. */
  private boxAt(pose: Pose, slide: number): void {
    pose.position.y += Math.sin(Math.PI * slide) * 0.06;
    // Laid down from its end, no corner goes under the floor.
    const { x, y, z } = this.pack.size;
    const down = this.point
      .set(0, 1, 0)
      .applyQuaternion(this.scratch.turn.copy(pose.turn).invert());
    const reach = (Math.abs(down.x) * x + Math.abs(down.y) * y + Math.abs(down.z) * z) / 2;
    pose.position.y = Math.max(pose.position.y, reach);
    pose.putOn(this.box);
    const underside = -this.pack.size.y / 2;
    this.cartonMesh!.position.y = underside;
    this.content.position.y = underside;
  }

  private holdTruck(): void {
    for (const side of ['left', 'right'] as const) {
      this.point
        .set(side === 'left' ? TRUCK_GRIP.x : -TRUCK_GRIP.x, TRUCK_GRIP.y, TRUCK_GRIP.z)
        .applyQuaternion(this.truckPose.turn)
        .add(this.truckPose.position)
        .applyMatrix4(this.toWorker);
      this.hands.grip(side, this.point);
    }
  }

  /** Both hands under the sides of the box, wherever it is. */
  private holdBox(pose: Pose): void {
    const { carrySize } = this.pack;
    this.point.copy(pose.position).applyMatrix4(this.toWorker);
    const { x, y, z } = this.point;
    const half = Math.min(0.36, carrySize.x / 2 + 0.02);
    this.hands.carry(x, y - carrySize.y / 2 + 0.05, Math.min(0.55, z), half);
  }

  // -------------------------------------------------------------------------
  // Rugs
  // -------------------------------------------------------------------------

  /** +1 when the worker is at the front edge of the rug, -1 at the back. */
  private get rugEdge(): 1 | -1 {
    const { job } = this.options;
    const stand = job.route.at(-1)!;
    const ahead =
      (stand.x - job.box.x) * Math.sin(job.box.rotation) +
      (stand.z - job.box.z) * Math.cos(job.box.rotation);
    return ahead >= 0 ? 1 : -1;
  }

  private carryRoll(down: number): void {
    this.content.visible = false;
    this.carried.position.set(SHOULDER.x, SHOULDER.y, SHOULDER.z).applyMatrix4(this.worker);
    this.carried.turn.copy(this.turn).multiply(this.pack.carryTurn);
    this.rollAt(0, this.scratch);
    this.shown.between(this.carried, this.scratch, down).putOn(this.roll!);
    this.roll!.scale.set(1, ROLL.radius, ROLL.radius);
    this.point.copy(this.shown.position).applyMatrix4(this.toWorker);
    if (down < 0.35) this.hands.shoulder(this.point);
    else this.hands.push(this.point, 0.3);
  }

  /** Where the roll is with part of the rug on the floor, and how thick. */
  private rollAt(unrolled: number, pose: Pose): number {
    const depth = this.pack.size.z;
    const radius = ROLL.core + (ROLL.radius - ROLL.core) * Math.sqrt(1 - unrolled);
    pose.turn.copy(this.placed.turn);
    pose.position
      .set(0, radius, this.rugEdge * (depth / 2 - depth * unrolled))
      .applyQuaternion(this.placed.turn)
      .add(this.placed.position);
    return radius;
  }

  private unroll(progress: number): void {
    const unrolled = unrolledAt(progress);
    const radius = this.rollAt(unrolled, this.shown);
    this.shown.putOn(this.roll!);
    this.roll!.scale.set(1, radius, radius);
    this.roll!.visible = unrolled < 0.995;
    this.placed.putOn(this.box);
    this.content.visible = unrolled > 0.001;
    this.content.scale.z = Math.max(0.001, unrolled);
    // As high as it is drawn at home, just over the floor.
    this.content.position.set(
      0,
      this.pack.base.y,
      (this.rugEdge * this.pack.size.z * (1 - unrolled)) / 2,
    );
    this.point.copy(this.shown.position).applyMatrix4(this.toWorker);
    if (unrolled < 0.45) this.hands.push(this.point, 0.3);
  }

  // -------------------------------------------------------------------------
  // Boxes
  // -------------------------------------------------------------------------

  private unpack(progress: number): void {
    this.poseTruck(0, 1);
    this.bundle.visible = false;
    if (this.roll) {
      this.unroll(progress);
      return;
    }
    const { fit } = this.pack;
    const opening = openingAt(this.options.piece, progress);
    const { flaps, fold, lift, gather } = opening;
    this.carton!.pose({ flaps, fold });
    this.boxAt(this.shown.between(this.centred(this.placed), this.scratch, 0), 0);
    // It takes its real size as the cardboard lets it.
    const free = ramp(fold, 0, 0.9);
    this.content.visible = flaps[0] > 0;
    this.content.scale.lerpVectors(fit, ONE, free);
    this.content.position.y += 0.004 + this.climb * lift;
    this.cartonMesh!.visible = gather === 0;
    this.poseFoam(opening);
    this.work(opening);
    if (gather > 0) this.pickUp(gather);
  }

  /** From the box to the place of a hanging piece, in metres. */
  private get climb(): number {
    return this.options.piece.layer === 'wall' ? this.pack.base.y - this.options.job.box.y : 0;
  }

  /** The polystyrene goes from the top of the piece to the feet of the worker. */
  private poseFoam({ flaps, foam, gather }: Opening): void {
    if (!this.foam) return;
    this.foam.visible = flaps[0] > 0 && gather === 0;
    const top = this.scratch;
    top.position.copy(this.placed.position);
    top.position.y += this.pack.size.y - 0.07;
    top.turn.copy(this.placed.turn);
    this.point.set(-this.parkedSide * 0.5, 0.01, 0.05).applyMatrix4(this.worker);
    this.foam.position.lerpVectors(top.position, this.point, ramp(foam, 0.35, 1));
    this.foam.position.y += Math.sin(Math.PI * Math.min(1, foam * 1.4)) * 0.18;
    this.foam.quaternion.copy(top.turn);
  }

  /** What the hands do at each step of opening the box. */
  private work({ cut, flaps, foam, fold, lift }: Opening): void {
    const { size } = this.pack;
    const local = (x: number, y: number, z: number) =>
      this.point
        .set(x, y, z)
        .applyQuaternion(this.placed.turn)
        .add(this.placed.position)
        .applyMatrix4(this.toWorker);
    if (lift > 0) {
      const { y } = local(0, this.climb * lift, 0);
      this.hands.carry(this.point.x, y + 0.12, this.point.z - 0.1, Math.min(0.34, size.x / 2));
      return;
    }
    if (fold > 0) {
      this.nearEdge(this.carton!.rim(fold));
      this.hands.push(this.point, 0.34);
      return;
    }
    if (foam > 0 && this.foam) {
      this.point.copy(this.foam.position).applyMatrix4(this.toWorker);
      this.hands.carry(this.point.x, this.point.y, this.point.z, Math.min(0.32, size.x / 2));
      return;
    }
    // They open one after another.
    const moving = flaps.filter((flap) => flap > 0).length - 1;
    if (moving >= 0) {
      this.carton!.flapEdge(moving, flaps[moving]!, 0, this.point);
      local(this.point.x, this.point.y, this.point.z);
      if (moving < 2) this.hands.press(this.point, 0.14);
      else this.hands.pinch(this.point.x > 0 ? 'left' : 'right', this.point);
      return;
    }
    // The cutter runs along the tape while the other hand holds the box.
    local((cut - 0.5) * size.x, size.y + 0.03, 0);
    this.hands.pinch('right', this.point);
    this.nearEdge(size.y);
    this.hands.rest('left', this.point);
  }

  /** The point of the edge of the box closest to the worker, in their frame. */
  private nearEdge(height: number): void {
    const { size } = this.pack;
    const { point } = this;
    point
      .setFromMatrixPosition(this.worker)
      .sub(this.placed.position)
      .applyQuaternion(this.scratch.turn.copy(this.placed.turn).invert());
    point.x = THREE.MathUtils.clamp(point.x, -size.x / 2, size.x / 2);
    point.z = THREE.MathUtils.clamp(point.z, -size.z / 2, size.z / 2);
    point.y = height;
    point.applyQuaternion(this.placed.turn).add(this.placed.position).applyMatrix4(this.toWorker);
  }

  /** The folded cardboard, from the floor to the arms. */
  private pickUp(amount: number): void {
    this.nearEdge(0.3);
    const { x, y, z } = this.point;
    this.bundle.visible = true;
    this.point.set(x * (1 - amount), y + (BUNDLE.y - y) * amount, z + (BUNDLE.z - z) * amount);
    this.bundleAt(this.point, 0);
  }

  /** Puts the cardboard in the frame of the worker, with a hand at each side. */
  private bundleAt(local: THREE.Vector3, tilt: number): void {
    const { width, height } = (this.bundle.geometry as THREE.BoxGeometry).parameters;
    this.hands.carry(local.x, local.y - height * 0.2, local.z, width / 2);
    this.bundle.position.copy(local).applyMatrix4(this.worker);
    this.bundle.quaternion
      .copy(this.turn)
      .multiply(this.scratch.turn.setFromAxisAngle(RIGHT, -tilt));
  }

  // -------------------------------------------------------------------------
  // In parts
  // -------------------------------------------------------------------------

  /** Opens the box and puts the piece together, step by step (TASK-084). */
  private assemble(stage: AssemblyStage, moment: JobMoment): WorkPose | null {
    const { opensAt, buildsAt, done } = this.options.job;
    const opening = buildsAt - opensAt;
    this.box.visible = false;
    this.bundle.visible = false;
    this.poseTruck(0, 1);
    stage.group.visible = true;
    const { working } = moment;
    if (working < opening) this.performance = stage.open(working / opening);
    else {
      const built = working - opening;
      const last = this.options.piece.assembly!.steps - 1;
      const step = Math.min(last, done + Math.floor(built / WORKER_STEP_SECONDS));
      this.performance = stage.build(step, built - (step - done) * WORKER_STEP_SECONDS);
    }
    return this.performance.work;
  }

  // -------------------------------------------------------------------------
  // The way out
  // -------------------------------------------------------------------------

  private leave(progress: number): void {
    // From here the piece is part of the furniture of the home, or its box one of the boxes there.
    this.box.visible = false;
    // A moment later, so that there is no gap while the furniture of the home is drawn again.
    if (this.stage && progress > 0.03) this.stage.group.visible = false;
    if (this.roll) this.roll.visible = false;
    if (this.foam) this.foam.visible = false;
    this.bundle.visible = this.pack.kind === 'box' && this.options.job.work !== 'leave';
    const taken = ramp(progress, 0, 0.12);
    this.poseTruck(taken, 1 - taken);
    if (!this.bundle.visible) return;
    if (!this.truck) {
      this.bundleAt(this.point.set(0, BUNDLE.y, BUNDLE.z), 0);
      return;
    }
    // The cardboard goes on the truck.
    const { height } = (this.bundle.geometry as THREE.BoxGeometry).parameters;
    this.point
      .set(0, TRUCK_PLATE.y + height / 2, TRUCK_PLATE.z + BUNDLE.thickness)
      .applyQuaternion(this.truckPose.turn)
      .add(this.truckPose.position)
      .applyMatrix4(this.toWorker);
    const from = this.scratch.position.set(0, BUNDLE.y, BUNDLE.z);
    this.bundleAt(this.point.lerpVectors(from, this.point, taken), TRUCK_TILT * taken);
    if (taken > 0.7) this.holdTruck();
  }

  dispose(): void {
    if (this.stage) this.options.stages.giveBack(this.options.job.itemId);
    for (const geometries of this.geometries) disposeHomeGeometries(geometries);
    this.carton?.dispose();
    this.bundle.geometry.dispose();
  }
}
