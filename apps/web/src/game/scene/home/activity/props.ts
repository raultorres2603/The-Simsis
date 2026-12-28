import type { RecipeId } from '@the-simsis/game-config';
import * as THREE from 'three';
import { crockery, foodMaterial, painted, merged } from '../../../cosmetics/foodPaint';
import {
  HOME_PLATE,
  VESSEL_FLOOR,
  dishParts,
  dishVessel,
  homePlateGeometry,
  panFood,
  radiusAt,
  servingStages,
  vesselOf,
  type Ingredient,
  type Vessel,
} from '../../../cosmetics/homeDishes';
import type { DetailLevel } from '../../../settings/GraphicsConfig';
import { PartBuilder, disposeSlots, type SlotGeometries } from '../../mall/geometryKit';
import type { MallSlot } from '../../mall/geometryKit';
import type { HomePalette } from '../HomeFurniture';

/** What is taken in the hands in a kitchen (TASK-087): dishes, pans, tools and what is cut. */

/** What the colours of raw food are multiplied by: it takes the browning off, which is little blue. */
const RAW = new THREE.Color(1.5, 3, 7);
const DONE = new THREE.Color(1, 1, 1);

function mesh(geometry: THREE.BufferGeometry, material: THREE.Material): THREE.Mesh {
  const result = new THREE.Mesh(geometry, material);
  result.castShadow = true;
  result.receiveShadow = true;
  return result;
}

const VESSEL_SLOTS: Readonly<Record<Vessel, MallSlot | null>> = {
  board: 'wood',
  bowl: null,
  platter: null,
  tray: null,
  disc: 'metal',
};

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));

/** How a dish is at a moment. */
export interface DishState {
  /** Servings left. */
  readonly servings: number;
  /** What goes in whole, and what is cut or poured, from 0 to 1. */
  readonly main: number;
  readonly cut: number;
  /** From raw to done. */
  readonly cooked: number;
}

/** A dish in its vessel, that can be filled, cooked and served. */
export class DishModel {
  readonly object = new THREE.Group();
  /** Where the food begins, over the bottom of the vessel. */
  readonly floor: number;
  private readonly food: THREE.MeshStandardMaterial;
  private readonly servings: readonly { main: THREE.Mesh | null; cut: THREE.Mesh | null }[];

  constructor(recipeId: RecipeId, count: number, palette: HomePalette) {
    const vessel = vesselOf(recipeId);
    const slot = VESSEL_SLOTS[vessel];
    this.floor = VESSEL_FLOOR[vessel];
    this.food = foodMaterial.clone();
    const body = mesh(dishVessel(recipeId, count), slot ? palette.get(slot) : crockery);
    this.object.add(body);
    const part = (geometry: THREE.BufferGeometry | null): THREE.Mesh | null => {
      if (!geometry) return null;
      const result = mesh(geometry, this.food);
      result.position.y = this.floor;
      this.object.add(result);
      return result;
    };
    this.servings = dishParts(recipeId, count).map(({ main, cut }) => ({
      main: part(main),
      cut: part(cut),
    }));
  }

  show({ servings, main, cut, cooked }: DishState): void {
    this.food.color.lerpColors(RAW, DONE, clamp01(cooked));
    const count = this.servings.length;
    this.servings.forEach((serving, index) => {
      const isLeft = index < servings;
      for (const [object, amount] of [
        [serving.main, main],
        [serving.cut, cut],
      ] as const) {
        if (!object) continue;
        // One serving after the other, and each one grows from the bottom.
        const share = clamp01(amount * count - index);
        object.visible = isLeft && share > 0;
        object.scale.y = Math.max(0.05, share);
      }
    });
  }

  dispose(): void {
    this.food.dispose();
  }
}

/** Something to eat from: the plate, what is on it, and the dirt. */
export class PlateModel {
  readonly object = new THREE.Group();
  private readonly food: THREE.Mesh;
  private readonly dirt: THREE.Mesh;

  constructor(recipeId: RecipeId) {
    const stages = servingStages(recipeId);
    this.food = mesh(stages[0]!, foodMaterial);
    this.dirt = mesh(stages.at(-1)!, foodMaterial);
    for (const object of [this.food, this.dirt]) object.position.y = HOME_PLATE.surface;
    this.object.add(mesh(homePlateGeometry(), crockery), this.food, this.dirt);
  }

