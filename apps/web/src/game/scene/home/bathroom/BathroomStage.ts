import {
  getFurniture,
  isCircleClear,
  pieceCentre,
  type BathroomPlan,
} from '@the-simsis/game-config';
import type { HomeItem } from '@the-simsis/game-types';
import * as THREE from 'three';
import type { DetailLevel } from '../../../settings/GraphicsConfig';
import { getActiveHouse } from '../../../world/activeWorld';
import type { Modesty } from '../../modesty/modesty';
import { ArticulatedPiece } from '../activity/articulated';
import { Workbench } from '../activity/Workbench';
import type { Performance } from '../assembly/AssemblyStage';
import { BATHTUB, SHOWER, TOILET } from '../bathroomFixtures';
import { ramp } from '../delivery/jobTimeline';
import type { HomePalette } from '../HomeFurniture';
import type { ClothesProps } from '../activity/clothesActs';
import { secondsAt } from '../activity/errandTimeline';
import { LID, liftOfStep, showAct, type VisitScene } from './bathroomActs';
import { FOLDED, Garment, LoweredTrousers, Shoes, type ClothesColors } from '../activity/clothes';
import { modestyAt, visitMoment, type VisitMoment } from './visitTimeline';
import { BathWater, Mist, ShowerWater, Stream } from './water';
import { ShowerFoam } from './showerFoam';

/** How many drops and bubbles there are at each level. */
const DROPS: Readonly<Record<DetailLevel, number>> = {
  low: 50,
  medium: 110,
  high: 190,
  ultra: 260,
};
const BUBBLES: Readonly<Record<DetailLevel, number>> = {
  low: 70,
  medium: 130,
  high: 210,
  ultra: 260,
};
/** Metres from who undresses to their shoes, and the room these need. */
const SHOES_ASIDE = 0.42;
const SHOES_ROOM = 0.13;
/** Seconds that a bathtub takes to be empty again. */
const EMPTYING_SECONDS = 9;

interface StageOptions {
  readonly plan: BathroomPlan;
  readonly item: HomeItem;
  readonly heading: number;
  readonly palette: HomePalette;
  readonly detail: DetailLevel;
  readonly colors: ClothesColors;
}

export interface VisitFrame {
  readonly performance: Performance;
  readonly modesty: Modesty;
}

/**
 * Somebody using a toilet, a shower or a bathtub (TASK-091): what moves of the piece, the water, the clothes that
 * are off and what the body does. `update` puts all of it where it is at a moment. The owner adds `group` to the
 * scene and calls `dispose`.
 */
export class BathroomStage {
  readonly group = new THREE.Group();
  private readonly bench = new Workbench(new Map());
  private readonly toilet: ArticulatedPiece | null = null;
  private readonly frame = new THREE.Group();
  private readonly props: ClothesProps;
  private readonly rest: VisitScene['rest'];
  private readonly shower: ShowerWater | null = null;
  private readonly bath: BathWater | null = null;
  private readonly foam: ShowerFoam | null = null;
  private readonly fromWorld = new THREE.Matrix4();
  private readonly stream: Stream | null = null;
  private readonly mist: Mist | null = null;
  private readonly halfZ: number;
  private readonly owned: { dispose(): void }[] = [];

  constructor(private readonly options: StageOptions) {
    const { plan, item, palette, detail, colors } = options;
    const piece = getFurniture(item.sku)!;
    const shape = 'fixture' in piece.model ? piece.model : { halfX: 0, halfZ: 0 };
    this.halfZ = shape.halfZ;
    const { x, z, rotation } = pieceCentre(piece, item.at!);
    this.frame.position.set(x, 0, z);
    this.frame.rotation.y = rotation;
    this.frame.updateMatrixWorld(true);
    this.fromWorld.copy(this.frame.matrixWorld).invert();
    this.group.add(this.frame);
    this.props = {
      top: this.own(new Garment(colors.top, detail !== 'low')),
      bottom: this.own(new Garment(colors.bottom, detail !== 'low')),
      shoes: this.own(new Shoes(colors.shoes)),
      trousers: this.own(new LoweredTrousers(colors.bottom)),
    };
    for (const { object } of Object.values(this.props)) this.group.add(object);
    this.rest = this.layClothes();
    switch (plan.act) {
      case 'shower':
        this.shower = this.own(new ShowerWater(DROPS[detail], shape.halfZ));
        this.mist = this.own(new Mist(0.3, 0.3, 1.5));
        this.foam = this.own(new ShowerFoam(detail));
        this.frame.add(this.shower.object, this.mist.object);
        this.group.add(this.foam.object);
        this.mist.object.position.y = 0.6;
        break;
      case 'bath':
        this.bath = this.own(new BathWater(shape, BUBBLES[detail]));
        this.mist = this.own(new Mist(0.6, 0.2, 0.9));
        this.frame.add(this.bath.object, this.mist.object);
        this.mist.object.position.y = BATHTUB.full;
        break;
      default:
        this.toilet = this.own(new ArticulatedPiece(item, palette, detail));
        this.group.add(this.toilet.group);
        if (plan.act === 'pee-standing') {
          this.stream = this.own(new Stream());
          this.group.add(this.stream.object);
        }
    }
  }

