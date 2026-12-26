import type { FurnitureDefinition, WalkabilityGrid } from '@the-simsis/game-config';
import type { Vec2 } from '@the-simsis/game-types';
import * as THREE from 'three';
import type { DetailLevel } from '../../../settings/GraphicsConfig';
import { disposeSlots, type AssemblyStep, type SlotGeometries } from '../../mall/geometryKit';
import type { WorkPose } from '../../workLayer';
import { Carton, CLOSED } from '../delivery/carton';
import { Hands } from '../delivery/hands';
import { ramp } from '../delivery/jobTimeline';
import { Pose } from '../delivery/pose';
import { BUNDLE, buildBundle, buildScrewdriver } from '../delivery/props';
import type { HomeKit } from '../HomeFurniture';
import { holdPart, type Bodily } from './bodyHold';
import { screwHoles, type ScrewHole } from './contacts';
import { LoosePart, packParts } from './loosePart';
import { furnitureSteps } from './parts';
import {
  layOutParts,
  placeOnFloor,
  type FloorRect,
  type Pile,
  type WorkFloor,
} from './partsLayout';
import { WorkSpots, freeInside, type Spot } from './standing';
import { bodyAt, partPhases, turnPhases, type BodyMoment, type Phase } from './track';

const UP = new THREE.Vector3(0, 1, 0);
const ONE = new THREE.Vector3(1, 1, 1);
/** Depth kept free in front of the piece, to work. */
const WORK_DEPTH = 0.55;
/** Most screws of a step, and how far one sticks out before it goes in. */
const SCREWS = 2;
const SCREW_OUT = 0.03;
/** Share of the time of a screw in which the tool goes to it. */
const TOOL_ARRIVES = 0.16;
/** From the screw to the hand on the tool. */
const TOOL_GRIP = 0.155;
/** How far a hand gets: across, from the body, and up. */
const REACH = { across: 0.78, left: 0.18, shoulder: 1.45, arm: 0.66 } as const;
/** Room in front of a drawer to push it in. */
const DRAWER_ROOM = 0.26;
/** From the floor to a part that is carried, and from the body. */
const CARRY = { y: 1, z: 0.27, floor: 0.06 } as const;

export interface StageOptions {
  readonly piece: FurnitureDefinition;
  /** Middle of the place of the piece, and the way its front looks. */
  readonly centre: { readonly x: number; readonly z: number; readonly rotation: number };
  /** Its place on the floor. */
  readonly place: FloorRect;
  /** The best place to work from: the piles are round it. */
  readonly stand: Vec2;
  readonly kit: HomeKit;
  readonly cardboard: THREE.Material;
  readonly detail: DetailLevel;
  readonly grid: WalkabilityGrid;
  readonly floor: WorkFloor;
}

/** What the body of who builds does. */
export interface Performance {
  readonly position: Vec2;
  readonly heading: number;
  /** Metres a second. */
  readonly speed: number;
  readonly work: WorkPose | null;
}

/** Somebody who puts a piece together, from one step to the last one or until they stop. */
export interface BuildSession {
  /** Where they are when they begin, and go back to at the end. */
  readonly from: Vec2;
  /** How long each step takes, by its number. */
  readonly secondsOf: (step: number) => number;
  /** Whether they end with the folded cardboard in the arms. */
  readonly takesCardboard: boolean;
}

interface StepPlan {
  readonly phases: readonly Phase[];
  readonly spot: Spot;
  readonly holes: readonly ScrewHole[];
}

const headingTo = (from: Vec2, to: Vec2): number => Math.atan2(to.x - from.x, to.z - from.z);
const middle = ({ minX, maxX, minZ, maxZ }: FloorRect): Vec2 => ({
  x: (minX + maxX) / 2,
  z: (minZ + maxZ) / 2,
});

/**
 * A piece of furniture while it is put together (TASK-084): its box, the parts in piles on the floor, what
 * is built, the screws and the tool. `open`, `build` and `rest` put all of it where it is at a moment, and
 * say what the body does. It knows nothing of who builds: a worker or the player. The owner calls
 * `dispose`.
 */
