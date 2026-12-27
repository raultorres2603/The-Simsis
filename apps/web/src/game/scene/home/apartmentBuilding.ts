import {
  HOME_CELL,
  STREET_BUILDING_WIDTH,
  TERRACE,
  UNITS_PER_BUILDING,
  unitPosition,
} from '@the-simsis/game-config';
import type { BufferGeometry } from 'three';
import type { HomeState } from '../../../home/homeApi';
import type { DetailLevel } from '../../settings/GraphicsConfig';
import { PartBuilder, seededRandom, type MallSlot } from '../mall/geometryKit';

/**
 * An apartment building of the residential street (TASK-073), after the plain blocks of a
 * Barcelona neighbourhood: a stone ground floor with the front door and two shop shutters, three
 * storeys of balconies and a roof terrace. Local frame: the façade is the plane z = 0 and faces +Z.
 *
 * Each flat has its own balcony, in the same place for everyone: two flats on the first two floors
 * and one on the third (`unitPosition`). The balcony tells who lives there.
 */
export type FlatState = 'vacant' | 'occupied' | 'own';

/** The buildings at both ends of a street belong to other ones: always lived in, never entered. */
export const NEXT_DOOR: readonly FlatState[] = [
  'occupied',
  'vacant',
  'occupied',
  'occupied',
  'vacant',
];

/** Who lives in each flat of a building, in unit order, as the player's home knows it. */
export function flatStates(
  building: number,
  home: Pick<HomeState, 'building' | 'unit' | 'residents'> | null | undefined,
): readonly FlatState[] {
  return Array.from({ length: UNITS_PER_BUILDING }, (_, index) => {
    const unit = index + 1;
    if (home?.building === building && home.unit === unit) return 'own';
    return home?.residents.some((entry) => entry.building === building && entry.unit === unit)
      ? 'occupied'
      : 'vacant';
  });
}

/** Slots with a material of their own; the others come from the shared furniture set. */
export const FACADE_SLOTS = [
  'facade',
  'plinth',
  'pane',
  'awning',
  'terracotta',
  'shutter',
] as const;
/** Plain colours of the slots that are not photographed. */
export const FACADE_COLOURS = {
  awning: '#d2691e',
  terracotta: '#a95a3c',
  shutter: '#87919a',
} as const;
export type FacadeSlot = (typeof FACADE_SLOTS)[number];
export type BuildingSlot = MallSlot | FacadeSlot;
/** Any builder that also knows the slots of a façade. */
type FacadeBuilder<S extends string> = PartBuilder<S | BuildingSlot>;
export type BuildingGeometries = Partial<Record<BuildingSlot, BufferGeometry>>;

const BUILDING_DEPTH = 9;
export const GROUND_HEIGHT = 3.5;
export const STOREY_HEIGHT = 3;
const STOREYS = 3;
const BUILDING_HEIGHT = GROUND_HEIGHT + STOREY_HEIGHT * STOREYS;
const HALF = STREET_BUILDING_WIDTH / 2;
/** Middle of each of the two flats of a floor, on each side of the middle of the building. */
const FLAT_X = 3.7;
/** Window columns, two per flat. */
const WINDOW_OFFSET = 1.45;

