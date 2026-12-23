/**
 * Homes (TASK-073).
 *
 * Every account rents a starter flat from its first day. The database hands out the addresses and
 * charges the rent; this file is display copy of `20261223000200_homes_and_rent.sql`, and
 * `homes.test.ts` fails when they differ.
 */

/** Flats in one building, and so the most players that share it. */
export const UNITS_PER_BUILDING = 5;
/** Buildings on one street: with both full, every neighbour still fits in the street's room. */
export const BUILDINGS_PER_STREET = 2;

/**
 * 65 m² at the average rent per square metre of Nou Barris, the cheapest district of Barcelona, in
 * the first half of 2026: 13.69 €/m², rounded to 890 € a month. Source in the TASK-073 spec.
 */
export const STARTER_FLAT = { squareMetres: 65, rentCoins: 89_000 } as const;

/** Proper noun, the same in every language. The building number follows it. */
export const STREET_NAME = 'Carrer de les Alzines';

/**
 * How the player sees the inner walls of their home (TASK-074): only the skirting board, cut at half
 * height, or whole. Kept in `profiles.wall_view`; the values must match its check constraint.
 */
export const WALL_VIEWS = ['baseboard', 'half', 'full'] as const;
export type WallView = (typeof WALL_VIEWS)[number];
export const DEFAULT_WALL_VIEW: WallView = 'half';

export function isWallView(value: unknown): value is WallView {
  return WALL_VIEWS.includes(value as WallView);
}

export interface HomeAddress {
  /** 1, 2, 3… in the order they were built. */
  readonly building: number;
  /** 1 to `UNITS_PER_BUILDING`. */
  readonly unit: number;
}

export function isHomeAddress(building: unknown, unit: unknown): boolean {
  return (
    Number.isSafeInteger(building) &&
    (building as number) >= 1 &&
    Number.isSafeInteger(unit) &&
    (unit as number) >= 1 &&
    (unit as number) <= UNITS_PER_BUILDING
  );
}

/** Two flats on each of the first two floors and a single one on the third. */
export function unitPosition(unit: number): { floor: number; door: number } {
  return { floor: Math.ceil(unit / 2), door: ((unit - 1) % 2) + 1 };
}

/** The street a building stands on: 1 for buildings 1 and 2, 2 for 3 and 4… */
export function streetOfBuilding(building: number): number {
  return Math.ceil(building / BUILDINGS_PER_STREET);
}

export function buildingsOfStreet(street: number): readonly number[] {
  const first = (street - 1) * BUILDINGS_PER_STREET + 1;
  return Array.from({ length: BUILDINGS_PER_STREET }, (_, index) => first + index);
}

/** Position of a building on its street, from the west: 0 or 1. */
export function buildingSlot(building: number): number {
  return (building - 1) % BUILDINGS_PER_STREET;
}
