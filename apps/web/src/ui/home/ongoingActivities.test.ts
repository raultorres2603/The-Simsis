import type { HomeItem } from '@the-simsis/game-types';
import { describe, expect, it } from 'vitest';
import type { BathroomView } from '../../game/world/bathroom';
import type { DeliveryView } from '../../home/homeDelivery';
import type { CookingView, KitchenView } from '../../home/homeKitchen';
import { rankActivities, type ActivityFacts } from './ongoingActivities';

const QUIET: ActivityFacts = {
  selfId: 'me',
  delivery: null,
  assembling: null,
  items: [],
  kitchen: null,
  isBusy: false,
  bathrooms: {},
};
const idsOf = (facts: Partial<ActivityFacts>): string[] =>
  rankActivities({ ...QUIET, ...facts }).map(({ id }) => id);

const delivery = (stage: DeliveryView['stage']): DeliveryView => ({
  stage,
  missing: new Set(['a']),
  total: 2,
});
const cookingBy = (by: CookingView['by']): KitchenView => ({
  cooking: { recipeId: 'garden-salad', servings: 1, doneSeconds: 0, at: 0, by },
  dishes: [],
  plates: [],
});
const closedBathroom = { closedRoom: 'bath' } as unknown as BathroomView;
const work = { itemId: 'x', playerId: 'me', isMine: true, done: 0, startedAt: 0 };

describe('what the capsule shows (TASK-106)', () => {
  it('shows nothing while nothing goes on', () => {
    expect(idsOf({})).toEqual([]);
    expect(idsOf({ items: undefined, assembling: work })).toEqual([]);
  });

  it('puts what the player is doing before what waits, and that before what others do', () => {
    expect(idsOf({ delivery: delivery('waiting'), kitchen: cookingBy('me') })).toEqual([
      'kitchen',
      'delivery',
    ]);
    expect(idsOf({ delivery: delivery('waiting'), kitchen: cookingBy('other') })).toEqual([
      'delivery',
      'kitchen',
    ]);
    expect(idsOf({ delivery: delivery('working'), assembling: work })).toEqual([
      'assembly',
      'delivery',
    ]);
  });

  it('tells a bathroom that the player uses from one that somebody else has closed', () => {
    const waiting = { delivery: delivery('waiting') };
    expect(idsOf({ ...waiting, bathrooms: { me: closedBathroom } })[0]).toBe('bathroom');
    expect(idsOf({ ...waiting, bathrooms: { her: closedBathroom } })[0]).toBe('delivery');
  });

  it('leaves the plates and the boxes for the end', () => {
    const plates: KitchenView = { cooking: null, dishes: [], plates: [{ id: 'p' }] as never };
    expect(idsOf({ kitchen: plates, delivery: delivery('coming') })).toEqual([
      'delivery',
      'kitchen',
    ]);
    expect(idsOf({ kitchen: plates, isBusy: true })).toEqual([]);
  });

  it('counts the work of somebody else on a box as of others', () => {
    const items = [] as HomeItem[];
    expect(
      idsOf({ items, assembling: { ...work, isMine: false }, delivery: delivery('waiting') }),
    ).toEqual(['delivery', 'assembly']);
  });
});
