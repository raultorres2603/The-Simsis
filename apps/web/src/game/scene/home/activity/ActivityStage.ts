import {
  PLATE_COUNT,
  getRecipe,
  planRoute,
  plateSpot,
  type HomePieces,
  type HomeUse,
} from '@the-simsis/game-config';
import type { HomeItem, RecipeId, Vec2 } from '@the-simsis/game-types';
import * as THREE from 'three';
import { INGREDIENTS } from '../../../cosmetics/homeDishes';
import type { DetailLevel } from '../../../settings/GraphicsConfig';
import { getActiveHouse, getActiveNavGrid } from '../../../world/activeWorld';
import { headingTo, standAt, standNear, type ActivityRequest } from '../../../world/homeActivity';
import type { Performance } from '../assembly/AssemblyStage';
import type { BodyMoment } from '../assembly/track';
import type { HomeKit } from '../HomeFurniture';
import { ramp } from '../delivery/jobTimeline';
import {
  ActivityTimeline,
  CLOSING_BEAT,
  planBeats,
  usedPieces,
  type Act,
  type BeatPlan,
  type BeatSpot,
  type Place,
} from './activityPlan';
import { ArticulatedPiece } from './articulated';
import { KITCHEN_ACTS } from './kitchenActs';
import {
  DishModel,
  OvenLight,
  PanModel,
  PlateModel,
  PlatePile,
  PortionModel,
  SlicedIngredient,
  SlotProp,
  Steam,
  createGlow,
  drawBoard,
  drawKnife,
  drawParcel,
  drawSpatula,
  drawSponge,
  drawSpoon,
} from './props';
import { TABLE_ACTS } from './tableActs';
import { Workbench } from './Workbench';

/** Everything that acts move. What an activity does not use is not made. */
export interface StageProps {
  readonly dish: DishModel | null;
  readonly pan: PanModel | null;
  readonly plate: PlateModel | null;
  /** A baguette in the hand. */
  readonly portion: PortionModel | null;
  readonly pile: PlatePile | null;
  readonly ingredients: readonly SlicedIngredient[];
  readonly board: THREE.Object3D | null;
  readonly knife: THREE.Object3D | null;
  readonly parcel: THREE.Object3D | null;
  readonly spatula: THREE.Object3D | null;
  readonly spoon: THREE.Object3D | null;
  readonly sponge: THREE.Object3D | null;
  readonly steam: Steam | null;
  /** The ring of the hob, and the inside of the oven when it is on. */
  readonly ring: THREE.Mesh | null;
  readonly ovenLight: OvenLight | null;
  readonly water: THREE.Mesh | null;
}

/** What an act knows of the moment. */
export interface ActMoment {
  readonly bench: Workbench;
  readonly props: StageProps;
  /** From 0, on arriving, to 1. */
  readonly t: number;
  /** Seconds since the activity began, for what goes round and round. */
  readonly clock: number;
  readonly servings: number;
  /** Clean plates in the cabinet when it began. */
  readonly cleanPlates: number;
  /** Where the dirty plate was. */
  readonly platePoint: THREE.Vector3 | null;
}

/**
 * Shows an act at a moment of it. The ones before are shown finished, in order, and then the one of the
 * moment: so what an act leaves in the hands goes on being there while the body walks to the next one, and
 * the scene is right at any moment it is asked for.
 */
export type ActShow = (moment: ActMoment) => void;

/** What somebody goes to with nothing in the hands: they swing until the body is almost there. */
const EMPTY_HANDED: ReadonlySet<Act> = new Set([
  'take-food',
  'take-tools',
  'take-plate',
  'take-portion',
  'take-portion-inside',
  'empty-oven',
  'watch-oven',
  'pick-plate',
  'open-doors',
  'lift-dish',
  'lift-pan',
]);

/** Seconds before arriving at which the hands go to what is first. */
const REACH_AHEAD_SECONDS = 0.4;
/** Cosines of the angles to it from which something is before them, and from which it is straight ahead. */
const FACING = { from: 0.88, to: 0.98 } as const;

const ACTS: Readonly<Record<Act, ActShow>> = { ...KITCHEN_ACTS, ...TABLE_ACTS };

interface StageOptions {
  readonly request: ActivityRequest;
  readonly pieces: HomePieces;
  readonly items: readonly HomeItem[];
  readonly dirtyPlates: number;
  readonly kit: HomeKit;
  readonly detail: DetailLevel;
  /** Where the body is when it begins, and where it looks. */
  readonly from: Vec2;
  readonly heading: number;
  /** What was done before, of a recipe: always whole beats. */
  readonly fromSeconds: number;
}

const NO_PROPS: StageProps = {
  dish: null,
  pan: null,
  plate: null,
  portion: null,
  pile: null,
  ingredients: [],
  board: null,
  knife: null,
  parcel: null,
  spatula: null,
  spoon: null,
  sponge: null,
  steam: null,
  ring: null,
  ovenLight: null,
  water: null,
};

/**
 * Somebody using the furniture (TASK-087): the pieces that open, what is in the hands and what the body does.
 * The owner adds `group` to the scene and calls `dispose`.
 */
