import {
  DINE_SERVE_SECONDS,
  DRINKS,
  FOODS,
  FURNITURE,
  STARTER_HOME,
  STARTER_HOUSE,
  assemblySteps,
  bathroomStand,
  bedClothes,
  buildHouse,
  cellsToWorld,
  createWorldNavGrid,
  deliveryPlan,
  footprint,
  getFurniture,
  isBed,
  mealDurationMs,
  pieceCentre,
  planBathroom,
  planBedtime,
  solidWalls,
  wayToPiece,
  PLAYER_STEP_SECONDS,
  CAFE_TABLE_TOP_Y,
} from '@the-simsis/game-config';
import { BATHROOM_ACTS, type HomeItem } from '@the-simsis/game-types';
import * as THREE from 'three';
import { createMallMaterials } from './mall/mallMaterials';
import type { MealFrame } from './mealLayer';
import { REQUESTS, stageFor } from './home/activity/stage.testutil';
import { AssemblyStage, type Performance } from './home/assembly/AssemblyStage';
import { AssemblyStages } from './home/assembly/AssemblyStages';
import { playerPerformance, playerSecondsOf } from './home/assembly/playerPace';
import { BathroomStage } from './home/bathroom/BathroomStage';
import { BedStage } from './home/bed/BedStage';
import { JobProps } from './home/delivery/JobProps';
import { Hands } from './home/delivery/hands';
import { jobMoment } from './home/delivery/jobTimeline';
import { HomePalette, type HomeKit } from './home/HomeFurniture';
import { PieceLibrary } from './home/homeGeometry';

/** Everything a character does with a pose of its own, one script each (TASK-099). */

export interface ActionFrame {
  readonly performance: Performance | null;
  readonly meal?: Partial<MealFrame>;
}

export interface ActionScript {
  readonly seconds: number;
  at(seconds: number): ActionFrame;
  dispose(): void;
}

const COLORS = { top: '#cc2233', bottom: '#223355', shoes: '#333333' };
const material = new THREE.MeshBasicMaterial();
const flat = { palette: { get: () => material } } as unknown as HomeKit;
const palette = new HomePalette(createMallMaterials({ quality: 'basic', anisotropy: 1 }));
const STANDING = { position: { x: 0, z: 0 }, heading: 0, speed: 0, work: null };

function bathroom(act: (typeof BATHROOM_ACTS)[number]): ActionScript {
  const sku = act === 'shower' ? 'shower' : act === 'bath' ? 'bathtub' : 'toilet';
  const own = STARTER_HOME.items.find((entry) => entry.sku === sku);
  // The starter home has no bathtub: it goes where the shower is.
  const shower = STARTER_HOME.items.find((entry) => entry.sku === 'shower')!;
  const item: HomeItem = own ?? { ...shower, id: 'tub', sku };
  const place = { ...STARTER_HOME, item, house: STARTER_HOUSE, isUsable: () => true };
  const stand = bathroomStand(item, STARTER_HOUSE) ?? bathroomStand(shower, STARTER_HOUSE)!;
  const plan = planBathroom(act, place, stand, 0)!;
  const stage = new BathroomStage({
    plan,
    item,
    heading: 0,
    detail: 'low',
    palette,
    colors: COLORS,
  });
  return {
    seconds: plan.seconds,
    at: (seconds) => ({ performance: stage.update(seconds).performance }),
    dispose: () => stage.dispose(),
  };
}

function bedtime(asleepFor: number): ActionScript {
  const bed = STARTER_HOUSE.objects.find(isBed)!;
  const item = STARTER_HOME.items.find(({ id }) => id === bed.id)!;
  const around = { ...STARTER_HOME, item, house: STARTER_HOUSE, isUsable: () => true };
  const place = { bed, seatIndex: 0 };
  const clothes = bedClothes(place, around)!;
  const start = { from: clothes.stand, heading: 0, clothes };
  const from = planBedtime(place, { ...start, leavesAt: null })!.sleep!.from;
  const plan = planBedtime(place, { ...start, leavesAt: from + asleepFor })!;
  const view = { bed, seatIndex: 0, heading: 0, clothes };
  const stage = new BedStage({
    view,
    kind: 'bed',
    palette,
    fabric: 'fabric',
    detail: 'low',
    colors: COLORS,
  } as unknown as ConstructorParameters<typeof BedStage>[0]);
  return {
    seconds: plan.seconds,
    at: (seconds) => ({ performance: stage.update(plan, seconds).performance }),
    dispose: () => stage.dispose(),
  };
}

