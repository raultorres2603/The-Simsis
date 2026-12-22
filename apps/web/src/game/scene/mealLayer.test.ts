import { readFileSync } from 'node:fs';
import {
  CAFE_TABLE_TOP_Y,
  DRINKS,
  FOODS,
  MEAL_SETTLE_SECONDS,
  PORTION_TIMING,
  mealDurationMs,
  mealPortions,
  mealStyle,
  type MealPlace,
} from '@the-simsis/game-config';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createArmRig, solveElbow } from './armRig';
import { createMealLayer, type MealFrame } from './mealLayer';

interface GltfNode {
  name?: string;
  children?: number[];
  translation?: [number, number, number];
  rotation?: [number, number, number, number];
  scale?: [number, number, number];
  matrix?: number[];
}

/** The node tree of a shipped body, without its meshes. */
function loadRig(file: string): THREE.Group {
  const data = readFileSync(
    new URL(`../../../public/assets/makehuman/bodies/${file}`, import.meta.url),
  );
  const jsonBytes = new DataView(data.buffer, data.byteOffset).getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(data.subarray(20, 20 + jsonBytes))) as {
    nodes: GltfNode[];
    scenes: { nodes: number[] }[];
  };
  const build = (index: number): THREE.Object3D => {
    const node = json.nodes[index]!;
    const object = new THREE.Bone();
    object.name = THREE.PropertyBinding.sanitizeNodeName(node.name ?? '');
    if (node.matrix) object.applyMatrix4(new THREE.Matrix4().fromArray(node.matrix));
    if (node.translation) object.position.fromArray(node.translation);
    if (node.rotation) object.quaternion.fromArray(node.rotation);
    if (node.scale) object.scale.fromArray(node.scale);
    for (const child of node.children ?? []) object.add(build(child));
    return object;
  };
  const root = new THREE.Group();
  for (const index of json.scenes[0]!.nodes) root.add(build(index));
  // Fit to about the game's body height through the head bone.
  root.updateMatrixWorld(true);
  const head = new THREE.Vector3();
  root.getObjectByName('mixamorigHead')!.getWorldPosition(head);
  const outer = new THREE.Group();
  root.scale.setScalar(1.55 / head.y);
  outer.add(root);
  outer.updateMatrixWorld(true);
  return outer;
}

const BODIES = ['male.glb', 'female.glb'] as const;
const ITEMS = [...DRINKS, ...FOODS].map((item) => item.id);

function setup(file: string) {
  const outer = loadRig(file);
  const scene = outer.children[0]!;
  const rig = createArmRig(scene)!;
  const layer = createMealLayer(scene, rig);
  layer.attach();
  const world = (name: string) => {
    outer.updateMatrixWorld(true);
    return scene.getObjectByName(`mixamorig${name}`)!.getWorldPosition(new THREE.Vector3());
  };
  const prop = (name: string) => {
    outer.updateMatrixWorld(true);
    return scene.getObjectByName(name)!;
  };
  /** Runs long enough for the hand weights to settle. */
  const settle = (frame: Partial<MealFrame>) => {
    for (let step = 0; step < 60; step += 1) {
      layer.restore();
      layer.apply({
        itemId: null,
        meal: null,
        stage: 'none',
        stageSeconds: 0,
        spot: null,
        hidden: false,
        waving: false,
        delta: 0.05,
        ...frame,
      });
    }
  };
  return { outer, scene, layer, world, prop, settle };
}

/** Time in the middle of a stay at the mouth. */
function atMouth(itemId: string, place: MealPlace, portion: number): number {
  const timing = PORTION_TIMING[mealStyle(itemId, place)!];
  const middle = (timing.mouth + timing.lower) / 2 - 0.02;
  return (MEAL_SETTLE_SECONDS + (portion + middle) * timing.seconds) * 1000;
}

const SPOT = { x: 0, y: CAFE_TABLE_TOP_Y, z: 0.38, rotation: 0 };

describe('elbow solver (TASK-070)', () => {
  it('keeps both bone lengths and pulls an unreachable wrist back', () => {
    const shoulder = new THREE.Vector3(0, 1.4, 0);
    const pole = new THREE.Vector3(0, -1, 0);
    for (const target of [
      [0.1, 1.2, 0.3],
      [0, 1.4, 5],
      [0, 1.4, 0],
    ] as const) {
      const wrist = new THREE.Vector3(...target);
      const elbow = solveElbow(shoulder, wrist, 0.28, 0.25, pole, new THREE.Vector3());
      expect(elbow.distanceTo(shoulder)).toBeCloseTo(0.28, 4);
      expect(elbow.distanceTo(wrist)).toBeCloseTo(0.25, 4);
    }
  });
});

