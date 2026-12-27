import { getDrink, getFood, getRecipe, type FoodDefinition } from '@the-simsis/game-config';
import * as THREE from 'three';
import {
  crockery as ceramic,
  cutlerySteel as steel,
  foodMaterial as surface,
  merged,
  painted,
} from './foodPaint';
import { buildHeldDrink } from './heldDrinkMesh';
import { HOME_PLATE, homePlateGeometry, servingStages } from './homeDishes';

/**
 * What is eaten and shrinks bite by bite (TASK-070): café items and home dishes (TASK-087), procedural and built in metres. Geometry is
 * built once per item and stage and shared by every character; showing the next bite only swaps a
 * geometry, so nothing is allocated per frame.
 *
 * Bread runs along local Z with the bitten end at +Z. Bowls, plates and cups stand on y = 0.
 */
export interface MealItemVisual {
  readonly object: THREE.Group;
  readonly shape: 'cup' | 'bread' | 'bowl';
  /** Half width at the grip. */
  readonly radius: number;
  /** Full height of a cup or bowl, full length of bread. */
  readonly size: number;
  setTaken(taken: number): void;
}

const CRUMB = new THREE.Color('#f3e2bd');

interface BreadShape {
  readonly length: number;
  readonly radius: number;
  /** Half width and half height at `u` in 0..1 along the bread, as factors of `radius`. */
  readonly profile: (u: number) => readonly [number, number];
  /** Sideways bend at `u`. */
  readonly bend: (u: number) => number;
  readonly crust: THREE.Color;
  readonly belly: THREE.Color;
}

const RINGS = 22;
const SEGMENTS = 14;

