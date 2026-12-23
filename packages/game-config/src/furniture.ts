import type { MessageKey } from './i18n';
import type { FixtureKind } from './worlds/fixtures';
import type { SeatingKind } from './worlds/seating';

/**
 * What a player can buy for their home (TASK-076).
 *
 * Shapes and rules live here, for the browser and the room. The database only knows the price of
 * each piece: `furniture_items` in `20261225000100_home_editor.sql`, and `furniture.test.ts` fails
 * when the two differ.
 */

/** Side of a home cell in metres. The grid drawn in the editor has a line every two cells. */
export const HOME_CELL = 0.25;

/**
 * The most pieces one home can hold, stored ones included. Replacing all of them at once still fits
 * in one room message (`homeLayout.test.ts`). Must match `home_commit`.
 */
export const MAX_HOME_ITEMS = 75;

/** Share of the price paid that selling gives back, in percent. Must match `home_commit`. */
export const RESALE_PERCENT = 95;

export const FURNITURE_CATEGORIES = [
  'living',
  'bedroom',
  'kitchen',
  'appliances',
  'bathroom',
  'decor',
] as const;
export type FurnitureCategory = (typeof FURNITURE_CATEGORIES)[number];

/**
 * Where a piece goes. `floor` pieces block the way; a `rug` lies under them; a `wall` piece hangs
 * over low floor pieces; a `top` piece stands on one with a `surface`.
 */
export type FurnitureLayer = 'floor' | 'rug' | 'wall' | 'top';

export interface FurnitureDefinition {
  readonly sku: string;
  readonly nameKey: MessageKey;
  readonly category: FurnitureCategory;
  /** In coins (euro cents). */
  readonly priceCoins: number;
  readonly model:
    | { readonly seating: SeatingKind }
    /** `halfX` and `halfZ` are the real size of the drawn piece, inside its cells. */
    | { readonly fixture: FixtureKind; readonly halfX: number; readonly halfZ: number };
  /** Colour of the upholstery, for pieces sold in several. */
  readonly tint?: string;
  /** White enamel by default. */
  readonly finish?: 'steel';
  readonly layer: FurnitureLayer;
  /** Footprint in cells, looking at the front: across it and from front to back. */
  readonly width: number;
  readonly depth: number;
  /** Cells kept free in front, where the character stands to use the piece. */
  readonly use: number;
  /** Total height in metres. */
  readonly height: number;
  /** Height of the top other pieces may stand on. */
  readonly surface?: number;
  /** The whole back has to be against a wall. */
  readonly needsWall?: boolean;
  /** Drawn at the back of its cells. The pieces used from the front always are. */
  readonly backed?: boolean;
}

/** Floor pieces up to this height may have a wall piece over them. */
export const WALL_PIECE_CLEARANCE = 1.3;

type Row = Omit<FurnitureDefinition, 'nameKey' | 'priceCoins' | 'category'>;

function group(
  category: FurnitureCategory,
  rows: readonly (Row & { readonly euros: number })[],
): FurnitureDefinition[] {
  return rows.map(({ euros, ...row }) => ({
    ...row,
    category,
    nameKey: `furniture.${row.sku}` as MessageKey,
    priceCoins: Math.round(euros * 100),
  }));
}

const sofa = { model: { seating: 'sofa' }, layer: 'floor', width: 9, depth: 4, use: 2 } as const;
const armchair = {
  model: { seating: 'armchair' },
  layer: 'floor',
  width: 4,
  depth: 4,
  use: 2,
} as const;
const unit = { layer: 'floor', width: 3, depth: 3, use: 2 } as const;