function assembly(sku: string): ActionScript {
  const piece = getFurniture(sku)!;
  const item: HomeItem = { id: 'new', sku, at: { x: 25, z: 14, rotation: 0 }, paidCoins: 1 };
  const gone = new Set(['house-sofa', 'house-coffee-table']);
  const home = {
    ...STARTER_HOME,
    items: [...STARTER_HOME.items.filter(({ id }) => !gone.has(id)), item],
  };
  const { geometry } = buildHouse(home).world;
  const stand = wayToPiece(home, item.id, { x: 3.5, z: -1.75 })!.goal;
  const stage = new AssemblyStage({
    piece,
    centre: pieceCentre(piece, item.at!),
    place: cellsToWorld(footprint(piece, item.at!)),
    stand,
    kit: flat,
    cardboard: material,
    detail: 'low',
    grid: createWorldNavGrid(geometry),
    floor: {
      bounds: geometry.bounds,
      taken: geometry.colliders,
      walls: solidWalls(home.structure),
    },
  });
  stage.begin(0, { from: stand, secondsOf: playerSecondsOf, takesCardboard: false });
  const total = assemblySteps(piece);
  return {
    seconds: total * PLAYER_STEP_SECONDS - 0.05,
    at: (seconds) => ({ performance: playerPerformance(stage, 0, total, seconds) }),
    dispose: () => stage.dispose(),
  };
}

const { jobs } = deliveryPlan(
  STARTER_HOME,
  STARTER_HOME.items.map(({ id }) => id),
);
/** One job for each piece that is sold: the same piece is carried and unpacked the same way. */
const DELIVERED = [...new Map(jobs.map((job) => [job.sku, job])).values()];

function delivery(sku: string): ActionScript {
  const job = DELIVERED.find((entry) => entry.sku === sku)!;
  const library = new PieceLibrary('low');
  const kit = { library, palette: { get: () => material } } as unknown as HomeKit;
  const props = new JobProps({
    job,
    item: STARTER_HOME.items.find(({ id }) => id === job.itemId)!,
    stages: new AssemblyStages({ kit, cardboard: material, detail: 'low' }, STARTER_HOME),
    piece: getFurniture(sku)!,
    kit,
    cardboard: material,
    detail: 'low',
    isFree: () => true,
  });
  return {
    seconds: job.goneAt - job.startsAt,
    at(seconds) {
      const moment = jobMoment(job, job.startsAt + seconds, false);
      const work = props.update(moment);
      const { position, heading, speed } = moment;
      return { performance: props.performance ?? { position, heading, speed, work } };
    },
    dispose() {
      props.dispose();
      library.dispose();
    },
  };
}

function greeting(): ActionScript {
  const hands = new Hands();
  return {
    seconds: 3,
    at(seconds) {
      hands.reset();
      if (seconds > 0.4 && seconds < 2.2) hands.wave(seconds);
      return { performance: { ...STANDING, work: hands.pose() } };
    },
    dispose: () => undefined,
  };
}

/** Standing with it in the hands and, at a table, serving it first. The rig stands, so the table is higher. */
function meal(itemId: string, place: 'hand' | 'table'): ActionScript {
  const eating = Math.min(40, mealDurationMs(itemId, place) / 1000);
  const spot = { x: 0, y: CAFE_TABLE_TOP_Y + 0.4, z: 0.55, rotation: 0 };
  const before = place === 'table' ? DINE_SERVE_SECONDS : 1;
  return {
    seconds: before + eating + 1,
    at(seconds) {
      const elapsedMs = (seconds - before) * 1000;
      const isServing = elapsedMs < 0;
      const eaten = isServing ? null : { place, elapsedMs };
      const table = {
        spot,
        stage: isServing ? 'serving' : 'seated',
        stageSeconds: seconds,
      } as const;
      return {
        performance: STANDING,
        meal: { itemId, meal: eaten, ...(place === 'table' ? table : {}) },
      };
    },
    dispose: () => undefined,
  };
}

const MEALS = [...DRINKS, ...FOODS].map(({ id }) => id);

export const EVERY_ACTION: readonly (readonly [name: string, open: () => ActionScript])[] = [
  ...BATHROOM_ACTS.map((act) => [`bathroom: ${act}`, () => bathroom(act)] as const),
  ['bed: a whole night', () => bedtime(190)],
  ['bed: up at once', () => bedtime(2)],
  ...REQUESTS.map(
    ([name, request]) =>
      [
        `home: ${name}`,
        () => {
          const stage = stageFor(request);
          return {
            seconds: stage.seconds,
            at: (seconds: number) => ({ performance: stage.update(seconds) }),
            dispose: () => stage.dispose(),
          };
        },
      ] as const,
  ),
  ...FURNITURE.filter((piece) => assemblySteps(piece) > 0).map(
    ({ sku }) => [`build: ${sku}`, () => assembly(sku)] as const,
  ),
  ...DELIVERED.map(({ sku }) => [`deliver: ${sku}`, () => delivery(sku)] as const),
  ['deliver: greeting', greeting],
  ...MEALS.flatMap((id) => [
    [`eat: ${id} in the hand`, () => meal(id, 'hand')] as const,
    [`eat: ${id} at a table`, () => meal(id, 'table')] as const,
  ]),
];
