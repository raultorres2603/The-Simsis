import type { MessageKey } from './i18n';
import type { FixtureKind } from './worlds/fixtures';
import type { SeatingKind } from './worlds/seating';

/**
 * What a player can buy for their home (TASK-076).
 *
 * Shapes and rules live here, for the browser and the room. The database only knows the price of
 * each piece and its assembly steps: `furniture_items`, filled by `20261225000100_home_editor.sql` and
 * `20261230000100_furniture_assembly.sql`. `furniture.test.ts` fails when they differ.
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

/**
 * What the workers charge to put a piece together (TASK-084): this share of its price, in percent, and at
 * least these coins. Approved by the owner on 2026-12-23. Must match `assembly_fee`.
 */
export const ASSEMBLY_PERCENT = 15;
export const ASSEMBLY_MIN_COINS = 1000;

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

/** A piece that comes in parts, in a flat box (TASK-084). */
export interface AssemblyDefinition {
  /** One part put in its place, or turning over what is done so far. Its model says which. */
  readonly steps: number;
  /** The cardboard box in metres, as it is left in the place of the piece: across, up and deep. */
  readonly box: readonly [number, number, number];
}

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
  /** Without it the piece comes whole: appliances, sanitary ware, what hangs and what is not wood. */
  readonly assembly?: AssemblyDefinition;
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

/**
 * Steps the owner approved on 2026-12-23: 6 for a chair, 8 for a small table or a sofa, 10 for a shelf
 * unit, 14 for a bed and 20 for a wardrobe. The rest go by the one they are most like.
 */
const inParts = (steps: 6 | 8 | 10 | 14 | 20, ...box: AssemblyDefinition['box']) => ({
  assembly: { steps, box },
});

