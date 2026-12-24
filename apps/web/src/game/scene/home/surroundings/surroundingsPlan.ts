import {
  HOUSE_BOUNDS,
  STREET_BUILDING_X,
  buildingSlot,
  buildingsOfStreet,
  streetOfBuilding,
  unitPosition,
} from '@the-simsis/game-config';
import type { HomeState } from '../../../../home/homeApi';
import {
  NEXT_DOOR,
  balconyWidth,
  flatOnFacade,
  flatStates,
  type FlatState,
} from '../apartmentBuilding';

/**
 * What there is around a flat (TASK-078), from its address: the building cut at the height of its
 * floor, as if the storeys above had been lifted off.
 *
 * In the frame of the flat, the street is to the west, where the windows are; the courtyard of the
 * block to the east; and the rest of the storey to the north, where the front door is, and the south.
 */

/** Thickness of an outer wall of a flat. */
export const OUTER_WALL = 0.2;
/** Half of a flat with its outer walls, across the façade and along it. */
export const HALF_DEPTH = HOUSE_BOUNDS.maxX + OUTER_WALL;
const FLAT_WIDTH = HOUSE_BOUNDS.maxZ - HOUSE_BOUNDS.minZ + OUTER_WALL * 2;
/** Stairs, lift and landing. */
const CORE_WIDTH = 4.6;
/** The way between the two buildings of a street, to the plaza. */
const PASSAGE_WIDTH = 4;
/** Nothing further than this along the façade can be seen. */
const REACH = 40;

export type PartKind = 'flat' | 'core' | 'passage';

/** A slice of the storey, from the street to the courtyard. */
export interface StoreyPart {
  readonly kind: PartKind;
  /** Who lives there; null where nobody can. */
  readonly state: FlatState | null;
  readonly balcony: number;
  readonly minZ: number;
  readonly maxZ: number;
}

export interface SurroundingsPlan {
  /** From the floor of the flat down to the street, in metres. */
  readonly drop: number;
  /** Where the middle of the flat is along the street, in the frame of the street map. */
  readonly streetX: number;
  /** From north to south, the flat of the player included (`own`). */
  readonly parts: readonly StoreyPart[];
}

type Slice = Pick<StoreyPart, 'kind' | 'state' | 'balcony'>;

const CORE: Slice = { kind: 'core', state: null, balcony: 0 };
const PASSAGE: Slice = { kind: 'passage', state: null, balcony: 0 };
const WIDTHS: Readonly<Record<PartKind, number>> = {
  flat: FLAT_WIDTH,
  core: CORE_WIDTH,
  passage: PASSAGE_WIDTH,
};

/** One floor of a building, from north to south: the stairs between two flats, or around the only one. */
function storeyOf(states: readonly FlatState[], floor: number): Slice[] {
  const flats = states.flatMap((state, index): Slice[] => {
    const unit = index + 1;
    if (unitPosition(unit).floor !== floor) return [];
    return [{ kind: 'flat', state, balcony: balconyWidth(unit) }];
  });
  const [first, second] = flats as [Slice, Slice?];
  if (!second) return [CORE, first, CORE];
  // Every flat is drawn with its door to the north, so the stairs are to the north of ours.
  return first.state === 'own' ? [CORE, first, second] : [first, CORE, second];
}

type HomeAddressAndNeighbours = Pick<HomeState, 'building' | 'unit' | 'residents'>;

/** Until the address is known, a first floor on the first street. */
export const ANY_ADDRESS: HomeAddressAndNeighbours = { building: 1, unit: 1, residents: [] };

export function planSurroundings(home: HomeAddressAndNeighbours): SurroundingsPlan {
  const { building, unit } = home;
  const { floor } = unitPosition(unit);
  const nextDoor = storeyOf(NEXT_DOOR, floor);
  const [west, east] = buildingsOfStreet(streetOfBuilding(building)).map((number) =>
    storeyOf(flatStates(number, home), floor),
  ) as [Slice[], Slice[]];
  const slices = [...nextDoor, ...nextDoor, ...west, PASSAGE, ...east, ...nextDoor, ...nextDoor];

  const own = slices.findIndex((slice) => slice.state === 'own');
  const before = slices.slice(0, own).reduce((sum, { kind }) => sum + WIDTHS[kind], 0);
  let edge = -FLAT_WIDTH / 2 - before;
  const parts = slices.map((slice): StoreyPart => {
    const minZ = edge;
    edge += WIDTHS[slice.kind];
    return { ...slice, minZ, maxZ: edge };
  });

  const { x, y } = flatOnFacade(unit);
  return {
    drop: y,
    streetX: STREET_BUILDING_X[buildingSlot(building)]! + x,
    parts: parts.filter(({ minZ, maxZ }) => maxZ > -REACH && minZ < REACH),
  };
}