  private own<T extends { dispose(): void }>(thing: T): T {
    this.owned.push(thing);
    return thing;
  }

  private readonly point = (x: number, y: number, z: number): THREE.Vector3 =>
    new THREE.Vector3(x, y, z).applyMatrix4(this.frame.matrixWorld);

  /** Where each garment is left, and the shoes beside who takes them off. */
  private layClothes(): VisitScene['rest'] {
    const { clothes } = this.options.plan;
    if (!clothes) return null;
    const { x, y, z, rotation, isHung, stand } = clothes;
    const heading = Math.atan2(x - stand.x, z - stand.z);
    const across = new THREE.Vector3(Math.cos(heading), 0, -Math.sin(heading));
    const place = new THREE.Vector3(x, y, z);
    // On a hook, one on each side; otherwise the trousers on top.
    const top = isHung ? place.clone().addScaledVector(across, 0.09) : place;
    const bottom = isHung
      ? place.clone().addScaledVector(across, -0.09)
      : place.clone().setY(y + FOLDED.thick);
    for (const [garment, at] of [
      [this.props.top, top],
      [this.props.bottom, bottom],
    ] as const) {
      garment.object.position.copy(at);
      garment.object.rotation.y = isHung ? heading : rotation;
    }
    const shoes = this.props.shoes.object;
    const { geometry } = getActiveHouse().world;
    const beside = [SHOES_ASIDE, -SHOES_ASIDE].map((away) =>
      new THREE.Vector3(stand.x, 0.002, stand.z).addScaledVector(across, away),
    );
    const isFree = (spot: THREE.Vector3): boolean => isCircleClear(spot, SHOES_ROOM, geometry);
    shoes.position.copy(beside.find(isFree) ?? beside[0]!);
    shoes.rotation.y = heading;
    return { top, bottom };
  }

  /** The clothes that wait, for who is somewhere else. */
  private showResting(seconds: number): void {
    const { plan } = this.options;
    const { top, bottom, shoes, trousers } = this.props;
    const isHung = plan.clothes?.isHung ?? false;
    const waits = (from: number | null, to: number | null) =>
      from !== null && to !== null && seconds >= from && seconds < to;
    top.object.visible = waits(secondsAt(plan, 'top-down', 1), secondsAt(plan, 'top-on', 0));
    bottom.object.visible = waits(
      secondsAt(plan, 'bottom-down', 1),
      secondsAt(plan, 'bottom-on', 0),
    );
    shoes.object.visible = waits(secondsAt(plan, 'shoes-off', 1), secondsAt(plan, 'shoes-on', 0));
    trousers.object.visible = false;
    if (!this.rest) return;
    top.show(isHung);
    bottom.show(isHung);
    top.object.position.copy(this.rest.top);
    bottom.object.position.copy(this.rest.bottom);
  }

  /** Height of the ground of the feet. */
  private liftAt({ step, t, isWalking }: VisitMoment): number {
    const { plan } = this.options;
    if (plan.act !== 'shower' && plan.act !== 'bath') return 0;
    const ground = plan.act === 'shower' ? SHOWER.tray : BATHTUB.floor;
    if (step.id === 'step-in') return isWalking ? 0 : liftOfStep(true, ground, t);
    if (step.id === 'step-out') return liftOfStep(false, ground, t);
    const [first, last] = [secondsAt(plan, 'step-in', 1)!, secondsAt(plan, 'step-out', 0)!];
    return step.actsAt >= first && step.to <= last ? ground : 0;
  }