describe.each(BODIES)('meal layer on %s (TASK-070)', (file) => {
  it('carries a drink upright with the elbow at a right angle', () => {
    const { world, prop, settle } = setup(file);
    settle({ itemId: 'espresso' });
    const upper = world('RightArm').sub(world('RightForeArm')).normalize();
    const fore = world('RightHand').sub(world('RightForeArm')).normalize();
    const angle = THREE.MathUtils.radToDeg(upper.angleTo(fore));
    expect(angle).toBeGreaterThan(80);
    expect(angle).toBeLessThan(100);
    expect(Math.abs(fore.y)).toBeLessThan(0.2);
    const up = new THREE.Vector3(0, 1, 0).transformDirection(
      prop('held-drink-espresso').matrixWorld,
    );
    expect(up.y).toBeCloseTo(1, 4);
  });

  it('holds the salad bowl with both hands and other items with one', () => {
    const { world, prop, settle } = setup(file);
    settle({ itemId: 'salad' });
    const bowl = prop('held-food-salad').getWorldPosition(new THREE.Vector3());
    for (const hand of ['LeftHand', 'RightHand']) {
      expect(world(hand).distanceTo(bowl), hand).toBeLessThan(0.2);
    }
    settle({ itemId: 'croissant' });
    const croissant = prop('held-food-croissant').getWorldPosition(new THREE.Vector3());
    expect(world('RightHand').distanceTo(croissant)).toBeLessThan(0.2);
    expect(world('LeftHand').distanceTo(croissant)).toBeGreaterThan(0.3);
  });

  // The rig stands in these tests, so the table is raised to the height a seated diner sees.
  it.each(ITEMS)('brings %s to the mouth on every portion, in hand and at the table', (id) => {
    const { world, settle } = setup(file);
    for (const place of ['hand', 'table'] as const) {
      for (let portion = 0; portion < mealPortions(id); portion += 1) {
        settle({
          itemId: id,
          meal: { place, elapsedMs: atMouth(id, place, portion) },
          ...(place === 'table'
            ? { stage: 'seated' as const, spot: { ...SPOT, y: 1.15, z: 0.6 } }
            : {}),
        });
        const head = world('Head');
        const nearest = Math.min(
          world('RightHand').distanceTo(head),
          world('LeftHand').distanceTo(head),
        );
        expect(nearest, `${place} ${portion}`).toBeLessThan(0.34);
      }
    }
  });

  it('puts the dish on the table and lets go before sitting down', () => {
    const { world, prop, settle } = setup(file);
    settle({ itemId: 'sandwich', stage: 'serving', stageSeconds: 1.18, spot: SPOT });
    const dish = prop('held-food-sandwich').getWorldPosition(new THREE.Vector3());
    expect(Math.hypot(dish.x - SPOT.x, dish.z - SPOT.z)).toBeLessThan(0.01);
    expect(dish.y).toBeGreaterThan(SPOT.y);
    expect(dish.y).toBeLessThan(SPOT.y + 0.06);
    expect(world('RightHand').distanceTo(dish)).toBeLessThan(0.25);
    settle({ itemId: 'sandwich', stage: 'sitting-down', stageSeconds: 2.5, spot: SPOT });
    expect(world('RightHand').distanceTo(dish)).toBeGreaterThan(0.25);
    expect(prop('meal-fork').visible).toBe(true);
    expect(prop('meal-knife').visible).toBe(true);
  });

  it('hides the item when it is finished, when lying down and without an item', () => {
    const { layer, prop, settle } = setup(file);
    settle({ itemId: 'croissant' });
    expect(prop('held-food-croissant').visible).toBe(true);
    settle({ itemId: 'croissant', hidden: true });
    expect(prop('held-food-croissant').visible).toBe(false);
    settle({
      itemId: 'croissant',
      meal: { place: 'hand', elapsedMs: mealDurationMs('croissant', 'hand') },
    });
    expect(prop('held-food-croissant').visible).toBe(false);
    // A table meal whose diner already left never jumps back into the hand.
    settle({ itemId: 'croissant', meal: { place: 'table', elapsedMs: 3000 } });
    expect(prop('held-food-croissant').visible).toBe(false);
    settle({});
    layer.restore();
  });

  it('passes a cup to the left hand while the right one waves', () => {
    const { world, prop, settle } = setup(file);
    settle({ itemId: 'latte', waving: true });
    const cup = prop('held-drink-latte').getWorldPosition(new THREE.Vector3());
    expect(world('LeftHand').distanceTo(cup)).toBeLessThan(0.2);
    expect(world('RightHand').distanceTo(cup)).toBeGreaterThan(0.3);
  });

  it('gives every bone back before the next mixer update', () => {
    const { scene, layer, settle } = setup(file);
    const before = new Map<THREE.Object3D, THREE.Quaternion>();
    scene.traverse((object) => before.set(object, object.quaternion.clone()));
    settle({ itemId: 'salad', meal: { place: 'hand', elapsedMs: 3000 } });
    layer.restore();
    for (const [object, rotation] of before) {
      expect(object.quaternion.equals(rotation), object.name).toBe(true);
    }
  });
});
