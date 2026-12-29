import type { Vec2 } from '@the-simsis/game-types';
import type { RectCollider } from '../world';

/**
 * Non-seating furniture and architecture of a map. Like seating, fixtures are data first: the
 * colliders and the rendered scene are both derived from this list.
 */
export const FIXTURE_KINDS = [
  'cafeTable',
  'coffeeTable',
  'planter',
  'gardenBed',
  'atriumVoid',
  'displayUnit',
  'escalator',
  'cafeCounter',
  'rug',
  // Atrium dressing (TASK-042): glass café pavilion, sculpture, info desk, fountain pool, food
  // kiosk, tech demo island, fenced playground, big tree planter, lamp post, directory totem and
  // a window-shopping facade on a side wall.
  'pavilion',
  'sculpture',
  'infoDesk',
  'fountainPool',
  'foodKiosk',
  'kioskIsland',
  'playground',
  'treePlanter',
  'lampPost',
  'totem',
  'shopWindow',
  // Reference-match pass: a glass-railed decorative escalator deck.
  'escalatorWell',
  // TASK-055: an open furniture showroom with beds. Its walls are explicit colliders.
  'showroom',
  // TASK-073: what a basic flat comes with. Each piece is one fixture, against the wall at local -z.
  'fridge',
  'shower',
  'toilet',
  'washbasin',
  'wardrobe',
  'bookshelf',
  // TASK-076: the rest of what the home editor sells.
  'lowTable',
  'mediaUnit',
  'diningTable',
  'bedsideTable',
  'kitchenBase',
  'kitchenSink',
  'kitchenWallUnit',
  'ovenHob',
  'extractorHood',
  'dishwasher',
  'washingMachine',
  'microwave',
  'coffeeMachine',
  'television',
  'floorLamp',
  'tableLamp',
  // TASK-084: everyday pieces that were missing.
  'cubeShelf',
  'desk',
  'dresser',
  'wasteBin',
  'toaster',
  'bathroomCabinet',
  'laundryBasket',
  'shoeCabinet',
  'coatRack',
  'floorMirror',
  'wallShelf',
  'abstractPicture',
  'botanicalPicture',
  // TASK-091.
  'bathtub',
] as const;
export type FixtureKind = (typeof FIXTURE_KINDS)[number];

/** Height of the café table top; the rendered table and the plates on it share it. */
export const CAFE_TABLE_TOP_Y = 0.7575;

export interface WorldFixture {
  readonly id: string;
  readonly kind: FixtureKind;
  readonly position: Vec2;
  readonly halfX: number;
  readonly halfZ: number;
  /** False for floor dressing such as rugs: drawn, but never blocks walking. */
  readonly solid: boolean;
  /** Quarter turns only. `halfX` and `halfZ` are the footprint after the turn. Defaults to 0. */
  readonly rotation?: number;
}

/** Drawn only: floor dressing and pieces whose walls are listed as explicit colliders. */
const NON_SOLID_KINDS: ReadonlySet<FixtureKind> = new Set([
  'rug',
  'pavilion',
  'sculpture',
  'showroom',
]);

export function fixture(
  id: string,
  kind: FixtureKind,
  x: number,
  z: number,
  halfX: number,
  halfZ: number,
  solid = !NON_SOLID_KINDS.has(kind),
): WorldFixture {
  return { id, kind, position: { x, z }, halfX, halfZ, solid };
}

export function fixtureCollider(item: WorldFixture): RectCollider {
  return {
    minX: item.position.x - item.halfX,
    maxX: item.position.x + item.halfX,
    minZ: item.position.z - item.halfZ,
    maxZ: item.position.z + item.halfZ,
    label: item.id,
  };
}
