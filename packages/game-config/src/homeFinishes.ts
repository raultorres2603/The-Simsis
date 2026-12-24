import type { MessageKey } from './i18n';

/**
 * What the walls, floors and ceilings of a home can be covered with (TASK-077), and what the works
 * cost. A finish is stored as one character of a layer of `HomeStructure`: never reuse a code.
 *
 * The database charges for them: `home_works` in `20261226000100_home_structure.sql` repeats the
 * prices, and `homeFinishes.test.ts` fails when the two differ.
 */

export const FINISH_SURFACES = ['wall', 'floor', 'ceiling'] as const;
export type FinishSurface = (typeof FINISH_SURFACES)[number];

export const WALL_KINDS = [
  'smooth',
  'gotele-fine',
  'gotele-thick',
  'stucco',
  'brick',
  'wallpaper',
  'upholstery',
  'wall-tile',
  'wall-wood',
] as const;
export const FLOOR_KINDS = ['parquet', 'floor-tile', 'terrazzo', 'marble', 'carpet'] as const;
export const CEILING_KINDS = ['ceiling-smooth', 'moulding', 'beams', 'vault'] as const;
export type FinishKind =
  (typeof WALL_KINDS)[number] | (typeof FLOOR_KINDS)[number] | (typeof CEILING_KINDS)[number];

export interface FinishDefinition {
  readonly surface: FinishSurface;
  readonly kind: FinishKind;
  readonly variant: string;
  /** Its character in the layer; unique within a surface. */
  readonly code: string;
  /** In coins (euro cents) per square metre, laid. */
  readonly priceCoins: number;
  /** The colour of a paint, or the general colour of the rest. */
  readonly colour: string;
}

/** Paints of the plastered walls. */
const PAINTS = [
  ['white', '#f4f1ea'],
  ['cream', '#eee3cd'],
  ['sand', '#d9c3a0'],
  ['terracotta', '#c27a57'],
  ['blush', '#e2b9ab'],
  ['sage', '#a9b79b'],
  ['olive', '#7e8560'],
  ['sky', '#a9c6d6'],
  ['navy', '#34506f'],
  ['graphite', '#5b6067'],
] as const;

type Variant = readonly [variant: string, colour: string, euros?: number];

/** One kind: its price and one code per variant, in order. */
function kind(
  surface: FinishSurface,
  name: FinishKind,
  euros: number,
  codes: string,
  variants: readonly Variant[],
): FinishDefinition[] {
  return variants.map(([variant, colour, own], index) => ({
    surface,
    kind: name,
    variant,
    colour,
    code: codes[index]!,
    priceCoins: Math.round((own ?? euros) * 100),
  }));
}