/** A French window with its stone surround. `shut` closes the louvred shutters. */
export function addFrenchWindow<S extends string>(
  builder: FacadeBuilder<S>,
  x: number,
  y: number,
  shut: boolean,
): void {
  const width = 1.25;
  const height = 2.25;
  const centre = y + height / 2;
  for (const side of [-1, 1]) {
    builder.box('stone', 0.14, height + 0.14, 0.12, {
      x: x + side * (width / 2 + 0.07),
      y: centre + 0.07,
      z: 0.06,
    });
  }
  builder.box('stone', width + 0.5, 0.16, 0.18, { x, y: y + height + 0.14, z: 0.09 });
  if (shut) {
    for (const side of [-1, 1]) {
      builder.box('wood', width / 2 - 0.02, height, 0.05, {
        x: x + (side * width) / 4,
        y: centre,
        z: 0.05,
      });
    }
    if (builder.level === 'low') return;
    const slats = builder.level === 'medium' ? 8 : 16;
    for (let slat = 0; slat < slats; slat += 1) {
      builder.box('woodDark', width - 0.12, 0.018, 0.02, {
        x,
        y: y + 0.12 + ((height - 0.24) * slat) / (slats - 1),
        z: 0.08,
      });
    }
    return;
  }
  builder.box('pane', width, height, 0.02, { x, y: centre, z: 0.02 });
  for (const side of [-1, 0, 1]) {
    builder.box('ceramic', side === 0 ? 0.08 : 0.06, height, 0.05, {
      x: x + side * (width / 2 - 0.03),
      y: centre,
      z: 0.045,
    });
  }
  for (const bar of [0.03, 0.62, height - 0.03]) {
    builder.box('ceramic', width, 0.06, 0.05, { x, y: y + bar, z: 0.045 });
  }
  // Curtains drawn to the sides, and the shutters folded against the wall.
  for (const side of [-1, 1]) {
    builder.box('plaster', width * 0.2, height - 0.7, 0.012, {
      x: x + side * width * 0.34,
      y: centre + 0.3,
      z: 0.036,
    });
    builder.box('wood', 0.3, height, 0.045, {
      x: x + side * (width / 2 + 0.31),
      y: centre,
      z: 0.04,
    });
  }
}

export function addRailing<S extends string>(
  builder: FacadeBuilder<S>,
  width: number,
  depth: number,
  y: number,
): void {
  const height = 1;
  const bars = builder.level === 'low' ? 0.45 : builder.level === 'medium' ? 0.22 : 0.12;
  builder.box('metal', width, 0.045, 0.045, { y: y + height, z: depth });
  builder.box('metal', width, 0.03, 0.03, { y: y + 0.1, z: depth });
  const count = Math.round(width / bars);
  for (let index = 0; index <= count; index += 1) {
    builder.box('metal', 0.016, height, 0.016, {
      x: -width / 2 + (width * index) / count,
      y: y + height / 2,
      z: depth,
    });
  }
  for (const side of [-1, 1]) {
    builder.box('metal', 0.045, 0.045, depth, {
      x: (side * width) / 2,
      y: y + height,
      z: depth / 2,
    });
    const across = Math.max(2, Math.round(depth / bars));
    for (let index = 1; index < across; index += 1) {
      builder.box('metal', 0.016, height, 0.016, {
        x: (side * width) / 2,
        y: y + height / 2,
        z: (depth * index) / across,
      });
    }
  }
}

/** Where a flat is on its façade: the middle of it from the middle of the building, and its floor. */
export function flatOnFacade(unit: number): { x: number; y: number } {
  const { floor, door } = unitPosition(unit);
  return {
    x: isOnlyFlat(unit) ? 0 : door === 1 ? -FLAT_X : FLAT_X,
    y: GROUND_HEIGHT + (floor - 1) * STOREY_HEIGHT,
  };
}

const isOnlyFlat = (unit: number): boolean => unit === UNITS_PER_BUILDING;

/**
 * The terrace of a flat, the one its player walks on (TASK-086): up to its railing, from the outside of
 * the wall, which is 5 cm thinner than its row of cells.
 */
const BALCONY = {
  width: (TERRACE.maxZ - TERRACE.minZ) * HOME_CELL,
  depth: (TERRACE.maxX - TERRACE.minX) * HOME_CELL + 0.05,
} as const;