export class ActivityStage {
  readonly group = new THREE.Group();
  private readonly plan: BeatPlan;
  private readonly spots: readonly BeatSpot[];
  private readonly timeline: ActivityTimeline;
  private readonly bench: Workbench;
  readonly props: StageProps;
  private readonly articulated: readonly ArticulatedPiece[];
  private readonly owned: { dispose(): void }[] = [];
  private readonly platePoint: THREE.Vector3 | null;

  constructor(private readonly options: StageOptions) {
    const { request, pieces, kit, detail, items, heading } = options;
    this.plan = planBeats(request);
    const used = usedPieces(request, pieces);
    // The oven and the hob are one piece, and so may be the worktop and the cabinet.
    const byItem = new Map<string, ArticulatedPiece>();
    const byUse = new Map<HomeUse, ArticulatedPiece>();
    for (const [use, item] of used) {
      let piece = byItem.get(item.id);
      if (!piece) {
        piece = new ArticulatedPiece(item, kit.palette, detail);
        byItem.set(item.id, piece);
        this.group.add(piece.group);
      }
      byUse.set(use, piece);
    }
    this.articulated = [...byItem.values()];
    this.bench = new Workbench(byUse);
    if (request.kind === 'wash') {
      const { x, y, z } = plateSpot(items, getActiveHouse(), request.plate);
      this.platePoint = new THREE.Vector3(x, y, z);
    } else this.platePoint = null;
    this.spots = this.findSpots(used);
    this.timeline = new ActivityTimeline(this.plan, this.spots, heading);
    this.props = this.buildProps();
    for (const child of this.propObjects()) this.group.add(child);
  }

  /** All of it, in seconds. */
  get seconds(): number {
    return this.timeline.seconds;
  }

  /** What they do at a moment, or walk to do. */
  actAt(seconds: number): Act {
    return this.timeline.beats[this.timeline.indexAt(seconds)]!.beat.act;
  }

  // -------------------------------------------------------------------------
  // Where
  // -------------------------------------------------------------------------

  /** Where to stand for each beat, and the way there from the one before. */
  private findSpots(used: ReadonlyMap<HomeUse, HomeItem>): BeatSpot[] {
    const grid = getActiveNavGrid();
    let { from } = this.options;
    let clock = 0;
    return this.plan.beats.map(({ place, seconds }) => {
      const { stand, heading } = this.standFor(place, used, from);
      const isPast = clock < this.options.fromSeconds - 0.01;
      clock += seconds;
      // The walk begins where the body is, whatever was done before.
      if (isPast) return { path: [stand], heading };
      const route = planRoute(grid, from, [stand]);
      const path = [from, ...(route?.exact ? route.waypoints : [stand])];
      from = stand;
      return { path, heading };
    });
  }

  private standFor(
    place: Place,
    used: ReadonlyMap<HomeUse, HomeItem>,
    from: Vec2,
  ): { stand: Vec2; heading: number } {
    if (place === 'plate') {
      const plate = this.platePoint!;
      const stand = standNear(plate, from) ?? from;
      return { stand, heading: Math.atan2(plate.x - stand.x, plate.z - stand.z) };
    }
    const item = used.get(place)!;
    return { stand: standAt(place, item) ?? from, heading: headingTo(item) };
  }

  // -------------------------------------------------------------------------
  // With what
  // -------------------------------------------------------------------------

  private own<T extends { dispose(): void }>(thing: T): T {
    this.owned.push(thing);
    return thing;
  }

  private tool(draw: ConstructorParameters<typeof SlotProp>[2]): THREE.Object3D {
    const { detail, kit } = this.options;
    return this.own(new SlotProp(detail, kit.palette, draw)).object;
  }

  private dish(recipeId: RecipeId): DishModel {
    return this.own(new DishModel(recipeId, this.cookedServings(), this.options.kit.palette));
  }

  private buildProps(): StageProps {
    const { request } = this.options;
    switch (request.kind) {
      case 'dress':
        return NO_PROPS;
      case 'cook':
        return { ...NO_PROPS, ...this.cookProps(request.recipeId) };
      case 'store':
        return { ...NO_PROPS, dish: this.dish(request.dish.recipeId) };
      case 'serve':
        return { ...NO_PROPS, ...this.serveProps(request.dish.recipeId) };
      case 'wash':
        return { ...NO_PROPS, ...this.washProps(request.plate.recipeId) };
    }
  }

  private cookProps(recipeId: RecipeId): Partial<StageProps> {
    const { detail, kit } = this.options;
    const { steps } = getRecipe(recipeId)!;
    const onHob = steps.includes('cook') && {
      pan: this.own(new PanModel(recipeId, detail, kit.palette)),
      spatula: this.tool(drawSpatula),
      // A little wider than the pan, or nobody would see that it is on.
      ring: this.glow('#ff4d1c', 0.7, new THREE.RingGeometry(0.06, 0.137, 40)),
    };
    const inOven = steps.includes('bake') && {
      ovenLight: this.own(new OvenLight()),
    };
    return {
      dish: this.dish(recipeId),
      pile: new PlatePile(PLATE_COUNT),
      ingredients: INGREDIENTS[recipeId].map((entry) => this.own(new SlicedIngredient(entry))),
      board: this.tool(drawBoard),
      knife: this.tool(drawKnife),
      parcel: this.tool(drawParcel),
      steam: detail === 'low' ? null : this.own(new Steam()),
      ...onHob,
      ...inOven,
    };
  }

