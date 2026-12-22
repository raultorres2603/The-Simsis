import { readFileSync } from 'node:fs';
import {
  CAFE_TABLE_TOP_Y,
  DINE_SERVE_SECONDS,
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
import { buildMealItem } from '../cosmetics/mealMeshes';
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
  // The rig is measured with its arms spread; from here on they hang as in the idle clip.
  for (const [side, sign] of [
    ['Left', -1],
    ['Right', 1],
  ] as const) {
    const arm = scene.getObjectByName(`mixamorig${side}Arm`)!;
    const parent = arm.parent!.getWorldQuaternion(new THREE.Quaternion());
    const turn = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), sign * 1.35);
    arm.quaternion.premultiply(parent).premultiply(turn).premultiply(parent.clone().invert());
  }
  outer.updateMatrixWorld(true);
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
        castShadow: false,
        delta: 0.05,
        ...frame,
      });
    }
  };
  /** One 60 FPS frame. */
  const frame = (input: Partial<MealFrame>) => {
    layer.restore();
    layer.apply({
      itemId: null,
      meal: null,
      stage: 'none',
      stageSeconds: 0,
      spot: null,
      hidden: false,
      waving: false,
      castShadow: false,
      delta: 1 / 60,
      ...input,
    });
  };
  const mouth = () => rig.mouth(0.018, 0.115, new THREE.Vector3());
  return { outer, scene, layer, world, prop, settle, frame, mouth };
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
  const HIGH_SPOT = { ...SPOT, y: 1.15, z: 0.6 };

  /** Where the food meets the lips: the rim, the end being bitten or the tip of the fork. */
  function mouthEnd(
    id: string,
    place: MealPlace,
    portion: number,
    prop: (n: string) => THREE.Object3D,
  ) {
    const style = mealStyle(id, place);
    if (style === 'fork' || style === 'forkKnife') {
      return prop('meal-fork').localToWorld(new THREE.Vector3(0, 0, 0.19));
    }
    const visual = buildMealItem(id)!;
    if (style === 'sip') {
      const object = prop(`held-drink-${id}`);
      return object.localToWorld(new THREE.Vector3(0, visual.size, -visual.radius));
    }
    const end = visual.size * (0.5 - portion / mealPortions(id));
    return prop(`held-food-${id}`).localToWorld(new THREE.Vector3(0, 0, end));
  }

  it.each(ITEMS)('brings the edge of %s to the lips on every portion, facing any way', (id) => {
    const { outer, prop, settle, mouth } = setup(file);
    for (const turn of [0, 2.3]) {
      outer.rotation.y = turn;
      for (const place of ['hand', 'table'] as const) {
        const ahead = new THREE.Vector3(0, 0, HIGH_SPOT.z).applyAxisAngle(outer.up, turn);
        const spot = { x: ahead.x, y: HIGH_SPOT.y, z: ahead.z, rotation: turn };
        for (let portion = 0; portion < mealPortions(id); portion += 1) {
          settle({
            itemId: id,
            meal: { place, elapsedMs: atMouth(id, place, portion) },
            ...(place === 'table' ? { stage: 'seated' as const, spot } : {}),
          });
          const gap = mouthEnd(id, place, portion, prop).distanceTo(mouth());
          expect(gap, `${place} ${portion} ${turn}`).toBeLessThan(0.02);
        }
      }
    }
  });

  it('turns a cup with the body, so the handle never goes through the palm', () => {
    const { outer, prop, settle } = setup(file);
    for (const turn of [0, 1.6, Math.PI]) {
      outer.rotation.y = turn;
      settle({ itemId: 'espresso' });
      const handle = new THREE.Vector3(1, 0, 0).transformDirection(
        prop('held-drink-espresso').matrixWorld,
      );
      const left = new THREE.Vector3(1, 0, 0).applyAxisAngle(outer.up, turn);
      expect(handle.dot(left), String(turn)).toBeGreaterThan(0.99);
    }
  });

  it.each(ITEMS)('never jumps while %s is carried, served, eaten and left', (id) => {
    const { prop, frame, world } = setup(file);
    const name = `held-${mealStyle(id, 'hand') === 'sip' ? 'drink' : 'food'}-${id}`;
    const step = 1000 / 60;
    let last: Record<string, THREE.Vector3> | null = null;
    const check = (input: Partial<MealFrame>, label: string) => {
      frame({ itemId: id, ...input });
      const now = {
        item: prop(name).getWorldPosition(new THREE.Vector3()),
        right: world('RightHand'),
        left: world('LeftHand'),
        head: world('Head'),
      };
      for (const key of Object.keys(now) as (keyof typeof now)[]) {
        if (last) expect(now[key].distanceTo(last[key]!), `${label} ${key}`).toBeLessThan(0.05);
      }
      last = now;
    };
    for (let i = 0; i < 40; i += 1) check({}, 'carry');
    for (let t = 0; t < mealDurationMs(id, 'hand') - step; t += step) {
      check({ meal: { place: 'hand', elapsedMs: t } }, `hand ${t.toFixed(0)}`);
    }
    for (let i = 0; i < 40; i += 1) check({}, 'carry again');
    for (let t = 0; t < DINE_SERVE_SECONDS; t += step / 1000) {
      check({ stage: 'serving', stageSeconds: t, spot: SPOT }, `serve ${t.toFixed(2)}`);
    }
    for (let i = 0; i < 40; i += 1) {
      check({ stage: 'sitting-down', stageSeconds: 3, spot: SPOT }, 'sit');
    }
    for (let t = 0; t < mealDurationMs(id, 'table') / 2; t += step) {
      check(
        { stage: 'seated', spot: SPOT, meal: { place: 'table', elapsedMs: t } },
        `table ${t.toFixed(0)}`,
      );
    }
    for (let i = 0; i < 40; i += 1) {
      check({ stage: 'leaving', spot: SPOT, meal: { place: 'table', elapsedMs: 9000 } }, 'leave');
    }
  });

  it('returns the dish to the hand without a jump when serving is cancelled', () => {
    const { prop, frame } = setup(file);
    const at = () => prop('held-food-sandwich').getWorldPosition(new THREE.Vector3());
    for (let t = 0; t < 1.3; t += 1 / 60) {
      frame({ itemId: 'sandwich', stage: 'serving', stageSeconds: t, spot: SPOT });
    }
    let last = at();
    for (let i = 0; i < 60; i += 1) {
      frame({ itemId: 'sandwich' });
      expect(at().distanceTo(last)).toBeLessThan(0.06);
      last = at();
    }
  });

  it('serves an empty plate while the item is unknown, and a full dish on a slow client', () => {
    const { scene, world, settle } = setup(file);
    settle({ stage: 'serving', stageSeconds: 1.18, spot: SPOT });
    const props = scene.getObjectByName('meal-props')!;
    expect(props.children.filter((child) => child.visible)).toHaveLength(2);
    expect(world('RightHand').z).toBeGreaterThan(0.1);
    // The meal clock may already run while this client still plays the sit-down.
    settle({
      itemId: 'croissant',
      stage: 'sitting-down',
      stageSeconds: 3,
      spot: SPOT,
      meal: { place: 'table', elapsedMs: 60_000 },
    });
    const bread = scene.getObjectByName('held-food-croissant')!.children[0]!;
    expect(bread.visible).toBe(true);
  });

  it('casts shadows by tier and stays out of the character tint', () => {
    const { prop, settle } = setup(file);
    settle({ itemId: 'espresso', castShadow: true });
    const meshes = prop('held-drink-espresso').children as THREE.Mesh[];
    expect(meshes.every((mesh) => mesh.castShadow && mesh.userData.wardrobe)).toBe(true);
    settle({ itemId: 'espresso', castShadow: false });
    expect(meshes.some((mesh) => mesh.castShadow)).toBe(false);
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