/** Prices follow what the same piece costs in a Spanish high-street shop. */
export const FURNITURE: readonly FurnitureDefinition[] = [
  ...group('living', [
    { sku: 'sofa-grey', euros: 449, ...sofa, height: 0.95, tint: '#6b7d8c' },
    { sku: 'sofa-terracotta', euros: 479, ...sofa, height: 0.95, tint: '#a2674a' },
    { sku: 'armchair-green', euros: 179, ...armchair, height: 0.95, tint: '#7d8c6c' },
    { sku: 'armchair-sand', euros: 179, ...armchair, height: 0.95, tint: '#cbb99e' },
    {
      sku: 'coffee-table',
      euros: 89.95,
      model: { fixture: 'lowTable', halfX: 0.45, halfZ: 0.28 },
      layer: 'floor',
      width: 4,
      depth: 3,
      use: 0,
      height: 0.42,
      surface: 0.42,
    },
    {
      sku: 'tv-unit',
      euros: 149,
      model: { fixture: 'mediaUnit', halfX: 0.84, halfZ: 0.22 },
      layer: 'floor',
      width: 7,
      depth: 2,
      use: 0,
      height: 0.46,
      surface: 0.46,
      backed: true,
    },
    {
      sku: 'bookshelf',
      euros: 119,
      model: { fixture: 'bookshelf', halfX: 0.6, halfZ: 0.2 },
      layer: 'floor',
      width: 5,
      depth: 2,
      use: 2,
      height: 1.9,
    },
    {
      sku: 'dining-table',
      euros: 129,
      model: { fixture: 'diningTable', halfX: 0.45, halfZ: 0.45 },
      layer: 'floor',
      width: 4,
      depth: 4,
      use: 0,
      height: 0.76,
      surface: 0.76,
    },
    {
      sku: 'dining-table-long',
      euros: 249,
      model: { fixture: 'diningTable', halfX: 0.8, halfZ: 0.42 },
      layer: 'floor',
      width: 7,
      depth: 4,
      use: 0,
      height: 0.76,
      surface: 0.76,
    },
    {
      sku: 'dining-chair',
      euros: 49.95,
      model: { seating: 'chair' },
      layer: 'floor',
      width: 2,
      depth: 2,
      use: 1,
      height: 0.92,
    },
  ]),
  ...group('bedroom', [
    {
      sku: 'bed-single',
      euros: 249,
      model: { seating: 'bed' },
      layer: 'floor',
      width: 9,
      depth: 4,
      use: 2,
      height: 0.95,
      tint: '#cbb99e',
    },
    {
      sku: 'bed-double',
      euros: 449,
      model: { seating: 'doubleBed' },
      layer: 'floor',
      width: 9,
      depth: 6,
      use: 2,
      height: 1.05,
      tint: '#e4ddd0',
    },
    {
      sku: 'nightstand',
      euros: 49.95,
      model: { fixture: 'bedsideTable', halfX: 0.24, halfZ: 0.22 },
      layer: 'floor',
      width: 2,
      depth: 2,
      use: 0,
      height: 0.5,
      surface: 0.5,
      backed: true,
    },
    {
      sku: 'wardrobe',
      euros: 299,
      model: { fixture: 'wardrobe', halfX: 0.6, halfZ: 0.3 },
      layer: 'floor',
      width: 5,
      depth: 3,
      use: 2,
      height: 2.1,
    },
  ]),
  ...group('kitchen', [
    {
      sku: 'kitchen-base',
      euros: 159,
      model: { fixture: 'kitchenBase', halfX: 0.375, halfZ: 0.32 },
      ...unit,
      height: 0.9,
      surface: 0.9,
    },
    {
      sku: 'kitchen-sink',
      euros: 249,
      model: { fixture: 'kitchenSink', halfX: 0.375, halfZ: 0.32 },
      ...unit,
      height: 1.2,
    },
    {
      sku: 'kitchen-wall-unit',
      euros: 79,
      model: { fixture: 'kitchenWallUnit', halfX: 0.375, halfZ: 0.17 },
      layer: 'wall',
      width: 3,
      depth: 2,
      use: 0,
      height: 2.13,
      needsWall: true,
    },
  ]),
  ...group('appliances', [
    {
      sku: 'fridge-white',
      euros: 549,
      model: { fixture: 'fridge', halfX: 0.33, halfZ: 0.33 },
      ...unit,
      height: 1.85,
    },
    {
      sku: 'fridge-steel',
      euros: 799,
      model: { fixture: 'fridge', halfX: 0.35, halfZ: 0.34 },
      ...unit,
      height: 1.85,
      finish: 'steel',
    },
    {
      sku: 'oven-hob',
      euros: 599,
      model: { fixture: 'ovenHob', halfX: 0.375, halfZ: 0.32 },
      ...unit,
      height: 0.92,
    },
    {
      sku: 'extractor-hood',
      euros: 189,
      model: { fixture: 'extractorHood', halfX: 0.3, halfZ: 0.24 },
      layer: 'wall',
      width: 3,
      depth: 2,
      use: 0,
      height: 2.2,
      needsWall: true,
    },
    {
      sku: 'dishwasher',
      euros: 429,
      model: { fixture: 'dishwasher', halfX: 0.375, halfZ: 0.32 },
      ...unit,
      height: 0.9,
      surface: 0.9,
    },
    {
      sku: 'washing-machine',
      euros: 399,
      model: { fixture: 'washingMachine', halfX: 0.3, halfZ: 0.3 },
      ...unit,
      height: 0.86,
    },
    {
      sku: 'microwave',
      euros: 89.95,
      model: { fixture: 'microwave', halfX: 0.245, halfZ: 0.19 },
      layer: 'top',
      width: 2,
      depth: 2,
      use: 0,
      height: 0.29,
    },
    {
      sku: 'coffee-machine',
      euros: 119,
      model: { fixture: 'coffeeMachine', halfX: 0.11, halfZ: 0.18 },
      layer: 'top',
      width: 1,
      depth: 2,
      use: 0,
      height: 0.33,
    },
    {
      sku: 'television',
      euros: 379,
      model: { fixture: 'television', halfX: 0.56, halfZ: 0.1 },
      layer: 'top',
      width: 5,
      depth: 1,
      use: 0,
      height: 0.75,
    },
  ]),
  ...group('bathroom', [
    {
      sku: 'shower',
      euros: 449,
      model: { fixture: 'shower', halfX: 0.5, halfZ: 0.5 },
      layer: 'floor',
      width: 4,
      depth: 4,
      use: 2,
      height: 2.1,
    },
    {
      sku: 'toilet',
      euros: 189,
      model: { fixture: 'toilet', halfX: 0.22, halfZ: 0.35 },
      layer: 'floor',
      width: 2,
      depth: 3,
      use: 2,
      height: 0.81,
    },
    {
      sku: 'washbasin',
      euros: 229,
      model: { fixture: 'washbasin', halfX: 0.36, halfZ: 0.25 },
      layer: 'floor',
      width: 3,
      depth: 2,
      use: 2,
      height: 2,
      needsWall: true,
    },
  ]),
  ...group('decor', [
    {
      sku: 'rug-large',
      euros: 129,
      model: { fixture: 'rug', halfX: 1.5, halfZ: 1.1 },
      layer: 'rug',
      width: 12,
      depth: 9,
      use: 0,
      height: 0.02,
    },
    {
      sku: 'rug-small',
      euros: 59.95,
      model: { fixture: 'rug', halfX: 1, halfZ: 0.55 },
      layer: 'rug',
      width: 8,
      depth: 5,
      use: 0,
      height: 0.02,
    },
    {
      sku: 'plant',
      euros: 39.95,
      model: { fixture: 'planter', halfX: 0.33, halfZ: 0.33 },
      layer: 'floor',
      width: 3,
      depth: 3,
      use: 0,
      height: 1.2,
    },
    {
      sku: 'floor-lamp',
      euros: 69.95,
      model: { fixture: 'floorLamp', halfX: 0.2, halfZ: 0.2 },
      layer: 'floor',
      width: 2,
      depth: 2,
      use: 0,
      height: 1.6,
    },
    {
      sku: 'table-lamp',
      euros: 24.95,
      model: { fixture: 'tableLamp', halfX: 0.11, halfZ: 0.11 },
      layer: 'top',
      width: 1,
      depth: 1,
      use: 0,
      height: 0.36,
    },
  ]),
];

const BY_SKU: ReadonlyMap<string, FurnitureDefinition> = new Map(
  FURNITURE.map((entry) => [entry.sku, entry]),
);

export function getFurniture(sku: string): FurnitureDefinition | undefined {
  return BY_SKU.get(sku);
}

/** What selling a piece gives back; `null` for the landlord's, which cannot be sold. */
export function resaleValue(paidCoins: number | null): number | null {
  return paidCoins === null ? null : Math.floor((paidCoins * RESALE_PERCENT) / 100);
}