  show({ food = 0, dirt = 0 }: { readonly food?: number; readonly dirt?: number }): void {
    this.food.visible = food > 0;
    this.food.scale.set(0.6 + food * 0.4, Math.max(0.05, food), 0.6 + food * 0.4);
    this.dirt.visible = dirt > 0;
    this.dirt.scale.set(Math.max(0.05, dirt), 1, Math.max(0.05, dirt));
  }
}

/** A serving that is taken in the hand, along the way the body looks. */
export class PortionModel {
  readonly object: THREE.Mesh;

  constructor(recipeId: RecipeId) {
    this.object = mesh(servingStages(recipeId)[0]!, foodMaterial);
  }
}

/** The clean plates in their cabinet. */
export class PlatePile {
  readonly object = new THREE.Group();
  static readonly gap = 0.011;

  constructor(most: number) {
    for (let index = 0; index < most; index += 1) {
      const plate = mesh(homePlateGeometry(), crockery);
      plate.position.y = index * PlatePile.gap;
      this.object.add(plate);
    }
  }

  show(count: number): void {
    this.object.children.forEach((plate, index) => (plate.visible = index < count));
  }
}

const SLICES = 9;
/** Share of the sweep in which the slices are brought together, and in which they are in the air. */
const GATHERED = 0.3;
const OVER_DISH = 0.88;

const smooth01 = (value: number): number => {
  const t = clamp01(value);
  return t * t * (3 - 2 * t);
};

/** Where a handful of slices is on its way from the board to over the dish, and down into it. */
export function carriedSlices(
  board: THREE.Vector3,
  over: THREE.Vector3,
  swept: number,
): THREE.Vector3 {
  const way = smooth01((swept - GATHERED) / (OVER_DISH - GATHERED));
  const at = board.clone().lerp(over, way);
  at.y += Math.sin(way * Math.PI) * 0.05 - smooth01((swept - OVER_DISH) / (1 - OVER_DISH)) * 0.04;
  return at;
}

/** An ingredient that is cut slice by slice, from its right end. It lies along x, on y = 0. */
export class SlicedIngredient {
  readonly object = new THREE.Group();
  readonly length: number;
  readonly radius: number;
  private readonly slices: THREE.Mesh[] = [];

  constructor(ingredient: Ingredient) {
    this.length = ingredient.length;
    this.radius = ingredient.radius;
    const thick = ingredient.length / SLICES;
    for (let index = 0; index < SLICES; index += 1) {
      const [left, right] = [index, index + 1].map((edge) => radiusAt(ingredient, edge / SLICES));
      const skin = new THREE.CylinderGeometry(right, left, thick * 0.985, 16, 1, true);
      const caps = [
        { radius: right!, at: thick * 0.4925, turn: -Math.PI / 2 },
        { radius: left!, at: -thick * 0.4925, turn: Math.PI / 2 },
      ].map(({ radius, at, turn }) =>
        painted(
          new THREE.CircleGeometry(radius, 16).rotateX(turn).translate(0, at, 0),
          ingredient.flesh,
        ),
      );
      // The axis of the cylinder goes along x, its top to the right.
      const geometry = merged([painted(skin, ingredient.skin), ...caps]).rotateZ(-Math.PI / 2);
      const slice = mesh(geometry, foodMaterial);
      this.slices.push(slice);
      this.object.add(slice);
    }
  }

  /** Where the knife goes in when `cut` slices are done, from the middle. */
  edge(cut: number): number {
    return this.length / 2 - (this.length * cut) / SLICES;
  }

