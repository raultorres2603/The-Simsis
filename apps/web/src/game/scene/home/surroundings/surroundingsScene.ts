import {
  HOUSE_BOUNDS,
  STARTER_HOME_ITEMS,
  STARTER_STRUCTURE,
  STREET_BOUNDS,
  STREET_FIXTURES,
  STREET_PARKED_CARS,
  STREET_ROAD,
  STREET_SEATING,
  homePlan,
} from '@the-simsis/game-config';
import * as THREE from 'three';
import { buildFixtureGeometry, localFixtureShape } from '../../mall/fixtureGeometry';
import { buildSeatingGeometry } from '../../mall/furnitureGeometry';
import { PartBuilder, seededRandom, type MallSlot, type Placement } from '../../mall/geometryKit';
import { createMallMaterials } from '../../mall/mallMaterials';
import { SUN_POSITION } from '../../sunlight';
import { HomePalette } from '../HomeFurniture';
import {
  FACADE_COLOURS,
  GROUND_HEIGHT,
  STOREY_HEIGHT,
  addBalcony,
  addFrenchWindow,
  addRailing,
  type BuildingSlot,
  type FacadeSlot,
} from '../apartmentBuilding';
import { PieceLibrary, type HomeSlot } from '../homeGeometry';
import { HALF_DEPTH, OUTER_WALL, type StoreyPart, type SurroundingsPlan } from './surroundingsPlan';

/**
 * The surroundings of a flat as a scene of its own (TASK-078), in the frame of the flat. It is drawn
 * once and blurred, so everything has the simplest shapes and materials of the Low tier.
 */

type GroundSlot = 'road' | 'pavement' | 'grass' | 'line' | 'yard';
type Slot = BuildingSlot | GroundSlot;
type Builder = PartBuilder<Slot>;

const COLOURS: Readonly<Record<FacadeSlot | GroundSlot, string>> = {
  facade: '#d9a765',
  plinth: '#b9ae9b',
  pane: '#7fa3b3',
  ...FACADE_COLOURS,
  road: '#5d5a58',
  pavement: '#b8b2a6',
  grass: '#4d6a35',
  line: '#e6e1d4',
  yard: '#6f5348',
};

/** Height the walls of the storey are cut at, as the inner walls of the flat are. */
const CUT = 0.95;
/** The slab under the storey, just below the one of the flat of the player. */
const SLAB_TOP = -0.32;
/** Across the courtyard there is another row of buildings. */
const COURTYARD_DEPTH = 12;
const FAR_ROW_X = HALF_DEPTH * 2 + COURTYARD_DEPTH;
/** How far the ground goes on along the street. */
const LENGTH = 110;
/** Everything but the street is in this shadow. */
const SHADE = { colour: '#0a0e1a', opacity: 0.7 } as const;

/** Near enough the colours of the parked cars. */
const CAR_SLOTS = ['red', 'ceramic', 'cloth2', 'dark'] as const satisfies readonly Slot[];

const middle = ({ minZ, maxZ }: StoreyPart): number => (minZ + maxZ) / 2;
const width = ({ minZ, maxZ }: StoreyPart): number => maxZ - minZ;
const isBuilt = ({ kind }: StoreyPart): boolean => kind !== 'passage';

/** Turns a façade, which looks to +z, towards the street or the courtyard. */
const TO_STREET = -Math.PI / 2;
const TO_COURTYARD = Math.PI / 2;

/** A ready-made piece of the game, moved to its place. */
function addPiece(
  builder: Builder,
  slots: Partial<Record<Slot, THREE.BufferGeometry>>,
  at: Placement,
): void {
  builder.group(at, () => {
    for (const [slot, geometry] of Object.entries(slots)) {
      if (slot !== 'glass') builder.add(slot as Slot, geometry);
    }
  });
}

/** The street map as it is, seen from the flat: its façade line is the west wall. */
function addStreet(builder: Builder, { drop, streetX }: SurroundingsPlan): void {
  const at = { x: STREET_BOUNDS.minZ - HALF_DEPTH, y: -drop, z: -streetX, ry: TO_STREET };
  builder.group(at, () => {
    const strip = (slot: Slot, from: number, to: number, y: number) =>
      builder.floorPlane(slot, LENGTH, to - from, { x: streetX, y, z: (from + to) / 2 });
    const { minZ: front, maxZ: hedge } = STREET_BOUNDS;
    strip('pavement', front - 10, STREET_ROAD.minZ, 0);
    strip('road', STREET_ROAD.minZ, STREET_ROAD.maxZ, -0.05);
    strip('pavement', STREET_ROAD.maxZ, hedge, 0);
    strip('grass', hedge, hedge + 60, -0.05);
    builder.box('leaf', LENGTH, 0.9, 0.5, { x: streetX, y: 0.45, z: hedge + 0.35 });
    const lane = (STREET_ROAD.minZ + STREET_ROAD.maxZ) / 2 - 0.7;
    for (let x = -50; x <= 50; x += 4) {
      if (Math.abs(x) > 3) builder.floorPlane('line', 1.7, 0.14, { x, y: -0.04, z: lane });
    }
    for (let stripe = 0; stripe < 7; stripe += 1) {
      const z = STREET_ROAD.minZ + 0.6 + stripe * 0.8;
      builder.floorPlane('line', 3, 0.42, { y: -0.04, z });
    }
    for (const item of STREET_FIXTURES) {
      const { x, z } = item.position;
      addPiece(builder, buildFixtureGeometry(localFixtureShape(item), 'low'), {
        x,
        z,
        ry: item.rotation ?? 0,
      });
    }
    for (const { kind, position, rotation } of STREET_SEATING) {
      addPiece(builder, buildSeatingGeometry(kind, 'low'), { ...position, ry: rotation });
    }
    STREET_PARKED_CARS.forEach(({ x, z }, index) => {
      builder.box(CAR_SLOTS[index % CAR_SLOTS.length]!, 3.5, 0.6, 1.6, { x, y: 0.5, z });
      builder.box('pane', 1.9, 0.5, 1.4, { x: x - 0.1, y: 1.02, z });
    });
  });
}

