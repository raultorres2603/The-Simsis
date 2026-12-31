import type { BedtimePlan, BedtimeStepId } from '@the-simsis/game-config';
import * as THREE from 'three';
import { PYJAMA_COLOR } from '../../../makehuman/wornCatalog';
import type { DetailLevel } from '../../../settings/GraphicsConfig';
import type { BedView } from '../../../world/bed';
import { BlanketCloth } from '../../bedding/BlanketCloth';
import { BlanketSurface, groupByMaterial } from '../../bedding/blanketMesh';
import {
  BLANKET_THICK,
  BlanketShape,
  blanketSize,
  type BedKind,
  type BlanketSize,
} from '../../bedding/blanketShape';
import { PILLOW_CELLS, PILLOW_SLOT, Pillow, pillowsOf } from '../../bedding/pillowShape';
import { NO_SHADOW } from '../../mall/MallFurnishing';
import { buildBareBed } from '../../mall/furnitureGeometry';
import type { MallSlot } from '../../mall/geometryKit';
import type { Modesty } from '../../modesty/modesty';
import type { Lying } from '../../lyingLayer';
import { FOLDED, Garment, LoweredTrousers, Shoes, type ClothesColors } from '../activity/clothes';
import type { ClothesProps, ClothesScene } from '../activity/clothesActs';
import { layClothes } from '../activity/layClothes';
import { secondsAt } from '../activity/errandTimeline';
import { Workbench } from '../activity/Workbench';
import type { Performance } from '../assembly/AssemblyStage';
import { ramp } from '../delivery/jobTimeline';
import type { HomePalette } from '../HomeFurniture';
import type { HomeSlot } from '../homeGeometry';
import { holdBlanket, movePyjama, showClothesAct } from './bedActs';
import { BODY_VOLUMES, inWorld, skullOf, writeVolumes, type BedBody } from './bedBody';
import { BedPoses } from './bedPoses';
import { bedModestyAt, bedMoment, isLeft, type BedMoment } from './bedTimeline';
import { CAPSULE_SIZE } from '../../../cloth/clothColliders';

interface StageOptions {
  readonly view: Pick<BedView, 'bed' | 'seatIndex' | 'heading' | 'clothes'>;
  readonly kind: BedKind;
  readonly palette: HomePalette;
  /** Of the frame of the bed, that comes in several colours. */
  readonly fabric: HomeSlot;
  readonly detail: DetailLevel;
  readonly colors: ClothesColors;
}

export interface BedFrame {
  readonly performance: Performance;
  readonly modesty: Modesty;
}

interface BodyInBed extends Omit<Lying, 'pose'> {
  readonly body: BedBody;
  readonly weight: number;
  /** Metres that the ribs are wider. */
  readonly breath: number;
}

/** Steps in which something pulls the blanket. */
const PULLS: ReadonlySet<BedtimeStepId> = new Set([
  'blanket-open',
  'legs-up',
  'cover',
  'uncover',
  'legs-down',
  'make-bed',
]);
/** Where the folded pyjama waits, along the bed and from its near edge. */
const PYJAMA_REST = { x: -0.2, inside: 0.2 } as const;
/** How far over the bed somebody who stands beside it takes the edge. */
const ARMS_REACH = 0.52;
/** Seconds between two looks at a blanket that only breathing moves, by less than a millimetre each time. */
const BREATH_SECONDS = 0.1;

/**
 * A bed with somebody going to it, in it or getting up (TASK-098): the blanket, the pillows, the clothes that are off
 * and what the body does. `update` puts all of it where it is at a moment. The owner adds `group` to the scene
 * and calls `dispose`.
 */
export class BedStage {
  readonly group = new THREE.Group();
  private readonly frame = new THREE.Group();
  private readonly bench = new Workbench(new Map());
  private readonly poses: BedPoses;
  private readonly size: BlanketSize;
  private readonly shape: BlanketShape;
  private readonly surface: BlanketSurface;
  private readonly cloth: BlanketCloth | null;
  private readonly pillows: readonly Pillow[];
  private readonly volumes = new Float32Array(BODY_VOLUMES * CAPSULE_SIZE);
  /** When the blanket was last laid, and in which step. */
  private laid: { step: string; isQuiet: boolean; at: number } = {
    step: '',
    isQuiet: false,
    at: 0,
  };
  private readonly skull = new THREE.Vector3(Infinity, 0, 0);
  private readonly own: ClothesProps;
  private readonly pyjama: ClothesProps;
  private readonly rest: ClothesScene['rest'];
  private readonly owned: { dispose(): void }[] = [];
  private clock = 0;

