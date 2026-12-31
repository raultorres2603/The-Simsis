import { describe, expect, it } from 'vitest';
import { bedClothes, isBed, planBedtime, type BedPlace, type BedtimeStepId } from './bedtime';
import { STARTER_HOME, STARTER_HOUSE } from './homeLayout';
import { getInteractablesForMap } from './interactables';

const homeBed = STARTER_HOUSE.objects.find(isBed)!;
const item = STARTER_HOME.items.find(({ id }) => id === homeBed.id)!;
const home: BedPlace = { bed: homeBed, seatIndex: 0 };
const around = { ...STARTER_HOME, item, house: STARTER_HOUSE, isUsable: () => true };
const shopBeds = getInteractablesForMap('mall1').filter(isBed);
const shop: BedPlace = { bed: shopBeds[0]!, seatIndex: 0 };

const plan = (place: BedPlace, leavesAt: number | null) =>
  planBedtime(place, {
    from: { x: 0, z: 0 },
    heading: 0,
    clothes: bedClothes(place, place === home ? around : null)!,
    leavesAt,
  })!;
const ids = (place: BedPlace, leavesAt: number | null) =>
  plan(place, leavesAt).steps.map(({ id }) => id);

const BACK: Partial<Record<BedtimeStepId, BedtimeStepId>> = {
  'pyjama-out': 'pyjama-away',
  'shoes-off': 'shoes-on',
  'top-off': 'top-on',
  'bottom-off': 'bottom-on',
  'pyjama-bottom-on': 'pyjama-bottom-off',
  'pyjama-top-on': 'pyjama-top-off',
  'blanket-open': 'make-bed',
  sit: 'rise',
  'legs-up': 'legs-down',
  cover: 'uncover',
};

describe('going to bed', () => {
  it('changes at home and sleeps until asked', () => {
    const entering = plan(home, null);
    expect(entering.steps.at(-1)!.id).toBe('asleep');
    expect(entering.seconds).toBe(Infinity);
    expect(entering.steps.some(({ id }) => id === 'pyjama-top-on')).toBe(true);
    expect(entering.sleep!.from).toBe(entering.steps.find(({ id }) => id === 'cover')!.to);
  });

  it('takes only the shoes off in the shop, in each of its beds', () => {
    expect(shopBeds).toHaveLength(3);
    for (const bed of shopBeds) {
      const steps = ids({ bed, seatIndex: 0 }, null);
      expect(steps).toEqual(['shoes-off', 'blanket-open', 'sit', 'legs-up', 'cover', 'asleep']);
    }
  });

  it.each([
    ['home', home],
    ['shop', shop],
  ] as const)('undoes what was done, whenever it is left (%s)', (_, place) => {
    const { from } = plan(place, null).sleep!;
    for (let leavesAt = 0; leavesAt < from + 3; leavesAt += 0.5) {
      const left = plan(place, leavesAt);
      const done = left.steps.map(({ id }) => id);
      for (const [act, undone] of Object.entries(BACK)) {
        expect(done.includes(undone), `${act} at ${leavesAt}`).toBe(
          done.includes(act as BedtimeStepId),
        );
      }
      expect(done.includes('top-down')).toBe(done.includes('top-off'));
      expect(left.sleep !== null).toBe(leavesAt >= from);
      for (const [index, step] of left.steps.entries()) {
        expect(step.from).toBeCloseTo(index === 0 ? 0 : left.steps[index - 1]!.to);
      }
      expect(left.seconds).toBeCloseTo(left.steps.at(-1)!.to);
    }
  });

  it('does not change what has already been seen when asked to get up', () => {
    const before = plan(home, null).steps;
    const after = plan(home, 12).steps;
    for (const [index, step] of before.entries()) {
      if (step.to <= 12) expect(after[index]).toEqual(step);
    }
  });
});