/** The storeys below the one of the player, seen from the courtyard: windows and galleries. */
function addRearFacade(builder: Builder, part: StoreyPart, drop: number): void {
  const at = { x: HALF_DEPTH, y: -drop, z: middle(part), ry: TO_COURTYARD };
  builder.group(at, () => {
    for (let y = 0; y < drop - 1; y += y === 0 ? GROUND_HEIGHT : STOREY_HEIGHT) {
      if (part.kind === 'core') {
        builder.box('pane', 0.9, 1.3, 0.06, { y: y + 1.6, z: 0.03 });
        continue;
      }
      for (const x of [-1.7, 1.7]) addFrenchWindow(builder, x, y + 0.05, false);
      if (y === 0) continue;
      builder.group({ y }, () => {
        builder.box('stone', 5.6, 0.16, 1.2, { y: -0.08, z: 0.6 });
        addRailing(builder, 5.4, 1.1, 0);
      });
      // The washing is hung over the courtyard.
      (['ceramic', 'cloth2', 'ceramic', 'cloth4'] as const).forEach((slot, index) => {
        builder.box(slot, 0.6, 0.7, 0.02, { x: -1.2 + index * 0.8, y: y + 0.55, z: 1.3 });
      });
    }
  });
}

/** Yards of the ground floor flats, with a wall between them, plants and a tree. */
function addCourtyard(builder: Builder, { drop, parts }: SurroundingsPlan): void {
  const centre = HALF_DEPTH + COURTYARD_DEPTH / 2;
  builder.floorPlane('yard', COURTYARD_DEPTH, LENGTH, { x: centre, y: -drop });
  for (const part of parts.filter(isBuilt)) {
    builder.box('plaster', COURTYARD_DEPTH, 1.8, 0.16, {
      x: centre,
      y: 0.9 - drop,
      z: part.minZ,
    });
    if (part.kind !== 'flat') continue;
    builder.group({ x: centre + 1, y: -drop, z: middle(part) }, () => {
      builder.cylinder('woodDark', 0.14, 0.2, 2.4, { y: 1.2 });
      builder.sphere('leaf', 1.3, { y: 3 }, [1, 0.8, 1]);
      builder.sphere('leafLight', 0.8, { x: 0.7, y: 3.5, z: 0.4 });
      for (const z of [-2.3, 2.3]) {
        builder.box('stone', 2.4, 0.5, 0.7, { y: 0.25, z });
        builder.sphere('leaf', 0.5, { y: 0.7, z }, [2, 0.8, 0.7]);
      }
    });
  }
}

/** The rooms of a flat, cut like the ones of the player. Its furniture is in `addNeighbours`. */
function addFlatWalls(builder: Builder): void {
  const { minX, maxX, minZ, maxZ } = HOUSE_BOUNDS;
  const wall = (fromX: number, toX: number, fromZ: number, toZ: number) =>
    builder.box('plaster', toX - fromX, CUT - SLAB_TOP, toZ - fromZ, {
      x: (fromX + toX) / 2,
      y: (CUT + SLAB_TOP) / 2,
      z: (fromZ + toZ) / 2,
    });
  builder.box('wood', maxX - minX, 0.3, maxZ - minZ, { y: -0.16 });
  wall(minX - OUTER_WALL, minX, minZ - OUTER_WALL, maxZ + OUTER_WALL);
  wall(maxX, maxX + OUTER_WALL, minZ - OUTER_WALL, maxZ + OUTER_WALL);
  wall(minX, maxX, minZ - OUTER_WALL, minZ);
  wall(minX, maxX, maxZ, maxZ + OUTER_WALL);
  for (const inner of homePlan(STARTER_STRUCTURE).walls) {
    wall(inner.minX, inner.maxX, inner.minZ, inner.maxZ);
  }
}

