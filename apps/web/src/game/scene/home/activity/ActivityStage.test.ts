import { RECIPES, STARTER_HOME, homePieces } from '@the-simsis/game-config';
import type { HomeItem, HomePlate } from '@the-simsis/game-types';
import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../../../../auth/client', () => ({
  getSupabaseClient: () => null,
  isAuthConfigured: () => false,
}));

const { useWorldStore } = await import('../../../../state/useWorldStore');
const { ActivityStage } = await import('./ActivityStage');
type StageOptions = ConstructorParameters<typeof ActivityStage>[0];
type Request = StageOptions['request'];

const DISHWASHER: HomeItem = {
  id: 'dw',
  sku: 'dishwasher',
  at: { x: 30, z: 8, rotation: 0 },
  paidCoins: 1,
};
const ITEMS = [...STARTER_HOME.items, DISHWASHER];
const material = new THREE.MeshBasicMaterial();
const kit = { palette: { get: () => material }, library: {} } as unknown as StageOptions['kit'];

function stageFor(request: Request, fromSeconds = 0) {
  useWorldStore.getState().setMap('house', null);
  return new ActivityStage({
    request,
    pieces: homePieces(ITEMS, () => true),
    items: ITEMS,
    dirtyPlates: 1,
    kit,
    detail: 'high',
    from: { x: 3.5, z: -1.75 },
    heading: 0,
    fromSeconds,
  });
}

const dish = (recipeId: (typeof RECIPES)[number]['id'], place: 'worktop' | 'fridge') => ({
  id: 'd',
  recipeId,
  servings: 3,
  cookedServings: 4,
  place,
  goesOffAt: 0,
});
const plate: HomePlate = { id: 'p', recipeId: 'roast-chicken', x: 0.5, z: -0.8 };
const REQUESTS: readonly (readonly [string, Request])[] = [
  ...RECIPES.map(({ id }) => [`cook ${id}`, { kind: 'cook', recipeId: id, servings: 4 }] as const),
  ['serve', { kind: 'serve', dish: dish('roast-chicken', 'worktop') }],
  ['serve from the fridge', { kind: 'serve', dish: dish('tomato-pasta', 'fridge') }],
  ['take a baguette', { kind: 'serve', dish: dish('ham-baguette', 'worktop') }],
  ['take a baguette from the fridge', { kind: 'serve', dish: dish('ham-baguette', 'fridge') }],
  ['store', { kind: 'store', dish: dish('garden-salad', 'worktop') }],
  ['wash up', { kind: 'wash', plate, how: 'sink' }],
  ['load the dishwasher', { kind: 'wash', plate, how: 'dishwasher' }],
  ['dress', { kind: 'dress', itemId: 'house-wardrobe' }],
];

const visible = (root: THREE.Object3D): THREE.Mesh[] => {
  const found: THREE.Mesh[] = [];
  root.traverseVisible((object) => {
    if (object instanceof THREE.Mesh) found.push(object);
  });
  return found;
};

describe('somebody who uses the furniture', () => {
  it.each(REQUESTS)('%s: every moment is right, and nothing jumps', (_name, request) => {
    const stage = stageFor(request);
    let last = stage.update(0).position;
    for (let seconds = 0; seconds <= stage.seconds; seconds += 0.1) {
      const { position, heading, work } = stage.update(seconds);
      const numbers = [position.x, position.z, heading, work?.lean ?? 0, work?.crouch ?? 0];
      for (const hand of [work?.left, work?.right]) {
        if (hand) numbers.push(...hand.wrist.toArray(), ...hand.fingers.toArray());
      }
      expect(numbers.every(Number.isFinite), `${seconds}`).toBe(true);
      const moved = Math.hypot(position.x - last.x, position.z - last.z);
      expect(moved, `${seconds}`).toBeLessThan(0.75);
      last = position;
      stage.group.updateMatrixWorld(true);
      for (const { matrixWorld } of visible(stage.group)) {
        expect(matrixWorld.elements.every(Number.isFinite), `${seconds}`).toBe(true);
      }
    }
    stage.dispose();
    expect(stage.group.parent).toBeNull();
  });

  it('shows the same at a moment whichever way it got there', () => {
    const request: Request = { kind: 'cook', recipeId: 'vegetable-lasagna', servings: 2 };
    const places = (stage: InstanceType<typeof ActivityStage>, seconds: number) => {
      stage.update(seconds);
      return visible(stage.group).map((mesh) => {
        mesh.updateWorldMatrix(true, false);
        return new THREE.Vector3().setFromMatrixPosition(mesh.matrixWorld).toArray();
      });
    };
    const stage = stageFor(request);
    const at = places(stage, 40);
    places(stage, 12);
    expect(places(stage, 40)).toEqual(at);
  });

  it('goes on from a step with everything where the ones before left it', () => {
    const request: Request = { kind: 'cook', recipeId: 'roast-chicken', servings: 4 };
    const from = { x: 3.5, z: -1.75 };
    // The cutting begins: the walk is from where they are now, and not from the last place.
    const stage = stageFor(request, 16);
    expect(stage.update(16).position).toEqual(from);
    expect(visible(stage.group).length).toBeGreaterThan(10);
  });

  it('opens the wardrobe and closes it again', () => {
    const stage = stageFor({ kind: 'dress', itemId: 'house-wardrobe' });
    const width = () => {
      stage.group.updateMatrixWorld(true);
      const size = new THREE.Box3().setFromObject(stage.group).getSize(new THREE.Vector3());
      return Math.max(size.x, size.z);
    };
    stage.update(0);
    const closed = width();
    stage.update(stage.seconds);
    expect(width()).toBeGreaterThan(closed + 0.2);
    expect(stage.close(0.1).isDone).toBe(false);
    expect(stage.close(5).isDone).toBe(true);
    expect(width()).toBeCloseTo(closed, 5);
  });
});