  /**
   * `cut` from 0 to 1. `swept` gathers the slices and takes them to `target`, a point in the frame of this
   * object.
   */
  show(cut: number, swept: number, target: THREE.Vector3): void {
    const done = Math.floor(clamp01(cut) * SLICES + 1e-6);
    const gathered = smooth01(swept / GATHERED);
    const pile = carriedSlices(new THREE.Vector3(), target, swept);
    this.slices.forEach((slice, index) => {
      // The first one that is cut is the last of the row.
      const order = SLICES - 1 - index;
      const home = -this.length / 2 + (this.length * (index + 0.5)) / SLICES;
      const isCut = order < done;
      const fallen = isCut ? Math.min(1, clamp01(cut) * SLICES - order) : 0;
      slice.rotation.set(0, 0, -fallen * (0.55 + (order % 3) * 0.22));
      const x = home + fallen * (0.012 + (done - order) * 0.004);
      slice.position.set(x, this.radius * (1 - fallen * 0.18), fallen * ((order % 3) - 1) * 0.008);
      const [column, row] = [(index % 3) - 1, Math.floor(index / 3)];
      const inPile = new THREE.Vector3(column * 0.022, 0.012 + row * 0.012, (row - 1) * 0.014);
      slice.position.lerp(inPile.add(pile), gathered);
      slice.visible = swept < 1;
    });
  }

  dispose(): void {
    for (const slice of this.slices) slice.geometry.dispose();
  }
}

/** Meshes of a small thing made of slots, sharing the materials of the home. */
export class SlotProp {
  readonly object = new THREE.Group();
  private readonly geometries: SlotGeometries;

  constructor(detail: DetailLevel, palette: HomePalette, draw: (builder: PartBuilder) => void) {
    const builder = new PartBuilder(detail);
    draw(builder);
    this.geometries = builder.build();
    for (const [slot, geometry] of Object.entries(this.geometries)) {
      this.object.add(mesh(geometry, palette.get(slot as MallSlot)));
    }
  }

  dispose(): void {
    disposeSlots(this.geometries);
  }
}

/** Half the size of the cutting board, and its thickness. */
export const BOARD_SIZE = { halfX: 0.155, halfZ: 0.105, thick: 0.02 } as const;

export function drawBoard(builder: PartBuilder): void {
  const { halfX, halfZ, thick } = BOARD_SIZE;
  builder.box('wood', halfX * 2, thick, halfZ * 2, { y: thick / 2 }, 0.006);
}

/** The edge along x with its point at -x, on y = 0; the handle towards +x. */
export function drawKnife(builder: PartBuilder): void {
  builder.box('steel', 0.19, 0.034, 0.002, { x: -0.03, y: 0.019 });
  builder.box('dark', 0.115, 0.026, 0.018, { x: 0.12, y: 0.026 }, 0.006);
}

/** A flat spatula of wood: its blade at the origin and the handle up. */
export function drawSpatula(builder: PartBuilder): void {
  builder.box('wood', 0.05, 0.075, 0.006, { y: 0.0375 }, 0.002);
  builder.cylinder('wood', 0.006, 0.007, 0.2, { y: 0.17 }, 10);
}

/** A serving spoon: its bowl at the origin and the handle up. */
export function drawSpoon(builder: PartBuilder): void {
  builder.sphere('steel', 0.028, { y: 0.008 }, [1, 0.4, 1.25]);
  builder.cylinder('steel', 0.0045, 0.0045, 0.2, { y: 0.1 }, 8);
}

export function drawSponge(builder: PartBuilder): void {
  builder.box('flowerB', 0.09, 0.022, 0.06, { y: 0.014 }, 0.006);
  builder.box('leaf', 0.09, 0.008, 0.06, { y: 0.029 }, 0.003);
}

/** What the main ingredient comes in: paper, with a string. */
export function drawParcel(builder: PartBuilder): void {
  builder.box('taupe', 0.17, 0.06, 0.11, { y: 0.03 }, 0.014);
  builder.box('red', 0.172, 0.062, 0.006, { y: 0.0305 });
  builder.box('red', 0.006, 0.062, 0.112, { y: 0.0305 });
}

/** Radius of the pan and height of its wall; a pot is deeper. */
export const PAN = { radius: 0.118, wall: 0.042, pot: 0.095, floor: 0.006 } as const;