  constructor(private readonly options: StageOptions) {
    const { view, kind, palette, detail, colors } = options;
    const { bed, seatIndex, clothes } = view;
    this.frame.position.set(bed.position.x, 0, bed.position.z);
    this.frame.rotation.y = bed.rotation;
    this.frame.updateMatrixWorld(true);
    this.group.add(this.frame);
    this.poses = new BedPoses(kind, bed, seatIndex);
    this.size = blanketSize(kind, detail);
    this.shape = new BlanketShape(this.size);
    this.surface = new BlanketSurface(this.size);
    groupByMaterial(this.surface, kind, this.size);
    this.keep(this.surface.geometry);
    this.cloth = detail === 'low' ? null : new BlanketCloth(this.shape);
    this.addMesh(this.surface.geometry, [palette.get('ceramic'), palette.get('cloth2')]);
    this.pillows = pillowsOf(kind).map((place) => new Pillow(kind, place, PILLOW_CELLS[detail]));
    for (const { geometry } of this.pillows) {
      this.addMesh(this.keep(geometry), palette.get(PILLOW_SLOT[kind]));
    }
    for (const [slot, geometry] of Object.entries(buildBareBed(kind, detail))) {
      const material = palette.get(slot === 'fabric' ? options.fabric : (slot as MallSlot));
      const mesh = this.addMesh(this.keep(geometry), material);
      mesh.castShadow = !NO_SHADOW.has(slot as MallSlot);
    }
    const isCloth = detail !== 'low' && !clothes.isOnlyShoes;
    const shoes = this.keep(new Shoes(colors.shoes));
    const wardrobe = (top: string, bottom: string): ClothesProps => ({
      top: this.keep(new Garment(top, isCloth)),
      bottom: this.keep(new Garment(bottom, isCloth)),
      shoes,
      trousers: this.keep(new LoweredTrousers(bottom)),
    });
    this.own = wardrobe(colors.top, colors.bottom);
    this.pyjama = wardrobe(PYJAMA_COLOR, PYJAMA_COLOR);
    for (const props of [this.own, this.pyjama]) {
      for (const { object } of Object.values(props)) this.group.add(object);
    }
    if (clothes.isOnlyShoes) {
      this.rest = null;
      shoes.object.position.set(clothes.x, 0.002, clothes.z);
      shoes.object.rotation.y = clothes.rotation;
    } else {
      this.rest = layClothes(clothes, this.own);
    }
  }

  private keep<T extends { dispose(): void }>(thing: T): T {
    this.owned.push(thing);
    return thing;
  }

  private addMesh(
    geometry: THREE.BufferGeometry,
    material: THREE.Material | THREE.Material[],
  ): THREE.Mesh {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    // The blanket moves without its bounds.
    mesh.frustumCulled = false;
    this.frame.add(mesh);
    return mesh;
  }

  private point(x: number, y: number, z: number): THREE.Vector3 {
    return new THREE.Vector3(x, y, z).applyMatrix4(this.frame.matrixWorld);
  }

  // -------------------------------------------------------------------------
  // The body
  // -------------------------------------------------------------------------

  /** Null while they are not on the bed. */
  private bodyAt(plan: BedtimePlan, moment: BedMoment, seconds: number): BodyInBed | null {
    if (moment.isWalking) return null;
    const { poses } = this;
    const { step, t } = moment;
    const slept = Math.max(0, step.from - (plan.sleep?.from ?? step.from));
    const moving = (body: BedBody, support: Lying['support'], weight = 1): BodyInBed => ({
      body,
      weight,
      support,
      breath: 0,
      isTurning: true,
      isAsleep: false,
    });
    switch (step.id) {
      case 'sit':
        return moving(poses.sit(t), 'seat', ramp(t, 0, 0.25));
      case 'legs-up':
        return moving(poses.legsUp(t), 'seat');
      case 'cover':
        return moving(poses.cover(t), 'back');
      case 'asleep': {
        const { body, breath, isTurning } = poses.asleep(seconds - step.from);
        return { body, breath, isTurning, weight: 1, support: 'back', isAsleep: true };
      }
      case 'uncover':
        return moving(poses.uncover(t, poses.asleep(slept).body), 'back');
      case 'legs-down':
        return moving(poses.legsUp(1 - t), 'seat');
      case 'rise':
        return moving(poses.sit(1 - t), 'seat', 1 - ramp(t, 0.75, 1));
      default:
        return null;
    }
  }

