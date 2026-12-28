import { RECIPES, STARTER_HOME, homePieces } from '@the-simsis/game-config';
import type { HomeItem, HomePlate } from '@the-simsis/game-types';
import * as THREE from 'three';
import { vi } from 'vitest';

vi.mock('../../../../auth/client', () => ({
  getSupabaseClient: () => null,
  isAuthConfigured: () => false,
}));

/** Everything there is to do with the furniture, in the starter home. */

const { useWorldStore } = await import('../../../../state/useWorldStore');
const { ActivityStage } = await import('./ActivityStage');
type StageOptions = ConstructorParameters<typeof ActivityStage>[0];
export type Request = StageOptions['request'];

const DISHWASHER: HomeItem = {
  id: 'dw',
  sku: 'dishwasher',
  at: { x: 30, z: 8, rotation: 0 },
  paidCoins: 1,
};
const ITEMS = [...STARTER_HOME.items, DISHWASHER];
const material = new THREE.MeshBasicMaterial();
const kit = { palette: { get: () => material }, library: {} } as unknown as StageOptions['kit'];

export function stageFor(request: Request, fromSeconds = 0) {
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
export const REQUESTS: readonly (readonly [string, Request])[] = [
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