function drawPan(builder: PartBuilder, isPot: boolean): void {
  const { radius, floor } = PAN;
  const wall = isPot ? PAN.pot : PAN.wall;
  const slot: MallSlot = isPot ? 'steel' : 'dark';
  const profile = [
    [0, 0],
    [radius * 0.86, 0],
    [radius, wall * 0.35],
    [radius + 0.004, wall],
    [radius, wall],
    [radius - 0.005, wall * 0.4],
    [radius * 0.84, floor],
    [0, floor],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  builder.add(slot, new THREE.LatheGeometry(profile, 32));
  if (isPot) {
    for (const side of [-1, 1]) {
      builder.box('dark', 0.03, 0.012, 0.06, { x: side * (radius + 0.016), y: wall * 0.8 }, 0.004);
    }
    return;
  }
  // The handle of a pan points to who cooks.
  builder.box('dark', 0.024, 0.014, 0.17, { y: wall * 0.85, z: radius + 0.085, rx: -0.1 }, 0.005);
}

/** A pan or a pot with what is cooked in it. */
export class PanModel {
  readonly object: THREE.Group;
  private readonly body: SlotProp;
  private readonly material = foodMaterial.clone();
  private readonly food: THREE.Mesh;

  constructor(recipeId: RecipeId, detail: DetailLevel, palette: HomePalette) {
    this.body = new SlotProp(detail, palette, (builder) =>
      drawPan(builder, recipeId === 'tomato-pasta'),
    );
    this.object = this.body.object;
    this.food = mesh(panFood(recipeId)!, this.material);
    this.food.position.y = PAN.floor;
    this.object.add(this.food);
  }

  /** `turn` stirs. */
  show(amount: number, cooked: number, turn: number): void {
    this.food.visible = amount > 0.02;
    this.food.scale.set(1, Math.max(0.05, clamp01(amount)), 1);
    this.food.rotation.y = turn;
    this.material.color.lerpColors(RAW, DONE, clamp01(cooked));
  }

  dispose(): void {
    this.body.dispose();
    this.material.dispose();
  }
}

/** Light of its own: a ring of the hob, the inside of the oven. It lights nothing round it. */
export function createGlow(color: string, opacity: number): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
    depthWrite: false,
    toneMapped: false,
  });
}

/** The oven when it is on, in the frame of the piece: its walls glow, and a little of it on the glass. */
export class OvenLight {
  readonly object = new THREE.Group();
  private readonly walls = createGlow('#ff8f3a', 0.85);
  private readonly lamp = createGlow('#ffe9c4', 1);
  private readonly glass = createGlow('#ff9a3c', 0.16);
  private readonly geometries: THREE.BufferGeometry[] = [];

  constructor() {
    const add = (material: THREE.Material, width: number, height: number): THREE.Mesh => {
      const geometry = new THREE.PlaneGeometry(width, height);
      this.geometries.push(geometry);
      const plane = new THREE.Mesh(geometry, material);
      this.object.add(plane);
      return plane;
    };
    add(this.walls, 0.49, 0.38).position.set(0, 0.49, -0.27);
    const floor = add(this.walls, 0.49, 0.5);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0.3, -0.02);
    add(this.lamp, 0.1, 0.03).position.set(-0.17, 0.63, -0.268);
    add(this.glass, 0.42, 0.27).position.set(0, 0.465, 0.299);
  }

  show(clock: number): void {
    this.walls.opacity = 0.8 + Math.sin(clock * 2.4) * 0.07;
  }

  dispose(): void {
    for (const geometry of this.geometries) geometry.dispose();
    for (const material of [this.walls, this.lamp, this.glass]) material.dispose();
  }
}

const PUFFS = 7;

/** Steam over something hot. */
export class Steam {
  readonly object: THREE.InstancedMesh;
  private readonly matrix = new THREE.Matrix4();

  constructor() {
    const material = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.13,
      depthWrite: false,
    });
    this.object = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), material, PUFFS);
    this.object.frustumCulled = false;
  }

  /** Rises from the origin. */
  show(seconds: number, amount: number): void {
    this.object.visible = amount > 0.02;
    for (let index = 0; index < PUFFS; index += 1) {
      const age = (seconds * 0.45 + index / PUFFS) % 1;
      const size = (0.018 + age * 0.045) * amount * Math.sin(Math.PI * Math.min(1, age * 1.1));
      const drift = Math.sin(seconds * 1.3 + index * 2.1) * 0.03 * age;
      this.matrix.makeScale(size, size * 1.3, size);
      this.matrix.setPosition(
        Math.cos(index * 2.4) * 0.05 + drift,
        age * 0.42,
        Math.sin(index * 2.4) * 0.05,
      );
      this.object.setMatrixAt(index, this.matrix);
    }
    this.object.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.object.geometry.dispose();
    (this.object.material as THREE.Material).dispose();
    this.object.dispose();
  }
}