const sofa = {
  model: { seating: 'sofa' },
  layer: 'floor',
  width: 9,
  depth: 4,
  use: 2,
  ...inParts(8, 1.9, 0.6, 0.78),
} as const;
const armchair = {
  model: { seating: 'armchair' },
  layer: 'floor',
  width: 4,
  depth: 4,
  use: 2,
  ...inParts(6, 0.88, 0.6, 0.78),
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
      ...inParts(8, 0.94, 0.16, 0.6),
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
      ...inParts(10, 1.7, 0.22, 0.46),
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
      ...inParts(10, 0.62, 1.92, 0.3),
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
      ...inParts(8, 0.94, 0.16, 0.8),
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
      ...inParts(8, 1.64, 0.16, 0.8),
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
      ...inParts(6, 0.48, 0.24, 0.48),
    },
    {
      sku: 'cube-shelf',
      euros: 69.95,
      model: { fixture: 'cubeShelf', halfX: 0.39, halfZ: 0.195 },
      layer: 'floor',
      width: 4,
      depth: 2,
      use: 1,
      height: 0.79,
      surface: 0.79,
      backed: true,
      ...inParts(10, 0.8, 0.26, 0.42),
    },
    {
      sku: 'desk',
      euros: 119,
      model: { fixture: 'desk', halfX: 0.6, halfZ: 0.3 },
      layer: 'floor',
      width: 5,
      depth: 3,
      use: 0,
      height: 0.75,
      surface: 0.75,
      backed: true,
      ...inParts(8, 1.22, 0.18, 0.64),
    },
    {
      sku: 'office-chair',
      euros: 89.95,
      model: { seating: 'officeChair' },
      layer: 'floor',
      width: 3,
      depth: 3,
      use: 1,
      height: 1.0,
      tint: '#4c5866',
      ...inParts(6, 0.62, 0.34, 0.62),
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
      ...inParts(14, 2, 0.3, 0.8),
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
      ...inParts(14, 2, 0.4, 0.84),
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
      ...inParts(8, 0.48, 0.32, 0.44),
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
      ...inParts(20, 0.7, 2, 0.5),
    },
    {
      sku: 'dresser',
      euros: 149,
      model: { fixture: 'dresser', halfX: 0.48, halfZ: 0.23 },
      layer: 'floor',
      width: 4,
      depth: 2,
      use: 2,
      height: 0.82,
      surface: 0.82,
      ...inParts(10, 0.96, 0.28, 0.48),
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
      ...inParts(10, 0.74, 0.3, 0.62),
    },
    {
      sku: 'kitchen-sink',
      euros: 249,
      model: { fixture: 'kitchenSink', halfX: 0.375, halfZ: 0.32 },
      ...unit,
      height: 1.2,
      ...inParts(10, 0.74, 0.34, 0.62),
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
    {
      sku: 'waste-bin',
      euros: 29.95,
      model: { fixture: 'wasteBin', halfX: 0.15, halfZ: 0.15 },
      layer: 'floor',
      width: 2,
      depth: 2,
      use: 0,
      height: 0.6,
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
    {
      sku: 'toaster',
      euros: 29.95,
      model: { fixture: 'toaster', halfX: 0.15, halfZ: 0.09 },
      layer: 'top',
      width: 2,
      depth: 1,
      use: 0,
      height: 0.2,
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
      sku: 'bathtub',
      euros: 599,
      model: { fixture: 'bathtub', halfX: 0.85, halfZ: 0.37 },
      layer: 'floor',
      width: 7,
      depth: 3,
      use: 2,
      height: 0.77,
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
    {
      sku: 'bathroom-cabinet',
      euros: 99.95,
      model: { fixture: 'bathroomCabinet', halfX: 0.2, halfZ: 0.17 },
      layer: 'floor',
      width: 2,
      depth: 2,
      use: 2,
      height: 1.8,
      ...inParts(10, 0.42, 1.8, 0.34),
    },
    {
      sku: 'laundry-basket',
      euros: 24.95,
      model: { fixture: 'laundryBasket', halfX: 0.2, halfZ: 0.2 },
      layer: 'floor',
      width: 2,
      depth: 2,
      use: 0,
      height: 0.55,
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
    {
      sku: 'shoe-cabinet',
      euros: 79.95,
      model: { fixture: 'shoeCabinet', halfX: 0.36, halfZ: 0.12 },
      layer: 'floor',
      width: 3,
      depth: 1,
      use: 1,
      height: 1.15,
      surface: 1.15,
      backed: true,
      ...inParts(10, 0.74, 1.15, 0.22),
    },
    {
      sku: 'coat-rack',
      euros: 39.95,
      model: { fixture: 'coatRack', halfX: 0.24, halfZ: 0.24 },
      layer: 'floor',
      width: 2,
      depth: 2,
      use: 1,
      height: 1.75,
      ...inParts(6, 0.3, 0.94, 0.3),
    },
    {
      sku: 'floor-mirror',
      euros: 79.95,
      model: { fixture: 'floorMirror', halfX: 0.3, halfZ: 0.15 },
      layer: 'floor',
      width: 3,
      depth: 2,
      use: 1,
      height: 1.65,
      backed: true,
    },
    {
      sku: 'wall-shelf',
      euros: 24.95,
      model: { fixture: 'wallShelf', halfX: 0.4, halfZ: 0.11 },
      layer: 'wall',
      width: 4,
      depth: 1,
      use: 0,
      height: 1.8,
      needsWall: true,
    },
    {
      sku: 'picture-abstract',
      euros: 34.95,
      model: { fixture: 'abstractPicture', halfX: 0.4, halfZ: 0.02 },
      layer: 'wall',
      width: 4,
      depth: 1,
      use: 0,
      height: 2.05,
      needsWall: true,
    },
    {
      sku: 'picture-botanical',
      euros: 29.95,
      model: { fixture: 'botanicalPicture', halfX: 0.24, halfZ: 0.02 },
      layer: 'wall',
      width: 2,
      depth: 1,
      use: 0,
      height: 2.1,
      needsWall: true,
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

/** 0 for what comes whole. */
export function assemblySteps(piece: FurnitureDefinition): number {
  return piece.assembly?.steps ?? 0;
}

export const MAX_ASSEMBLY_STEPS = Math.max(...FURNITURE.map(assemblySteps));

/** What the workers charge to put a piece together, in coins; nothing for what comes whole. */
export function assemblyCoins({ assembly, priceCoins }: FurnitureDefinition): number {
  if (!assembly) return 0;
  return Math.max(ASSEMBLY_MIN_COINS, Math.round((priceCoins * ASSEMBLY_PERCENT) / 100));
}