  private serveProps(recipeId: RecipeId): Partial<StageProps> {
    const dish = this.dish(recipeId);
    if (getRecipe(recipeId)!.servedOn === 'hand') {
      return { dish, portion: new PortionModel(recipeId) };
    }
    return {
      dish,
      plate: new PlateModel(recipeId),
      pile: new PlatePile(PLATE_COUNT),
      spoon: this.tool(drawSpoon),
    };
  }

  private washProps(recipeId: RecipeId): Partial<StageProps> {
    const water = new THREE.Mesh(
      this.own(new THREE.CylinderGeometry(0.008, 0.011, 0.2, 10)),
      this.options.kit.palette.get('water'),
    );
    return {
      plate: new PlateModel(recipeId),
      pile: new PlatePile(PLATE_COUNT),
      sponge: this.tool(drawSponge),
      water,
    };
  }

  /** How many servings the dish was made with. */
  private cookedServings(): number {
    const { request } = this.options;
    if (request.kind === 'cook') return request.servings;
    return 'dish' in request ? request.dish.cookedServings : 1;
  }

  private servingsLeft(): number {
    const { request } = this.options;
    if (request.kind === 'cook') return request.servings;
    return 'dish' in request ? request.dish.servings : 0;
  }

  private glow(color: string, opacity: number, geometry: THREE.BufferGeometry): THREE.Mesh {
    return new THREE.Mesh(this.own(geometry), this.own(createGlow(color, opacity)));
  }

  private propObjects(): THREE.Object3D[] {
    const { dish, pan, plate, portion, pile, ingredients, steam, ovenLight, ...rest } = this.props;
    return [
      ...[dish, pan, plate, portion, pile, steam, ovenLight, ...ingredients].flatMap((prop) =>
        prop ? [prop.object] : [],
      ),
      ...Object.values(rest).filter((object): object is THREE.Object3D => object !== null),
    ];
  }

  // -------------------------------------------------------------------------
  // When
  // -------------------------------------------------------------------------

  private reset(): void {
    for (const piece of this.articulated) piece.closeAll();
    for (const object of this.propObjects()) object.visible = false;
  }

  private show(act: Act, t: number, clock: number): void {
    ACTS[act]({
      bench: this.bench,
      props: this.props,
      t,
      clock,
      servings: this.servingsLeft(),
      cleanPlates: Math.max(0, PLATE_COUNT - this.options.dirtyPlates),
      platePoint: this.platePoint,
    });
  }

  /**
   * From 0 to 1 while the body gets close to where it acts and already looks at it, so that the hands may go
   * ahead.
   */
  private arriving(index: number, { heading }: BodyMoment, seconds: number): number {
    const { actsAt } = this.timeline.beats[index]!;
    if (seconds >= actsAt) return 1;
    const facing = Math.cos(heading - this.spots[index]!.heading);
    return (
      ramp(seconds, actsAt - REACH_AHEAD_SECONDS, actsAt) * ramp(facing, FACING.from, FACING.to)
    );
  }

  /** Puts everything where it is `seconds` after the beginning, and says what the body does. */
  update(seconds: number): Performance {
    const { timeline, bench } = this;
    const moment = timeline.bodyAt(seconds);
    this.reset();
    bench.begin(moment);
    const now = timeline.indexAt(seconds);
    for (let index = 0; index < now; index += 1) {
      this.show(timeline.beats[index]!.beat.act, 1, seconds);
    }
    const { act } = timeline.beats[now]!.beat;
    const t = timeline.progress(now, seconds);
    bench.arriving = this.arriving(now, moment, seconds);
    if (bench.arriving > 0 || !EMPTY_HANDED.has(act)) bench.freeHands();
    this.show(act, t, seconds);
    const { position, heading, speed } = moment;
    return { position, heading, speed, work: bench.pose() };
  }

  /** Closing the wardrobe: from 0 to 1. */
  close(seconds: number): { performance: Performance; isDone: boolean } {
    const { timeline, bench } = this;
    const moment = timeline.bodyAt(this.seconds);
    const t = Math.min(1, seconds / CLOSING_BEAT.seconds);
    this.reset();
    bench.begin(moment);
    bench.freeHands();
    bench.arriving = 1;
    this.show(CLOSING_BEAT.act, t, seconds);
    const { position, heading, speed } = moment;
    return { performance: { position, heading, speed, work: bench.pose() }, isDone: t === 1 };
  }

  dispose(): void {
    this.group.removeFromParent();
    for (const piece of this.articulated) piece.dispose();
    for (const thing of this.owned) thing.dispose();
  }
}