export class AssemblyStage {
  readonly group = new THREE.Group();
  /** What this puts on the floor, for whoever else needs a place. */
  readonly rects: readonly FloorRect[];
  private readonly steps: readonly AssemblyStep[];
  private readonly parts: readonly (LoosePart | null)[];
  private readonly boxes: readonly (THREE.Box3 | null)[];
  private readonly turnStep: number;
  private readonly piles: readonly Pile[];
  private readonly spots: WorkSpots;
  private readonly body = new THREE.Group();
  private readonly placePose = new Pose();
  private readonly carton: Carton;
  private readonly cartonMesh: THREE.Mesh;
  private readonly bundle: THREE.Mesh;
  private readonly bundleSpot = new Pose();
  private readonly screws: THREE.InstancedMesh;
  private readonly tool = new THREE.Group();
  private readonly toolGeometries: SlotGeometries;
  private readonly hands = new Hands(true);
  private readonly plans = new Map<number, StepPlan>();
  /** The first step of this session, and where who builds begins and ends. */
  private first = 0;
  private from: Vec2;
  /** Seconds each step takes, by its number. */
  private lengthOf: (step: number) => number = () => 3;
  /** Whether who builds ends with the folded cardboard in the arms. */
  private takesCardboard = false;

  // Written again each frame.
  private readonly frame = new THREE.Matrix4();
  private readonly inverse = new THREE.Matrix4();
  private readonly bodily: Bodily = { frame: this.frame, inverse: this.inverse };
  private readonly shown = new Pose();
  private readonly target = new Pose();
  private readonly carried = new Pose();
  private readonly point = new THREE.Vector3();
  private readonly turn = new THREE.Quaternion();
  private readonly matrix = new THREE.Matrix4();

  constructor(private readonly options: StageOptions) {
    const { piece, centre, place, stand, kit, cardboard, detail, grid, floor } = options;
    this.from = stand;
    const steps = furnitureSteps(piece, detail);
    this.steps = steps.map((step) => step.how);
    this.turnStep = steps.findIndex((step) => step.how.turnsOver);
    this.parts = steps.map(({ part }, index) => part && new LoosePart(index, part, piece, kit));
    this.boxes = steps.map(
      ({ part }) => part && new THREE.Box3().setFromCenterAndSize(part.centre, part.size),
    );
    this.placePose.position.set(centre.x, 0, centre.z);
    this.placePose.turn.setFromAxisAngle(UP, centre.rotation);

    const size = new THREE.Vector3(...piece.assembly!.box);
    this.carton = new Carton(size);
    this.cartonMesh = new THREE.Mesh(this.carton.geometry, cardboard);
    this.cartonMesh.castShadow = true;
    // The hard shadows of Low draw stripes on something this thin.
    this.cartonMesh.receiveShadow = detail !== 'low';
    this.placePose.putOn(this.cartonMesh);
    this.bundle = buildBundle(size, cardboard);

    const loose = this.loose();
    const work = this.workArea(place);
    this.piles = layOutParts(
      loose.map((part) => ({ index: part.index, size: part.lying })),
      stand,
      work,
      floor,
    );
    this.rects = [...this.piles.map((pile) => pile.rect), this.layBundle(work)];
    for (const { x, z, isTurned, parts } of this.piles) {
      for (const { index, y } of parts) this.parts[index]!.pile(x, y + 0.012, z, isTurned);
    }
    const order = this.piles.flatMap((pile) => pile.parts.map((part) => part.index));
    packParts(loose, order, this.placePose, size);
    this.spots = new WorkSpots(grid, stand);

    this.screws = this.buildScrews();
    this.toolGeometries = buildScrewdriver(detail);
    for (const [slot, geometry] of Object.entries(this.toolGeometries)) {
      this.tool.add(new THREE.Mesh(geometry, kit.palette.get(slot as 'red')));
    }
    this.body.add(this.screws);
    this.group.add(this.body, this.cartonMesh, this.bundle, this.tool);
    this.group.add(...loose.map((part) => part.object));
  }

  /** The best place to work from. */
  get stand(): Vec2 {
    return this.options.stand;
  }

  private loose(): LoosePart[] {
    return this.parts.filter((part): part is LoosePart => part !== null);
  }

