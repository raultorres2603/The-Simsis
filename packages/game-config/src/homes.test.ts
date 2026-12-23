import { describe, expect, it } from 'vitest';
// The database is the authority for addresses and rent; this test reads the migration as text.
import migration from '../../../supabase/migrations/20261223000200_homes_and_rent.sql?raw';
import wallViewMigration from '../../../supabase/migrations/20261224000100_wall_view.sql?raw';
import { ROOM_LIMITS } from './gameplay';
import {
  BUILDINGS_PER_STREET,
  DEFAULT_WALL_VIEW,
  STARTER_FLAT,
  UNITS_PER_BUILDING,
  WALL_VIEWS,
  buildingSlot,
  buildingsOfStreet,
  isHomeAddress,
  isWallView,
  streetOfBuilding,
  unitPosition,
} from './homes';
import { CAREERS } from './jobs';
import { HOUSE_BOUNDS, STREET_BUILDING_X } from './worlds';

describe('homes ↔ migration', () => {
  it('uses the same flat, rent and building size', () => {
    expect(migration).toContain(
      `square_metres smallint not null default ${STARTER_FLAT.squareMetres}`,
    );
    expect(migration).toContain(`rent_coins integer not null default ${STARTER_FLAT.rentCoins}`);
    expect(migration).toContain(`check (unit between 1 and ${UNITS_PER_BUILDING})`);
    expect(migration).toContain(`v_units constant integer := ${UNITS_PER_BUILDING};`);
    expect(migration).toContain(`v_per_street constant integer := ${BUILDINGS_PER_STREET};`);
  });
});

describe('wall view ↔ migration', () => {
  it('accepts the same values and starts with the same one', () => {
    const values = WALL_VIEWS.map((view) => `'${view}'`).join(', ');
    expect(wallViewMigration).toContain(`check (wall_view in (${values}))`);
    expect(wallViewMigration).toContain(`not null default '${DEFAULT_WALL_VIEW}'`);
    expect(WALL_VIEWS.every(isWallView)).toBe(true);
    expect(isWallView('none')).toBe(false);
    expect(isWallView(undefined)).toBe(false);
  });
});

describe('the starter flat', () => {
  it('is as big inside as the contract says', () => {
    const { minX, maxX, minZ, maxZ } = HOUSE_BOUNDS;
    expect((maxX - minX) * (maxZ - minZ)).toBe(STARTER_FLAT.squareMetres);
  });

  it('can be paid with every salary', () => {
    for (const career of CAREERS) {
      expect(career.levels[0]!.netMonthCoins).toBeGreaterThan(STARTER_FLAT.rentCoins);
    }
  });
});

describe('addresses', () => {
  it('puts two flats on the first two floors and one on the third', () => {
    expect([1, 2, 3, 4, 5].map(unitPosition)).toEqual([
      { floor: 1, door: 1 },
      { floor: 1, door: 2 },
      { floor: 2, door: 1 },
      { floor: 2, door: 2 },
      { floor: 3, door: 1 },
    ]);
  });

  it('groups buildings into streets that fit in one room', () => {
    expect([1, 2, 3, 4, 5].map(streetOfBuilding)).toEqual([1, 1, 2, 2, 3]);
    expect([1, 2, 3, 4].map(buildingSlot)).toEqual([0, 1, 0, 1]);
    expect(buildingsOfStreet(3)).toEqual([5, 6]);
    expect(STREET_BUILDING_X).toHaveLength(BUILDINGS_PER_STREET);
    expect(BUILDINGS_PER_STREET * UNITS_PER_BUILDING).toBeLessThanOrEqual(ROOM_LIMITS.maxPlayers);
  });

  it('refuses impossible addresses', () => {
    expect(isHomeAddress(1, 5)).toBe(true);
    for (const [building, unit] of [
      [0, 1],
      [1, 6],
      [1.5, 1],
      ['1', 1],
      [1, null],
    ] as const) {
      expect(isHomeAddress(building, unit)).toBe(false);
    }
  });
});