  private pressPillows(inBed: BodyInBed | null): void {
    const { skull } = this;
    const before = skull.x + skull.y * 7 + skull.z * 13;
    if (inBed) skull.copy(skullOf(inBed.body));
    else skull.set(0, 10, 0);
    const now = skull.x + skull.y * 7 + skull.z * 13;
    if (Math.abs(now - before) < 5e-4) return;
    for (const pillow of this.pillows) pillow.press(inBed ? skull : null);
  }

  // -------------------------------------------------------------------------
  // The blanket
  // -------------------------------------------------------------------------

  private isOpen(plan: BedtimePlan, seconds: number): boolean {
    return isLeft(plan, seconds, ['blanket-open'], ['make-bed']);
  }

  /** How far across the bed its loose edge is, by the column. */
  private edgeAt(plan: BedtimePlan, moment: BedMoment, seconds: number): (at: number) => number {
    const { poses } = this;
    const { step, t } = moment;
    switch (step.id) {
      case 'blanket-open':
        return (column) => poses.edgeOpening(t, column);
      case 'cover':
        return (column) => poses.edgeAt(t, column);
      case 'asleep':
        return (column) => poses.edgeAt(1, column);
      case 'uncover':
        return (column) => poses.edgeUncovering(t, column);
      case 'make-bed':
        return (column) => poses.edgeOpening(1 - t, column);
      default: {
        const openness = this.isOpen(plan, seconds) ? 1 : 0;
        return (column) => poses.edgeOpening(openness, column);
      }
    }
  }

  private layBlanket(
    edge: (at: number) => number,
    { moment, inBed }: { moment: BedMoment; inBed: BodyInBed | null },
    delta: number,
  ): void {
    if (this.isBlanketRight(moment, inBed)) return;
    if (inBed) writeVolumes(inBed.body, this.volumes, inBed.breath);
    this.shape.update(inBed ? this.volumes : null, edge);
    const isPulled =
      moment.step.id === 'asleep' ? Boolean(inBed?.isTurning) : PULLS.has(moment.step.id);
    this.surface.write(this.cloth?.update(delta, isPulled) ?? this.shape.places);
  }

  /** Whether it is as it was laid before: it only moves with a pull, and a little with who breathes under it. */
  private isBlanketRight({ step }: BedMoment, inBed: BodyInBed | null): boolean {
    const { clock, laid, cloth } = this;
    const isQuiet = step.id === 'asleep' ? !inBed?.isTurning : !inBed && !PULLS.has(step.id);
    const isRight =
      isQuiet &&
      laid.isQuiet &&
      laid.step === step.id &&
      (cloth?.isStill ?? true) &&
      (!inBed || Math.abs(clock - laid.at) < BREATH_SECONDS);
    if (!isRight) this.laid = { step: step.id, isQuiet, at: clock };
    return isRight;
  }

  /** The edge of the blanket as far as the arms get, `aside` metres to the left of the body. */
  private edgeForHands(edge: (at: number) => number, aside: number): THREE.Vector3 {
    const { head, foot, half, surface } = this.size;
    // Who looks at the bed has the pillow on the left.
    const x = this.frame.worldToLocal(this.bench.onBody(aside, 0, 0)).x;
    const across = edge((x - head) / (foot - head));
    const z = Math.min(half + 0.02, Math.max(half - ARMS_REACH, across));
    const hangs = Math.max(0, across - half);
    const y = hangs > 0 ? surface - hangs : this.shape.topAt(x, z);
    return this.point(x, y + 0.01, z);
  }

  // -------------------------------------------------------------------------
  // The clothes
  // -------------------------------------------------------------------------

  private pyjamaRest(isOpen: boolean): NonNullable<ClothesScene['rest']> {
    const { surface, half } = this.size;
    const z = half - PYJAMA_REST.inside;
    const y = isOpen ? surface : surface + BLANKET_THICK;
    const top = this.point(PYJAMA_REST.x, y, z);
    return { top, bottom: top.clone().setY(top.y + FOLDED.thick) };
  }