  /** The strip in front of the piece, where who builds has to be. */
  private workArea({ minX, maxX, minZ, maxZ }: FloorRect): FloorRect {
    const { stand } = this.options;
    return {
      minX: Math.min(minX, Math.max(minX - WORK_DEPTH, stand.x - 0.25)),
      maxX: Math.max(maxX, Math.min(maxX + WORK_DEPTH, stand.x + 0.25)),
      minZ: Math.min(minZ, Math.max(minZ - WORK_DEPTH, stand.z - 0.25)),
      maxZ: Math.max(maxZ, Math.min(maxZ + WORK_DEPTH, stand.z + 0.25)),
    };
  }

  /** The folded cardboard lies flat in a place of its own. */
  private layBundle(work: FloorRect): FloorRect {
    const { floor, stand } = this.options;
    const { width, height } = (this.bundle.geometry as THREE.BoxGeometry).parameters;
    const taken = [...floor.taken, ...this.piles.map((pile) => pile.rect)];
    const free = { ...floor, taken };
    const { x, z, isTurned, rect } = placeOnFloor(width, height, stand, work, free);
    this.bundleSpot.position.set(x, 0.012 + BUNDLE.thickness / 2, z);
    this.bundleSpot.turn
      .setFromAxisAngle(UP, isTurned ? Math.PI / 2 : 0)
      .multiply(this.turn.setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2));
    return rect;
  }

  private buildScrews(): THREE.InstancedMesh {
    const geometry = new THREE.CylinderGeometry(0.0095, 0.0095, 0.006, 8);
    const material = this.options.kit.palette.get('chrome');
    const screws = new THREE.InstancedMesh(geometry, material, this.steps.length * SCREWS);
    screws.count = 0;
    screws.frustumCulled = false;
    return screws;
  }

  /** Who builds and at what pace. It changes nothing on the floor. */
  begin(step: number, session: BuildSession): void {
    this.first = step;
    this.from = session.from;
    this.lengthOf = session.secondsOf;
    this.takesCardboard = session.takesCardboard;
    this.plans.clear();
  }

  // -------------------------------------------------------------------------
  // At rest
  // -------------------------------------------------------------------------

  /** Everything as it is with some steps done and nobody working. */
  rest(done: number): void {
    this.settle(done);
    this.tool.visible = false;
  }

  /** The parts of the steps before `step` in their place, and the others in their piles. */
  private settle(step: number): void {
    this.group.visible = true;
    this.body.visible = true;
    this.cartonMesh.visible = false;
    this.bundle.visible = true;
    this.bundleSpot.putOn(this.bundle);
    this.poseBody(this.isUpsideDown(step) ? 1 : 0, step);
    for (const part of this.loose()) {
      part.object.visible = true;
      part.object.scale.copy(ONE);
      if (part.index < step) this.putInPlace(part);
      else this.showLoose(part, part.piled);
    }
    this.showScrews(step, 0);
  }

  private putInPlace(part: LoosePart): void {
    if (part.object.parent !== this.body) this.body.add(part.object);
    part.final.putOn(part.object);
  }

  private showLoose(part: LoosePart, pose: Pose): void {
    if (part.object.parent !== this.group) this.group.add(part.object);
    pose.putOn(part.object);
  }

  private isUpsideDown(step: number): boolean {
    return step <= this.turnStep;
  }

  /**
   * What is built, turned over by `amount`: 1 is upside down. It always rests on the floor, and never goes
   * into the wall behind.
   */
  private poseBody(amount: number, step: number): Pose {
    const local = this.target;
    local.position.set(0, 0, 0);
    local.turn.identity();
    if (amount > 0) {
      local.turn.setFromAxisAngle(this.point.set(1, 0, 0), Math.PI * amount);
      const until = Math.max(1, Math.min(step + 1, this.turnStep));
      let [lowest, rearmost] = [Infinity, Infinity];
      const corner = this.point;
      for (const box of this.boxes.slice(0, until)) {
        if (!box) continue;
        for (let index = 0; index < 8; index += 1) {
          corner
            .set(0, index & 1 ? box.max.y : box.min.y, index & 2 ? box.max.z : box.min.z)
            .applyQuaternion(local.turn);
          lowest = Math.min(lowest, corner.y);
          rearmost = Math.min(rearmost, corner.z);
        }
      }
      const { model } = this.options.piece;
      const back = 'halfZ' in model ? model.halfZ : Infinity;
      local.position.set(0, -lowest, Math.max(0, -back - rearmost));
    }
    const world = new Pose().inside(this.placePose, local);
    world.putOn(this.body);
    this.body.updateMatrixWorld(true);
    return world;
  }

  /** Where a part ends, in the world, with what is built as it is during a step. */
  private placeOf(part: LoosePart, step: number): Pose {
    const world = this.poseBody(this.isUpsideDown(step) ? 1 : 0, step);
    return new Pose().inside(world, part.final);
  }

  // -------------------------------------------------------------------------
  // What each step needs
  // -------------------------------------------------------------------------

  /** From above, in the world. */
  private rectOf(box: THREE.Box3): FloorRect {
    const world = box.clone().applyMatrix4(this.body.matrixWorld);
    return { minX: world.min.x, maxX: world.max.x, minZ: world.min.z, maxZ: world.max.z };
  }

  private planOf(step: number): StepPlan {
    let plan = this.plans.get(step);
    if (!plan) {
      plan = this.steps[step]!.turnsOver ? this.planTurn(step) : this.planPart(step);
      this.plans.set(step, plan);
    }
    return plan;
  }

  /** Where the step before left who builds, and where they looked. */
  private spotBefore(step: number): { spot: Spot; heading: number } {
    if (step <= this.first) {
      return { spot: this.from, heading: headingTo(this.from, this.options.centre) };
    }
    const { spot, phases } = this.planOf(step - 1);
    return { spot, heading: phases.at(-1)!.heading };
  }

  private isLast(step: number): boolean {
    return step === this.steps.length - 1;
  }

  private wayHome(step: number, from: Spot): Vec2[] | null {
    return this.isLast(step) ? this.spots.way(from, this.from) : null;
  }

  private planPart(step: number): StepPlan {
    const part = this.parts[step]!;
    const { spot: before, heading } = this.spotBefore(step);
    const pileRects = this.piles.map((pile) => pile.rect);
    const pile = this.piles.find((entry) => entry.parts.some(({ index }) => index === step))!;
    const others = pileRects.filter((rect) => rect !== pile.rect);
    const atPile = this.spots.best({ target: pile.rect, from: before, piles: others });

    const world = this.placeOf(part, step);
    const target = this.targetOf(step);
    const built = this.boxes.slice(0, step).flatMap((box) => (box ? [this.rectOf(box)] : []));
    const inside = freeInside(this.options.place, [...built, target]);
    const upright = this.uprightBoards(step);
    const spot = this.spots.best({ target, from: atPile, piles: pileRects, inside, upright });
    const look = this.lookAt(spot, target, world);
    return {
      spot,
      holes: this.chooseHoles(step, spot, look),
      phases: partPhases({
        seconds: this.lengthOf(step),
        before: heading,
        toPile: this.spots.way(before, atPile),
        toPlace: this.spots.way(atPile, spot),
        pileHeading: headingTo(atPile, middle(pile.rect)),
        placeHeading: look,
        home: this.wayHome(step, spot),
      }),
    };
  }

  /** What the hands do in a step, seen from above. A drawer is pushed in from further away. */
  private targetOf(step: number): FloorRect {
    const box = this.boxes[step]!;
    if (this.steps[step]!.fix !== 'slide') return this.rectOf(box);
    const front = box.clone();
    front.min.z = front.max.z;
    front.max.z += DRAWER_ROOM;
    return this.rectOf(front);
  }

  /** What is built and high enough to be in the way, seen from above. */
  private uprightBoards(step: number): FloorRect[] {
    if (this.isUpsideDown(step)) return [];
    return this.boxes
      .slice(0, step)
      .flatMap((box) => (box && box.max.y - box.min.y > 0.4 ? [this.rectOf(box)] : []));
  }

  /** To the nearest point of what is in the hands, halfway to its middle. */
  private lookAt(spot: Vec2, { minX, maxX, minZ, maxZ }: FloorRect, { position }: Pose): number {
    const near = {
      x: THREE.MathUtils.clamp(spot.x, minX, maxX),
      z: THREE.MathUtils.clamp(spot.z, minZ, maxZ),
    };
    const at = { x: (near.x * 2 + position.x) / 3, z: (near.z * 2 + position.z) / 3 };
    return headingTo(spot, at);
  }

  private planTurn(step: number): StepPlan {
    const { spot: before, heading } = this.spotBefore(step);
    const { stand, centre } = this.options;
    const way = this.spots.way(before, stand);
    const phases = turnPhases(
      this.lengthOf(step),
      way,
      heading,
      headingTo(stand, centre),
      this.wayHome(step, stand),
    );
    return { spot: stand, holes: [], phases };
  }

  /** The screws that can be reached best, seen from where the work is done. */
  private chooseHoles(step: number, spot: Vec2, heading: number): ScrewHole[] {
    const { fix = 'screw' } = this.steps[step]!;
    if (fix !== 'screw') return [];
    const before = this.boxes.slice(0, step).filter((box) => box !== null);
    const world = new THREE.Vector3();
    /** Across the floor, and too much for an arm when it is not finite. */
    const cost = ({ at }: ScrewHole) => {
      world.copy(at).applyMatrix4(this.body.matrixWorld);
      const across = Math.hypot(world.x - spot.x, world.z - spot.z);
      const up = world.y + TOOL_GRIP - REACH.shoulder;
      const isFar = across > REACH.across || Math.hypot(up, Math.max(0, across - 0.2)) > REACH.arm;
      // The tool is in the right hand: it does not cross the body.
      const left = (world.x - spot.x) * Math.cos(heading) - (world.z - spot.z) * Math.sin(heading);
      if ((up > 0 && isFar) || across > REACH.across || left > REACH.left) return Infinity;
      return across + Math.max(0, left);
    };
    const holes = screwHoles(this.boxes[step]!, before)
      .filter((hole) => Number.isFinite(cost(hole)))
      .sort((a, b) => cost(a) - cost(b));
    const chosen = holes.slice(0, 1);
    const second = holes.find((hole) => hole.at.distanceTo(chosen[0]!.at) > 0.12);
    if (second && this.lengthOf(step) > 4) chosen.push(second);
    return chosen;
  }

  // -------------------------------------------------------------------------
  // Opening the box
  // -------------------------------------------------------------------------

  /** The closed box, without anybody. */
  closed(): void {
    this.carton.pose(CLOSED);
    this.cartonMesh.visible = true;
    this.bundle.visible = false;
    this.tool.visible = false;
    this.body.visible = false;
    for (const { object } of this.loose()) object.visible = false;
  }

  private faceBody({ position, heading }: Pick<BodyMoment, 'position' | 'heading'>): void {
    this.turn.setFromAxisAngle(UP, heading);
    this.frame.compose(this.point.set(position.x, 0, position.z), this.turn, ONE);
    this.inverse.copy(this.frame).invert();
    this.hands.reset();
  }

  /** The tape is cut, the flaps open, the sides go down and the parts go to their piles. */
  open(progress: number): Performance {
    const { centre } = this.options;
    const stand = this.openingSpot(progress);
    const cut = ramp(progress, 0.01, 0.09);
    const flap = (index: number) => ramp(progress, 0.09 + index * 0.035, 0.17 + index * 0.035);
    const fold = ramp(progress, 0.28, 0.4);
    this.body.visible = true;
    this.screws.count = 0;
    this.tool.visible = false;
    this.carton.pose({ flaps: [flap(0), flap(1), flap(2), flap(3)], fold });
    const folded = progress > 0.9;
    this.cartonMesh.visible = !folded;
    this.bundle.visible = folded;

    // One pile after another.
    const share = 0.5 / this.piles.length;
    const carrying = Math.floor((progress - 0.4) / share);
    const face = progress < 0.4 ? centre : this.openingFace(carrying);
    const from = carrying <= 0 ? centre : this.openingFace(carrying - 1);
    const since = progress < 0.4 ? 1 : ramp((progress - 0.4) / share - carrying, 0, 0.45);
    const heading = blend(headingTo(stand, from), headingTo(stand, face), since);
    this.faceBody({ position: stand, heading });

    for (const [index, pile] of this.piles.entries()) {
      const start = 0.4 + share * index;
      const amount = ramp(progress, start, start + share);
      for (const { index: step } of pile.parts) {
        const part = this.parts[step]!;
        part.object.visible = flap(0) > 0;
        if (part.object.parent !== this.group) this.group.add(part.object);
        part.unpack(amount, this.shown);
      }
      if (index === carrying) this.holdPile(pile);
    }
    if (progress < 0.4) this.openWithHands(cut, [flap(0), flap(1), flap(2), flap(3)], fold);
    if (folded) this.layBundleDown(ramp(progress, 0.9, 1));
    return { position: stand, heading, speed: 0, work: this.hands.pose() };
  }

  /** From wherever they come to the place to work from, while the tape is cut. */
  private openingSpot(progress: number): Vec2 {
    const { stand } = this.options;
    const arrived = ramp(progress, 0, 0.08);
    return {
      x: this.from.x + (stand.x - this.from.x) * arrived,
      z: this.from.z + (stand.z - this.from.z) * arrived,
    };
  }

  private openingFace(pile: number): Vec2 {
    return this.piles[pile] ?? this.bundleSpot.position;
  }

  /** Both hands on the lowest and biggest part of what comes out. */
  private holdPile(pile: Pile): void {
    const part = this.parts[pile.parts[0]!.index]!;
    this.shown.position.copy(part.object.position);
    this.shown.turn.copy(part.object.quaternion);
    holdPart(this.hands, part.half, this.shown, this.bodily);
  }

  private openWithHands(cut: number, flaps: readonly number[], fold: number): void {
    const { x, y } = this.carton.size;
    const local = (at: THREE.Vector3) =>
      at
        .applyQuaternion(this.placePose.turn)
        .add(this.placePose.position)
        .applyMatrix4(this.inverse);
    if (fold > 0) {
      const { stand } = this.options;
      this.point.set(stand.x, 0, stand.z).sub(this.placePose.position);
      this.point.applyQuaternion(this.turn.copy(this.placePose.turn).invert());
      const half = this.carton.size;
      this.point.x = THREE.MathUtils.clamp(this.point.x, -half.x / 2, half.x / 2);
      this.point.z = THREE.MathUtils.clamp(this.point.z, -half.z / 2, half.z / 2);
      this.point.y = this.carton.rim(fold);
      this.hands.push(local(this.point), 0.12);
      return;
    }
    const moving = flaps.filter((flap) => flap > 0).length - 1;
    if (moving >= 0) {
      this.carton.flapEdge(moving, flaps[moving]!, 0, this.point);
      local(this.point);
      if (moving < 2) this.hands.press(this.point, 0.14);
      else this.hands.pinch(this.point.x > 0 ? 'left' : 'right', this.point);
      return;
    }
    this.hands.pinch('right', local(this.point.set((cut - 0.5) * x, y + 0.03, 0)));
  }

  private layBundleDown(amount: number): void {
    this.shown.copy(this.placePose);
    this.shown.position.y = 0.05;
    this.shown.turn.copy(this.bundleSpot.turn);
    this.shown.between(this.shown, this.bundleSpot, amount);
    this.shown.position.y += Math.sin(Math.PI * amount) * 0.3;
    this.shown.putOn(this.bundle);
    holdPart(this.hands, this.bundleHalf(), this.shown, this.bodily);
  }

  private bundleHalf(): THREE.Vector3 {
    const { width, height, depth } = (this.bundle.geometry as THREE.BoxGeometry).parameters;
    return new THREE.Vector3(width / 2, height / 2, depth / 2);
  }

  // -------------------------------------------------------------------------
  // Building
  // -------------------------------------------------------------------------

  /** A step at `seconds` from its beginning. */
  build(step: number, seconds: number): Performance {
    const plan = this.planOf(step);
    this.settle(step);
    const moment = bodyAt(plan.phases, seconds, this.spotBefore(step).heading);
    this.faceBody(moment);
    this.tool.visible = false;
    const part = this.parts[step];
    if (part) this.movePart(part, step, moment, plan);
    else this.turnOver(step, moment);
    if (moment.act === 'back' && this.takesCardboard) this.takeCardboard(moment.progress);
    const { position, heading, speed } = moment;
    return { position, heading, speed, work: this.hands.pose() };
  }

  /** A part in the arms, turned as it will be in its place. */
  private carriedPose(part: LoosePart, step: number, heading: number, placeHeading: number): Pose {
    const { carried, turn } = this;
    const world = this.placeOf(part, step);
    const { half } = part;
    // Its turn seen from the body once in front of its place.
    carried.turn.copy(turn.setFromAxisAngle(UP, heading - placeHeading)).multiply(world.turn);
    const seen = turn.setFromAxisAngle(UP, -placeHeading).multiply(world.turn);
    const extent = (axis: 'x' | 'y' | 'z') => {
      let sum = 0;
      for (const own of ['x', 'y', 'z'] as const) {
        const along = new THREE.Vector3();
        along[own] = half[own];
        sum += Math.abs(along.applyQuaternion(seen)[axis]);
      }
      return sum;
    };
    const tall = extent('y');
    const y = Math.max(CARRY.floor + tall, CARRY.y - Math.max(0, tall - 0.3) * 0.4);
    carried.position.set(0, y, CARRY.z + extent('z')).applyMatrix4(this.frame);
    return carried;
  }

  private movePart(part: LoosePart, step: number, moment: BodyMoment, plan: StepPlan): void {
    const { act, progress, heading } = moment;
    const { shown } = this;
    const placeHeading = plan.phases[3]!.heading;
    if (act === 'walk') return;
    if (act === 'fix' || act === 'back') {
      this.putInPlace(part);
      if (act === 'fix') this.fix(part, step, progress, plan);
      else this.showScrews(step + 1, 0);
      return;
    }
    const carried = this.carriedPose(part, step, heading, placeHeading);
    if (act === 'pick') {
      const lifted = ramp(progress, 0.4, 1);
      shown.between(part.piled, carried, lifted);
    } else if (act === 'carry') shown.copy(carried);
    else {
      const final = this.placeOf(part, step);
      const near = this.approach(final, step, moment);
      const [arriving, going] = [ramp(progress, 0, 0.6), ramp(progress, 0.6, 1)];
      shown.between(carried, near, arriving);
      shown.between(shown, final, going);
    }
    liftOffFloor(shown, part.half);
    this.showLoose(part, shown);
    holdPart(this.hands, part.half, shown, this.bodily);
  }

  /** Just before its place: pushed in from the front, down from above, or from the side of the body. */
  private approach(final: Pose, step: number, { position }: BodyMoment): Pose {
    const { fix = 'screw' } = this.steps[step]!;
    const near = new Pose().copy(final);
    if (fix === 'slide') {
      near.position.add(this.point.set(0, 0, 0.3).applyQuaternion(this.placePose.turn));
    } else if (fix === 'press' || fix === 'twist') near.position.y += fix === 'press' ? 0.22 : 0.12;
    else {
      const away = this.point.set(position.x - final.position.x, 0, position.z - final.position.z);
      near.position.addScaledVector(away.normalize(), 0.12);
      near.position.y += 0.03;
    }
    return near;
  }

  private fix(part: LoosePart, step: number, progress: number, { holes }: StepPlan): void {
    const { fix = 'screw' } = this.steps[step]!;
    const pose = this.placeOf(part, step);
    if (fix === 'screw' && holes.length > 0) {
      this.drive(part, pose, step, progress, holes);
      return;
    }
    const until = 0.85;
    if (progress > until) return;
    const beat = Math.sin((progress / until) * Math.PI * 4);
    if (fix === 'press') pose.position.y -= Math.max(0, beat) * 0.012;
    if (fix === 'twist') {
      // The hand turns the leg into its thread.
      this.point.set(0, 1, 0);
      pose.turn.premultiply(this.turn.setFromAxisAngle(this.point, beat * 0.5));
      holdPart(this.hands, part.half, pose, this.bodily, 'right');
      return;
    }
    holdPart(this.hands, part.half, pose, this.bodily);
  }

  /** One screw after another, with the screwdriver in the right hand and the left one on the part. */
  private drive(
    part: LoosePart,
    pose: Pose,
    step: number,
    progress: number,
    holes: readonly ScrewHole[],
  ): void {
    const share = 1 / holes.length;
    const index = Math.min(holes.length - 1, Math.floor(progress / share));
    const own = progress / share - index;
    const driven = ramp(own, TOOL_ARRIVES, 0.85);
    this.showScrews(step, index + driven, holes);
    const { at, out } = holes[index]!;
    const world = this.point.copy(at).applyMatrix4(this.body.matrixWorld);
    const away = out.clone().transformDirection(this.body.matrixWorld);
    this.leanTool(world, away);
    world.addScaledVector(away, SCREW_OUT * (1 - driven));
    this.tool.visible = true;
    this.tool.position.copy(world);
    this.tool.quaternion
      .setFromUnitVectors(UP, away)
      .multiply(this.turn.setFromAxisAngle(UP, driven * Math.PI * 10));
    const grip = world.addScaledVector(away, TOOL_GRIP).applyMatrix4(this.inverse);
    this.hands.hold('right', grip, away.negate().transformDirection(this.inverse), 0.8);
    holdPart(this.hands, part.half, pose, this.bodily, 'left');
  }

  /** The tool comes from the side of who holds it, even when the screw is on the far one. */
  private leanTool(at: THREE.Vector3, away: THREE.Vector3): void {
    const toBody = new THREE.Vector3(0, at.y + 0.15, 0)
      .applyMatrix4(this.frame)
      .sub(at)
      .normalize();
    const facing = away.dot(toBody);
    if (facing < 0.35) away.addScaledVector(toBody, 0.75 - facing).normalize();
  }

  /** The screws of the steps before `step`, and `driven` ones of its own. */
  private showScrews(step: number, driven: number, holes: readonly ScrewHole[] = []): void {
    let count = 0;
    const put = ({ at, out }: ScrewHole, outside: number) => {
      this.turn.setFromUnitVectors(UP, out);
      this.matrix.compose(this.point.copy(at).addScaledVector(out, outside), this.turn, ONE);
      this.screws.setMatrixAt(count, this.matrix);
      count += 1;
    };
    for (const [index, plan] of this.plans) {
      if (index < step) for (const hole of plan.holes) put(hole, 0.002);
    }
    holes.forEach((hole, index) => {
      if (driven > index) put(hole, 0.002 + SCREW_OUT * Math.max(0, 1 - (driven - index)));
    });
    this.screws.count = count;
    this.screws.instanceMatrix.needsUpdate = true;
  }

  /** Both hands lift what is built by its edge and turn it onto its legs. */
  private turnOver(step: number, { act, progress }: BodyMoment): void {
    if (act === 'walk') return;
    const amount = act === 'turn' ? 1 - ramp(progress, 0.15, 0.85) : 0;
    const world = this.poseBody(amount, step);
    if (act !== 'turn' || progress > 0.95) return;
    const whole = new THREE.Box3();
    for (const box of this.boxes.slice(0, step)) if (box) whole.union(box);
    const half = whole.getSize(new THREE.Vector3()).multiplyScalar(0.5);
    const centre = whole.getCenter(new THREE.Vector3());
    this.shown.turn.copy(world.turn);
    this.shown.position.copy(centre).applyQuaternion(world.turn).add(world.position);
    holdPart(this.hands, half, this.shown, this.bodily);
  }

  /** The folded cardboard goes from the floor to the arms while they go back. */
  private takeCardboard(progress: number): void {
    this.carried.position.set(0, BUNDLE.y, BUNDLE.z).applyMatrix4(this.frame);
    this.carried.turn.setFromRotationMatrix(this.frame);
    this.shown.between(this.bundleSpot, this.carried, ramp(progress, 0.1, 1));
    this.shown.putOn(this.bundle);
    holdPart(this.hands, this.bundleHalf(), this.shown, this.bodily);
  }

  dispose(): void {
    for (const { part } of this.loose()) disposeSlots(part.geometries);
    disposeSlots(this.toolGeometries);
    this.carton.dispose();
    this.bundle.geometry.dispose();
    this.screws.geometry.dispose();
    this.screws.dispose();
  }
}

/** A part that turns near the floor goes up as much as its lowest corner needs. */
function liftOffFloor(pose: Pose, half: THREE.Vector3): void {
  const up = UP.clone().applyQuaternion(pose.turn.clone().invert());
  const reach = Math.abs(up.x) * half.x + Math.abs(up.y) * half.y + Math.abs(up.z) * half.z;
  pose.position.y = Math.max(pose.position.y, reach);
}

function blend(from: number, to: number, amount: number): number {
  return from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * amount;
}