/** The landing, the lift and the stairs, which go up to the next floor and down to the street. */
function addCore(builder: Builder, part: StoreyPart): void {
  const steps = 9;
  builder.group({ z: middle(part) }, () => {
    builder.box('taupe', HALF_DEPTH * 2, 0.3, width(part), { y: -0.16 });
    for (const x of [-HALF_DEPTH, HALF_DEPTH]) {
      builder.box('plaster', OUTER_WALL, CUT, width(part), { x, y: CUT / 2 });
    }
    // The lift, cut open like the rest.
    builder.box('metal', 1.7, CUT, 1.7, { x: 1.6, y: CUT / 2, z: -1.2 });
    builder.box('light', 1.3, 0.04, 1.3, { x: 1.6, y: CUT + 0.02, z: -1.2 });
    for (let step = 0; step < steps; step += 1) {
      const rise = 0.17 * (step + 1);
      builder.box('stone', 0.32, rise, 1.2, { x: -0.6 - step * 0.32, y: rise / 2, z: -1.5 });
      builder.box('dark', 0.3, 0.03, 1.1, { x: -0.6 - step * 0.32, y: 0.01, z: -0.1 });
    }
    builder.box('rug', 0.8, 0.02, 0.5, { x: 3.8, y: 0.02, z: 1.7 });
  });
}

/** The body of the buildings up to the slab, the storey on top of it, and the row at the back. */
function addBuildings(builder: Builder, { drop, parts }: SurroundingsPlan): void {
  const random = seededRandom(78);
  const height = drop + SLAB_TOP;
  for (const part of parts.filter(isBuilt)) {
    for (const x of [0, FAR_ROW_X]) {
      builder.box('facade', HALF_DEPTH * 2, height, width(part), {
        x,
        y: SLAB_TOP - height / 2,
        z: middle(part),
      });
    }
    addRearFacade(builder, part, drop);
    if (part.kind === 'core') {
      addCore(builder, part);
      const slab = { x: FAR_ROW_X, y: -0.16, z: middle(part) };
      builder.box('taupe', HALF_DEPTH * 2, 0.3, width(part), slab);
    }
    if (part.kind === 'flat') {
      if (part.state !== 'own') builder.group({ z: middle(part) }, () => addFlatWalls(builder));
      builder.group({ x: FAR_ROW_X, z: middle(part), ry: Math.PI }, () => addFlatWalls(builder));
    }
    if (part.balcony > 0 && part.state && part.state !== 'own') {
      const { balcony, state } = part;
      builder.group({ x: -HALF_DEPTH, z: middle(part), ry: TO_STREET }, () =>
        addBalcony(builder, balcony, state, random),
      );
    }
  }
}

function lights(): THREE.Light[] {
  const sun = new THREE.DirectionalLight('#fff2d8', 2.2);
  sun.position.set(...SUN_POSITION);
  const fill = new THREE.DirectionalLight('#bcdcff', 0.4);
  fill.position.set(-12, 10, -10);
  return [new THREE.HemisphereLight('#e8f0ff', '#7d7466', 1.1), sun, fill];
}

export interface SurroundingsScene {
  readonly scene: THREE.Scene;
  dispose(): void;
}

/** Colour where there is nothing drawn, and of the page around the picture. */
export const SURROUNDINGS_COLOUR = '#10141f';

export function buildSurroundings(plan: SurroundingsPlan): SurroundingsScene {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(SURROUNDINGS_COLOUR);
  scene.add(...lights());

  const base = createMallMaterials({ quality: 'basic', anisotropy: 1 });
  const own = new Map<string, THREE.Material>(
    Object.entries(COLOURS).map(([slot, color]) => [
      slot,
      new THREE.MeshLambertMaterial({ color }),
    ]),
  );

  const builder: Builder = new PartBuilder<Slot>('low');
  addStreet(builder, plan);
  addCourtyard(builder, plan);
  addBuildings(builder, plan);
  const geometries = builder.build();
  for (const [slot, geometry] of Object.entries(geometries)) {
    scene.add(new THREE.Mesh(geometry, own.get(slot) ?? base.slots[slot as MallSlot]));
  }

  // The same furniture for every flat somebody lives in: one geometry, drawn in several places.
  const library = new PieceLibrary('low');
  const palette = new HomePalette(base);
  const furniture = library.merge(STARTER_HOME_ITEMS);
  for (const part of plan.parts.filter(({ state }) => state === 'occupied')) {
    for (const [slot, geometry] of Object.entries(furniture)) {
      const mesh = new THREE.Mesh(geometry, palette.get(slot as HomeSlot));
      mesh.position.z = middle(part);
      scene.add(mesh);
    }
  }

  const shade = new THREE.Mesh(
    new THREE.PlaneGeometry(LENGTH, LENGTH).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({
      color: SHADE.colour,
      transparent: true,
      opacity: SHADE.opacity,
      depthTest: false,
      depthWrite: false,
    }),
  );
  shade.position.x = LENGTH / 2 - HALF_DEPTH;
  shade.renderOrder = 1;
  scene.add(shade);

  return {
    scene,
    dispose() {
      for (const geometry of [...Object.values(geometries), ...Object.values(furniture)]) {
        geometry?.dispose();
      }
      for (const material of own.values()) material.dispose();
      shade.geometry.dispose();
      shade.material.dispose();
      palette.dispose();
      library.dispose();
      base.dispose();
    },
  };
}