/** A balcony and what its flat keeps on it, standing on `y = 0`. */
export function addBalcony<S extends string>(
  builder: FacadeBuilder<S>,
  state: FlatState,
  random: () => number,
): void {
  const { width, depth } = BALCONY;
  builder.box('stone', width + 0.12, 0.16, depth + 0.1, { y: -0.08, z: (depth + 0.1) / 2 });
  // Clay tiles, as the ones the player walks on.
  builder.floorPlane('terracotta', width, depth, { y: 0.001, z: depth / 2 });
  addRailing(builder, width, depth, 0);
  if (state === 'vacant') return;

  // Someone lives here: plants on the railing.
  const pots = builder.level === 'low' ? 2 : 4;
  for (let pot = 0; pot < pots; pot += 1) {
    const x = -width / 2 + 0.6 + ((width - 1.2) * pot) / (pots - 1);
    builder.box('terracotta', 0.62, 0.17, 0.2, { x, y: 0.88, z: depth + 0.14 }, 0.02);
    const leaves = builder.level === 'low' ? 1 : 3;
    for (let leaf = 0; leaf < leaves; leaf += 1) {
      const dx = leaves === 1 ? 0 : (leaf - 1) * 0.19;
      builder.sphere(
        leaf % 2 ? 'leafLight' : 'leaf',
        0.14,
        { x: x + dx, y: 1.03, z: depth + 0.14 },
        [1.2, 0.8, 0.9],
      );
      if (builder.level === 'low') continue;
      const flower = random() < 0.5 ? 'flowerA' : 'flowerB';
      builder.sphere(flower, 0.05, { x: x + dx, y: 1.13, z: depth + 0.2 });
    }
  }
  if (state !== 'own') return;
  // The player's own flat has its awning out, past the balcony above so that the street shows it.
  builder.box('awning', width, 0.03, 2.5, { y: 2.3, z: 1.22, rx: 0.34 });
  builder.box('awning', width, 0.2, 0.02, { y: 1.8, z: 2.39 });
}

function addFlatFront(
  builder: PartBuilder<BuildingSlot>,
  unit: number,
  state: FlatState,
  random: () => number,
): void {
  builder.group(flatOnFacade(unit), () => {
    for (const x of [-WINDOW_OFFSET, WINDOW_OFFSET])
      addFrenchWindow(builder, x, 0.02, state === 'vacant');
    addBalcony(builder, state, random);
  });
}

/** Ground floor: front door in the middle, a shop with its shutter down on each side. */
function groundFloor(builder: PartBuilder<BuildingSlot>): void {
  builder.box('plinth', STREET_BUILDING_WIDTH, GROUND_HEIGHT, 0.16, {
    y: GROUND_HEIGHT / 2,
    z: 0.02,
  });
  builder.box('stone', STREET_BUILDING_WIDTH + 0.16, 0.2, 0.34, {
    y: GROUND_HEIGHT - 0.1,
    z: 0.12,
  });

  // Double front door, glazed over ironwork, two steps inside a stone portal.
  for (const side of [-1, 1]) {
    builder.box('stone', 0.36, 2.9, 0.3, { x: side * 1.18, y: 1.45, z: 0.18 }, 0.02);
    builder.box('wood', 0.98, 2.46, 0.07, { x: side * 0.5, y: 1.25, z: 0.12 }, 0.01);
    builder.box('pane', 0.6, 1.5, 0.02, { x: side * 0.5, y: 1.55, z: 0.16 });
    builder.box('brass', 0.03, 0.5, 0.05, { x: side * 0.1, y: 1.2, z: 0.18 }, 0.01);
    if (builder.level === 'low') continue;
    for (const dx of [-0.2, -0.07, 0.07, 0.2]) {
      builder.box('metal', 0.014, 1.5, 0.014, { x: side * 0.5 + dx, y: 1.55, z: 0.178 });
    }
  }
  builder.box('stone', 2.72, 0.34, 0.34, { y: 3.03, z: 0.2 }, 0.02);
  builder.box('pane', 1.96, 0.3, 0.02, { y: 2.66, z: 0.14 });
  // Intercom with a button per flat, and a lamp over the door.
  builder.box('brass', 0.2, 0.42, 0.03, { x: 1.62, y: 1.45, z: 0.11 }, 0.008);
  if (builder.level !== 'low') {
    for (let unit = 0; unit < UNITS_PER_BUILDING; unit += 1) {
      builder.cylinder(
        'dark',
        0.014,
        0.014,
        0.02,
        { x: 1.67, y: 1.31 + unit * 0.07, z: 0.13, rx: Math.PI / 2 },
        8,
      );
    }
  }
  builder.box('light', 0.5, 0.05, 0.1, { y: 2.84, z: 0.33 });

  for (const side of [-1, 1]) {
    const x = side * 4.7;
    builder.box('dark', 3.7, 2.7, 0.04, { x, y: 1.4, z: 0.09 });
    const ribs = builder.level === 'low' ? 5 : 11;
    for (let rib = 0; rib < ribs; rib += 1) {
      const height = 2.5 / ribs;
      builder.box('shutter', 3.56, height * 0.86, 0.035, {
        x,
        y: 0.12 + height * (rib + 0.5),
        z: 0.12,
      });
    }
    builder.box('metal', 3.9, 0.26, 0.24, { x, y: 2.86, z: 0.18 }, 0.02);
    for (const edge of [-1, 1]) {
      builder.box('stone', 0.24, GROUND_HEIGHT - 0.2, 0.2, {
        x: x + edge * 2.02,
        y: (GROUND_HEIGHT - 0.2) / 2,
        z: 0.14,
      });
    }
  }
}