/** A loaf from `u0` (kept end) to `u1` (bitten end); a bite leaves a hollow, pale crumb face. */
function loafGeometry(shape: BreadShape, u1: number): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const color = new THREE.Color();
  const point = (u: number, angle: number, shrink: number, dz: number): void => {
    const [w, h] = shape.profile(u);
    positions.push(
      shape.bend(u) + Math.cos(angle) * shape.radius * w * shrink,
      Math.sin(angle) * shape.radius * h * shrink,
      (u - 0.5) * shape.length + dz,
    );
  };
  for (let ring = 0; ring <= RINGS; ring += 1) {
    const u = (ring / RINGS) * u1;
    for (let segment = 0; segment < SEGMENTS; segment += 1) {
      const angle = (segment / SEGMENTS) * Math.PI * 2;
      point(u, angle, 1, 0);
      // Darker baked ridges on top, paler underneath.
      color.copy(shape.belly).lerp(shape.crust, 0.5 + 0.5 * Math.sin(angle));
      color.multiplyScalar(0.9 + 0.12 * Math.sin(u * 42));
      colors.push(color.r, color.g, color.b);
    }
  }
  for (let ring = 0; ring < RINGS; ring += 1) {
    for (let segment = 0; segment < SEGMENTS; segment += 1) {
      const next = (segment + 1) % SEGMENTS;
      const a = ring * SEGMENTS + segment;
      const b = ring * SEGMENTS + next;
      indices.push(a, b, a + SEGMENTS, b, b + SEGMENTS, a + SEGMENTS);
    }
  }
  // Both ends: a rim, a middle ring pushed inwards on the bitten side, and a centre.
  for (const end of [0, 1] as const) {
    const u = end * u1;
    const bitten = end === 1 && u1 < 1;
    const start = positions.length / 3;
    const face = bitten ? CRUMB : shape.belly;
    for (const [shrink, dz] of [
      [1, 0],
      [0.6, bitten ? -0.012 : 0],
    ] as const) {
      for (let segment = 0; segment < SEGMENTS; segment += 1) {
        point(u, (segment / SEGMENTS) * Math.PI * 2, shrink, dz);
        colors.push(face.r, face.g, face.b);
      }
    }
    point(u, 0, 0, bitten ? -0.016 : 0);
    colors.push(face.r, face.g, face.b);
    const centre = start + SEGMENTS * 2;
    for (let segment = 0; segment < SEGMENTS; segment += 1) {
      const next = (segment + 1) % SEGMENTS;
      const [a, b] = end === 1 ? [segment, next] : [next, segment];
      const inner = SEGMENTS;
      indices.push(start + a, start + b, start + inner + a);
      indices.push(start + b, start + inner + b, start + inner + a);
      indices.push(start + inner + a, start + inner + b, centre);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

const roundedEnds = (u: number, sharpness: number): number =>
  Math.pow(Math.max(0, 1 - Math.pow(Math.abs(u * 2 - 1), sharpness)), 0.5);

function breadShape(food: FoodDefinition): BreadShape {
  if (food.shape === 'croissant') {
    return {
      length: 0.15,
      radius: 0.034,
      profile: (u) => {
        const body = 0.22 + 0.78 * Math.sin(Math.PI * u);
        const ridge = 1 + 0.07 * Math.cos(u * Math.PI * 14);
        return [body * ridge, body * ridge * 0.85];
      },
      bend: (u) => 0.03 * (1 - Math.pow(u * 2 - 1, 2)) - 0.015,
      crust: new THREE.Color(food.color).multiplyScalar(0.8),
      belly: new THREE.Color(food.accent),
    };
  }
  return {
    length: 0.2,
    radius: 0.036,
    profile: (u) => {
      const body = 0.3 + 0.7 * roundedEnds(u, 6);
      return [body, body * 0.82];
    },
    bend: () => 0,
    crust: new THREE.Color('#b9772f'),
    belly: new THREE.Color(food.color),
  };
}

const breadStages = new Map<string, readonly THREE.BufferGeometry[]>();

function getBreadStages(food: FoodDefinition): readonly THREE.BufferGeometry[] {
  let stages = breadStages.get(food.id);
  if (!stages) {
    const shape = breadShape(food);
    stages = Array.from({ length: food.portions }, (_, taken) => {
      const end = 1 - taken / food.portions;
      const loaf = loafGeometry(shape, end);
      if (food.shape !== 'sandwich') return loaf;
      // Ham and lettuce show as thin wavy slabs between the two halves of the baguette.
      const length = shape.length * end;
      const z = -shape.length / 2 + length / 2;
      const slab = (width: number, height: number, y: number, color: string) =>
        painted(
          new THREE.BoxGeometry(width, height, Math.max(0.01, length - 0.012)).translate(0, y, z),
          color,
        );
      return merged([
        loaf,
        slab(0.08, 0.005, 0.003, food.accent),
        slab(0.077, 0.006, -0.003, '#d98a86'),
      ]);
    });
    breadStages.set(food.id, stages);
  }
  return stages;
}

const BOWL_RADIUS = 0.085;
const BOWL_HEIGHT = 0.058;
const bowlGeometry = new THREE.LatheGeometry(
  [
    [0, 0.004],
    [0.036, 0.004],
    [0.038, 0],
    [0.044, 0.004],
    [0.068, 0.022],
    [BOWL_RADIUS, BOWL_HEIGHT],
    [BOWL_RADIUS - 0.004, BOWL_HEIGHT],
    [0.064, 0.024],
    [0.04, 0.008],
    [0, 0.008],
  ].map(([x, y]) => new THREE.Vector2(x, y)),
  28,
);

let saladStages: readonly THREE.BufferGeometry[] | null = null;

/** What is left of the salad after each bite, as one mesh; it empties from the top. */
function getSaladStages(food: FoodDefinition): readonly THREE.BufferGeometry[] {
  if (saladStages) return saladStages;
  const palette = [food.accent, '#86b84f', '#3f7d33', '#d8452f', '#f0ead2'];
  const total = food.portions * 5;
  const portions = Array.from({ length: food.portions }, (_, portion) =>
    merged(
      Array.from({ length: 5 }, (_unused, piece) => {
        const order = portion * 5 + piece;
        // Golden-angle spiral; later pieces lie deeper, so the first bites come off the top.
        const depth = order / total;
        const angle = order * 2.4;
        const spread =
          (BOWL_RADIUS - 0.026) * (1 - depth * 0.45) * Math.sqrt(((order * 7) % total) / total);
        const leaf =
          piece < 3
            ? new THREE.IcosahedronGeometry(0.021, 1).scale(1, 0.3, 0.72)
            : new THREE.SphereGeometry(0.0115, 10, 8);
        return painted(
          leaf
            .rotateX(Math.sin(order * 1.7) * 0.7)
            .rotateY(angle)
            .translate(
              Math.cos(angle) * spread,
              BOWL_HEIGHT + 0.012 - depth * 0.032 - (spread / BOWL_RADIUS) * 0.008,
              Math.sin(angle) * spread,
            ),
          palette[piece < 3 ? piece : piece === 3 ? 3 : 4]!,
        );
      }),
    ),
  );
  saladStages = portions.map((_, taken) =>
    merged(portions.slice(taken).map((geometry) => geometry.clone())),
  );
  for (const geometry of portions) geometry.dispose();
  return saladStages;
}

/** A serving of a home dish (TASK-087): on its plate, or a baguette for the hand. */
function buildServing(recipeId: string): MealItemVisual | null {
  const recipe = getRecipe(recipeId);
  if (!recipe) return null;
  const isDished = recipe.servedOn === 'plate';
  const object = new THREE.Group();
  object.name = `serving-${recipeId}`;
  if (isDished) object.add(new THREE.Mesh(homePlateGeometry(), ceramic));
  const stages = servingStages(recipeId);
  const food = new THREE.Mesh(stages[0], surface);
  if (isDished) food.position.y = HOME_PLATE.surface;
  object.add(food);
  return {
    object,
    shape: isDished ? 'bowl' : 'bread',
    radius: isDished ? HOME_PLATE.radius : 0.036,
    size: isDished ? HOME_PLATE.height : 0.22,
    // The last stage is what stays on the plate: crumbs, sauce or a bone.
    setTaken: (taken) => {
      food.visible = isDished || taken < stages.length - 1;
      food.geometry = stages[Math.min(taken, stages.length - 1)]!;
    },
  };
}

/** Null for an unknown item id, so callers can skip attaching. */
export function buildMealItem(itemId: string): MealItemVisual | null {
  const drink = getDrink(itemId);
  if (drink) {
    const built = buildHeldDrink(drink.id);
    return built && { ...built, shape: 'cup' };
  }
  const food = getFood(itemId);
  if (!food) return buildServing(itemId);
  const object = new THREE.Group();
  object.name = `held-food-${food.id}`;

  if (food.shape === 'bowl') {
    object.add(new THREE.Mesh(bowlGeometry, ceramic));
    const stages = getSaladStages(food);
    const salad = new THREE.Mesh(stages[0], surface);
    object.add(salad);
    return {
      object,
      shape: 'bowl',
      radius: BOWL_RADIUS,
      size: BOWL_HEIGHT,
      setTaken: (taken) => {
        salad.visible = taken < stages.length;
        salad.geometry = stages[Math.min(taken, stages.length - 1)]!;
      },
    };
  }

  const stages = getBreadStages(food);
  const mesh = new THREE.Mesh(stages[0], surface);
  object.add(mesh);
  const { radius, length } = breadShape(food);
  return {
    object,
    shape: 'bread',
    radius,
    size: length,
    setTaken: (taken) => {
      mesh.visible = taken < stages.length;
      mesh.geometry = stages[Math.min(taken, stages.length - 1)]!;
    },
  };
}

const plateGeometry = new THREE.LatheGeometry(
  [
    [0, 0.004],
    [0.06, 0.004],
    [0.064, 0],
    [0.074, 0.004],
    [0.115, 0.015],
    [0.114, 0.018],
    [0.074, 0.008],
    [0, 0.008],
  ].map(([x, y]) => new THREE.Vector2(x, y)),
  32,
);
/** Height of the eating surface of a plate above the table. */
export const PLATE_SURFACE_Y = 0.008;

export function buildPlate(): THREE.Mesh {
  return new THREE.Mesh(plateGeometry, ceramic);
}

/** Length of a fork or knife; the handle end is the origin and the tip points to +Z. */
export const CUTLERY_LENGTH = 0.19;

let forkGeometry: THREE.BufferGeometry | null = null;
let knifeGeometry: THREE.BufferGeometry | null = null;

export function buildFork(): THREE.Group {
  forkGeometry ??= merged([
    new THREE.BoxGeometry(0.009, 0.003, 0.125).translate(0, 0, 0.0625),
    new THREE.BoxGeometry(0.023, 0.003, 0.02).translate(0, 0, 0.134),
    ...[-0.0095, -0.0032, 0.0032, 0.0095].map((x) =>
      new THREE.BoxGeometry(0.0032, 0.0025, 0.048).translate(x, 0, 0.166),
    ),
  ]);
  const group = new THREE.Group();
  group.name = 'meal-fork';
  group.add(new THREE.Mesh(forkGeometry, steel));
  return group;
}

export function buildKnife(): THREE.Group {
  knifeGeometry ??= merged([
    new THREE.BoxGeometry(0.011, 0.005, 0.095).translate(0, 0, 0.0475),
    new THREE.BoxGeometry(0.0025, 0.018, 0.095).translate(0, 0, 0.1425),
  ]);
  const group = new THREE.Group();
  group.name = 'meal-knife';
  group.add(new THREE.Mesh(knifeGeometry, steel));
  return group;
}

const morselGeometry = new THREE.IcosahedronGeometry(0.013, 1);
const morselMaterials = {
  salad: new THREE.MeshStandardMaterial({ color: '#5c9e3f', roughness: 0.8 }),
  bread: new THREE.MeshStandardMaterial({ color: '#d9a55c', roughness: 0.8 }),
};

/** The mouthful on the fork, in the colour of the dish. */
export function buildMorsel(itemId: string): THREE.Mesh {
  const isGreen = getFood(itemId)?.shape === 'bowl' || itemId === 'garden-salad';
  const material = isGreen ? morselMaterials.salad : morselMaterials.bread;
  const mesh = new THREE.Mesh(morselGeometry, material);
  mesh.position.z = CUTLERY_LENGTH - 0.014;
  return mesh;
}