/** Prices follow what a Spanish painter or tiler charges, with the material. */
export const FINISHES: readonly FinishDefinition[] = [
  ...kind('wall', 'smooth', 6, 'abcdefghij', PAINTS),
  ...kind('wall', 'gotele-fine', 7, 'klmnopqrst', PAINTS),
  ...kind('wall', 'gotele-thick', 8, 'ABCDEFGHIJ', PAINTS),
  ...kind('wall', 'stucco', 28, 'KLMNOPQRST', PAINTS),
  ...kind('wall', 'brick', 42, 'uvw', [
    ['brick-red', '#a4573f'],
    ['brick-white', '#e9e6df'],
    ['brick-grey', '#77787a'],
  ]),
  ...kind('wall', 'wallpaper', 18, 'xyzU', [
    ['stripes', '#b9c8c0'],
    ['leaves', '#5f7d63'],
    ['fans', '#2f4a5e'],
    ['flowers', '#e3c2b4'],
  ]),
  ...kind('wall', 'upholstery', 65, 'VWX', [
    ['upholstery-sand', '#cdb999'],
    ['upholstery-green', '#4f6b5a'],
    ['upholstery-blue', '#48607c'],
  ]),
  ...kind('wall', 'wall-tile', 32, 'YZ+-', [
    ['tile-white', '#f2f1ec'],
    ['tile-metro', '#eeece4'],
    ['tile-green', '#4e8470'],
    ['tile-blue', '#4c74a0'],
  ]),
  ...kind('wall', 'wall-wood', 48, '*=~', [
    ['wood-oak', '#b98f62'],
    ['wood-walnut', '#6d4a33'],
    ['wood-white', '#efece4'],
  ]),
  ...kind('floor', 'parquet', 38, 'abc', [
    ['oak', '#c29b73'],
    ['walnut', '#7b563c', 46],
    ['herringbone', '#b3844f', 62],
  ]),
  ...kind('floor', 'floor-tile', 29, 'defgh', [
    ['porcelain', '#cfc6b6'],
    ['tile-white', '#ecebe6'],
    ['clay', '#b9694a'],
    ['chequered', '#8b8b89'],
    ['hydraulic', '#7d94a0', 55],
  ]),
  ...kind('floor', 'terrazzo', 48, 'ijk', [
    ['terrazzo-light', '#ddd8ce'],
    ['terrazzo-dark', '#4c4d50'],
    ['terrazzo-pink', '#d9b3a4'],
  ]),
  ...kind('floor', 'marble', 95, 'lmn', [
    ['marble-cream', '#ddd2ba'],
    ['marble-white', '#eeedea'],
    ['marble-black', '#25262a'],
  ]),
  ...kind('floor', 'carpet', 22, 'opq', [
    ['carpet-sand', '#c9b698'],
    ['carpet-grey', '#8c9096'],
    ['carpet-green', '#6c8068'],
  ]),
  ...kind('ceiling', 'ceiling-smooth', 6, 'abc', [
    ['white', '#f6f4ef'],
    ['cream', '#efe5d0'],
    ['sky', '#bdd3df'],
  ]),
  ...kind('ceiling', 'moulding', 24, 'd', [['white', '#f6f4ef']]),
  ...kind('ceiling', 'beams', 75, 'ef', [
    ['wood-oak', '#b98f62'],
    ['wood-walnut', '#6d4a33'],
  ]),
  ...kind('ceiling', 'vault', 90, 'gh', [
    ['brick-red', '#a4573f'],
    ['brick-white', '#e9e6df'],
  ]),
];

/** Kinds sold in colours of paint: their variants are the same but for the colour. */
const PAINTED: ReadonlySet<FinishKind> = new Set([
  'smooth',
  'gotele-fine',
  'gotele-thick',
  'stucco',
  'ceiling-smooth',
]);
export const isPaint = ({ kind: kindName }: FinishDefinition): boolean => PAINTED.has(kindName);

/** The kinds of a surface, in the order of the catalog. */
export const FINISH_KINDS: Readonly<Record<FinishSurface, readonly FinishKind[]>> = {
  wall: WALL_KINDS,
  floor: FLOOR_KINDS,
  ceiling: CEILING_KINDS,
};

const BY_CODE: ReadonlyMap<string, FinishDefinition> = new Map(
  FINISHES.map((finish) => [`${finish.surface}:${finish.code}`, finish]),
);

export function getFinish(surface: FinishSurface, code: string): FinishDefinition | undefined {
  return BY_CODE.get(`${surface}:${code}`);
}

export function finishesOf(kindName: FinishKind): readonly FinishDefinition[] {
  return FINISHES.filter((finish) => finish.kind === kindName);
}

export function finishKindKey(kindName: FinishKind): MessageKey {
  return `finish.kind.${kindName}` as MessageKey;
}

export function finishVariantKey(finish: FinishDefinition): MessageKey {
  return `finish.variant.${finish.variant}` as MessageKey;
}

/** What a new wall comes with on both sides: plaster painted white. Must match `home_works_cost`. */
export const NEW_WALL_FINISH = 'a';
export const NEW_CEILING_FINISH = 'a';

/** Works on the walls, in coins: per edge of 25 cm, and per door. */
export const WORK_PRICES = { build: 2750, demolish: 1125, door: 24_000 } as const;
export type WorkKind = keyof typeof WORK_PRICES;

/**
 * Area of one cell of a floor or a ceiling, and of the wall beside one, in thousandths of a square
 * metre. Walls are measured whole, doors included, as painters do.
 */
export const FINISH_UNIT_AREA: Readonly<Record<FinishSurface, number>> = {
  wall: 675,
  floor: 62.5,
  ceiling: 62.5,
};

/** Price of covering `units` cells, rounded to the nearest cent. Must match `home_works_cost`. */
export function finishCost(finish: FinishDefinition, units: number): number {
  return Math.floor(
    (finish.priceCoins * units * FINISH_UNIT_AREA[finish.surface] * 2 + 1000) / 2000,
  );
}