  /** The clothes that wait, for who does something else. */
  private showResting(plan: BedtimePlan, seconds: number, pyjamaRest: ClothesScene['rest']): void {
    const { own, pyjama, rest } = this;
    const waits = (left: BedtimeStepId[], taken: BedtimeStepId[]) =>
      isLeft(plan, seconds, left, taken);
    const isHung = this.options.view.clothes.isHung;
    own.shoes.object.visible = waits(['shoes-off'], ['shoes-on']);
    own.trousers.object.visible = false;
    pyjama.trousers.object.visible = false;
    for (const [garment, at, isThere] of [
      [own.top, rest?.top, waits(['top-down'], ['top-on'])],
      [own.bottom, rest?.bottom, waits(['bottom-down'], ['bottom-on'])],
    ] as const) {
      garment.object.visible = isThere;
      garment.show(isHung);
      if (at) garment.object.position.copy(at);
    }
    const heading = this.frame.rotation.y + Math.PI;
    for (const [garment, at, isThere] of [
      [
        pyjama.top,
        pyjamaRest?.top,
        waits(['pyjama-out', 'pyjama-top-down'], ['pyjama-top-on', 'pyjama-away']),
      ],
      [
        pyjama.bottom,
        pyjamaRest?.bottom,
        waits(['pyjama-out', 'pyjama-bottom-down'], ['pyjama-bottom-on', 'pyjama-away']),
      ],
    ] as const) {
      garment.show(false);
      if (at) this.bench.put(garment.object, at, heading);
      garment.object.visible = isThere;
    }
  }

  private showAct(
    moment: BedMoment,
    seconds: number,
    { edge, pyjamaRest }: { edge: (at: number) => number; pyjamaRest: ClothesScene['rest'] },
  ): void {
    const { bench } = this;
    const { step, t } = moment;
    const isHung = this.options.view.clothes.isHung;
    const base = { bench, t, clock: seconds };
    const own = { ...base, props: this.own, rest: this.rest, isHung };
    const pyjama = { ...base, props: this.pyjama, rest: pyjamaRest, isHung: false };
    if (showClothesAct(step.id, own, pyjama)) return;
    switch (step.id) {
      case 'pyjama-out':
        return movePyjama(pyjama, this.underPillow(), t);
      case 'pyjama-away':
        return movePyjama(pyjama, this.underPillow(), 1 - t);
      case 'blanket-open':
      case 'make-bed':
        return holdBlanket(bench, t, (aside) => this.edgeForHands(edge, aside));
      default:
    }
  }

  private underPillow(): THREE.Vector3 {
    const near = pillowsOf(this.options.kind).at(-1)!;
    const x = near.x + near.along * 0.4;
    return this.point(x, this.size.surface + 0.01, near.z + near.across - 0.08);
  }

  /** Puts everything where it is `seconds` after the beginning, and says what the body does. */
  update(plan: BedtimePlan, seconds: number): BedFrame {
    const { bench, clock } = this;
    const { heading, clothes } = this.options.view;
    this.clock = seconds;
    const moment = bedMoment(plan, heading, seconds);
    bench.begin(moment);
    bench.freeHands();
    const inBed = this.bodyAt(plan, moment, seconds);
    const edge = this.edgeAt(plan, moment, seconds);
    this.layBlanket(edge, { moment, inBed }, Math.max(0, seconds - clock));
    this.pressPillows(inBed);
    const isOpen = seconds >= (secondsAt(plan, 'blanket-open', 0) ?? Infinity);
    const pyjamaRest = clothes.isOnlyShoes ? null : this.pyjamaRest(isOpen);
    this.showResting(plan, seconds, pyjamaRest);
    if (!moment.isWalking) this.showAct(moment, seconds, { edge, pyjamaRest });
    const { position, heading: looks, speed } = moment;
    return {
      performance: {
        position,
        heading: looks,
        speed,
        lift: 0,
        work: { ...bench.pose(), lying: inBed && this.lyingOf(inBed) },
      },
      modesty: bedModestyAt(plan, clothes.isOnlyShoes, seconds),
    };
  }

  private lyingOf({ body, weight, support, isTurning, isAsleep }: BodyInBed): Lying {
    const pose = inWorld(body, this.frame.matrixWorld, weight);
    return { pose, support, isTurning, isAsleep };
  }

  dispose(): void {
    this.group.removeFromParent();
    for (const thing of this.owned) thing.dispose();
  }
}