  private showWater(seconds: number, moment: VisitMoment): void {
    const { plan } = this.options;
    const at = (id: Parameters<typeof secondsAt>[1], share: number) =>
      secondsAt(plan, id, share) ?? 0;
    if (this.shower) {
      const amount =
        ramp(seconds, at('tap-on', 0.5), at('tap-on', 0.9)) *
        (1 - ramp(seconds, at('tap-off', 0.4), at('tap-off', 0.8)));
      const head = this.bench.onChest(0, 1.65, 0).applyMatrix4(this.fromWorld);
      const chest = this.bench.onChest(0, 1.36, 0).applyMatrix4(this.fromWorld);
      this.shower.show(seconds, amount, { head, chest });
      this.foam?.show(this.bench, moment.step.id === 'wash' ? moment.t : 0);
      const warm =
        ramp(seconds, at('wash', 0), at('wash', 0.2)) *
        (1 - ramp(seconds, at('step-out', 0), at('step-out', 1)));
      this.mist?.show(seconds, warm);
    }
    if (this.bath) {
      const [opened, ready] = [at('tap-on', 0.6), at('step-in', 0)];
      const emptying = at('get-up', 0.5);
      const gone = ramp(seconds, emptying, emptying + EMPTYING_SECONDS);
      const level = ramp(seconds, opened, ready) * (1 - gone);
      const isRunning = seconds > opened && seconds < ready;
      this.bath.show(seconds, level, ramp(level, 0.15, 0.9), isRunning);
      this.mist?.show(seconds, ramp(level, 0.4, 1));
    }
  }

  private showToilet(seconds: number): void {
    const { plan } = this.options;
    const open = ramp(
      seconds,
      secondsAt(plan, 'lift-lid', LID.from) ?? 0,
      secondsAt(plan, 'lift-lid', LID.to) ?? 0,
    );
    const closed = ramp(
      seconds,
      secondsAt(plan, 'close-lid', LID.from) ?? 0,
      secondsAt(plan, 'close-lid', LID.to) ?? 0,
    );
    this.toilet?.open('lid', open * (1 - closed));
  }

  private showStream(seconds: number, { step, t, isWalking }: VisitMoment): void {
    if (!this.stream) return;
    const isOn = step.id === 'relieve' && !isWalking;
    const amount = isOn ? ramp(t, 0.06, 0.16) * (1 - ramp(t, 0.74, 0.88)) : 0;
    const from = this.bench.onBody(0, 0.83, 0.2);
    this.stream.show(seconds, amount, from, this.point(0, TOILET.water, TOILET.ahead - 0.02));
  }

  /** Puts everything where it is `seconds` after the beginning, and says what the body does. */
  update(seconds: number): VisitFrame {
    const { plan, heading } = this.options;
    const { bench } = this;
    const moment = visitMoment(plan, heading, seconds);
    const lift = this.liftAt(moment);
    this.showResting(seconds);
    bench.begin(moment, lift);
    bench.freeHands();
    // The feet find the floor of the room by themselves, and not what is over it.
    if (lift > 0) bench.joinFeet(1);
    this.showToilet(seconds);
    if (!moment.isWalking) showAct(this.sceneAt(moment, seconds), this.kind);
    this.showStream(seconds, moment);
    this.showWater(seconds, moment);
    const { position, heading: looks, speed } = moment;
    return {
      performance: { position, heading: looks, speed, lift, work: bench.pose() },
      modesty: modestyAt(plan, seconds),
    };
  }

  private get kind(): Parameters<typeof showAct>[1] {
    const { act } = this.options.plan;
    if (act === 'shower' || act === 'bath') return act;
    return act === 'pee-standing' ? 'standing' : 'toilet';
  }

  private sceneAt(moment: VisitMoment, clock: number): VisitScene {
    const { bench, point, toilet, halfZ, props, rest } = this;
    const { act, clothes } = this.options.plan;
    const isHung = clothes?.isHung ?? false;
    const isLong = act === 'poo';
    return { bench, point, toilet, halfZ, props, rest, isHung, moment, t: moment.t, clock, isLong };
  }

  dispose(): void {
    this.group.removeFromParent();
    for (const thing of this.owned) thing.dispose();
  }
}