function roof(builder: PartBuilder<BuildingSlot>): void {
  const top = BUILDING_HEIGHT;
  builder.box('stone', STREET_BUILDING_WIDTH + 0.3, 0.3, 0.5, { y: top + 0.05, z: 0.15 });
  builder.box('stone', STREET_BUILDING_WIDTH + 0.1, 0.12, 0.3, { y: top + 0.98, z: 0.05 });
  const balusters = builder.level === 'low' ? 16 : 40;
  for (let index = 0; index <= balusters; index += 1) {
    const x = -HALF + 0.1 + ((STREET_BUILDING_WIDTH - 0.2) * index) / balusters;
    builder.box('stone', index % 8 === 0 ? 0.24 : 0.09, 0.74, index % 8 === 0 ? 0.24 : 0.09, {
      x,
      y: top + 0.56,
      z: 0.05,
    });
  }
  // Terrace floor, the stairwell, a water tank and a washing line.
  builder.box('terracotta', STREET_BUILDING_WIDTH - 0.3, 0.06, BUILDING_DEPTH - 0.3, {
    y: top + 0.03,
    z: -BUILDING_DEPTH / 2,
  });
  builder.box('facade', 3, 2.3, 2.6, { x: -2.6, y: top + 1.15, z: -5 });
  builder.box('stone', 3.3, 0.14, 2.9, { x: -2.6, y: top + 2.36, z: -5 });
  builder.cylinder('taupe', 0.6, 0.6, 1.2, { x: 4.4, y: top + 0.9, z: -5.6 });
  if (builder.level === 'low') return;
  for (const x of [1, 6.4]) {
    builder.cylinder('metal', 0.03, 0.03, 1.8, { x, y: top + 0.9, z: -2.4 }, 8);
  }
  builder.box('metal', 5.4, 0.012, 0.012, { x: 3.7, y: top + 1.75, z: -2.4 });
  (['ceramic', 'cloth2', 'ceramic', 'cloth4'] as const).forEach((slot, index) => {
    builder.box(slot, 0.85, 0.95, 0.015, { x: 1.9 + index * 1.15, y: top + 1.27, z: -2.4 });
  });
}

/** `flats` holds one state per flat, in unit order. The caller owns disposal. */
export function buildApartmentBuilding(
  flats: readonly FlatState[],
  detail: DetailLevel,
  seed = 1,
): BuildingGeometries {
  const builder = new PartBuilder<BuildingSlot>(detail);
  const random = seededRandom(seed * 7919);
  builder.box('facade', STREET_BUILDING_WIDTH, BUILDING_HEIGHT, BUILDING_DEPTH, {
    y: BUILDING_HEIGHT / 2,
    z: -BUILDING_DEPTH / 2,
  });
  // Stone quoins at the corners and a thin course under each storey.
  for (const side of [-1, 1]) {
    builder.box('stone', 0.34, STOREY_HEIGHT * STOREYS, 0.1, {
      x: side * (HALF - 0.17),
      y: GROUND_HEIGHT + (STOREY_HEIGHT * STOREYS) / 2,
      z: 0.05,
    });
  }
  for (let storey = 1; storey < STOREYS; storey += 1) {
    builder.box('stone', STREET_BUILDING_WIDTH, 0.12, 0.08, {
      y: GROUND_HEIGHT + storey * STOREY_HEIGHT,
      z: 0.04,
    });
  }
  groundFloor(builder);
  roof(builder);
  flats.forEach((state, index) => addFlatFront(builder, index + 1, state, random));
  // The third floor has one flat; two plain windows of the stairs complete the front.
  for (const side of [-1, 1]) {
    addFrenchWindow(builder, side * 5.6, GROUND_HEIGHT + 2 * STOREY_HEIGHT + 0.3, false);
  }
  return builder.build();
}
