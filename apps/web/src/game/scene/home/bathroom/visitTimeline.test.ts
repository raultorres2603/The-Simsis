import {
  STARTER_HOME,
  STARTER_HOUSE,
  bathroomStand,
  planBathroom,
  type BathroomPlan,
} from '@the-simsis/game-config';
import type { BathroomAct } from '@the-simsis/game-types';
import { describe, expect, it } from 'vitest';
import { MODESTY, veiledZones, type IntimateZone, type Modesty } from '../../modesty/modesty';
import { modestyAt, secondsAt, visitMoment } from './visitTimeline';

const PIECES = { shower: 'shower', bath: 'bathtub' } as const;
/** In place of the shower and the washbasin of the first home. */
const TUB = { id: 'tub', sku: 'bathtub', at: { x: 0, z: 0, rotation: 0 }, paidCoins: 1 };

function planOf(act: BathroomAct): BathroomPlan {
  const sku = act === 'shower' || act === 'bath' ? PIECES[act] : 'toilet';
  const own = STARTER_HOME.items.filter((entry) => !['shower', 'washbasin'].includes(entry.sku));
  const items = act === 'bath' ? [...own, TUB] : STARTER_HOME.items;
  const item = items.find((entry) => entry.sku === sku)!;
  const place = { ...STARTER_HOME, items, item, house: STARTER_HOUSE, isUsable: () => true };
  return planBathroom(act, place, bathroomStand(item, STARTER_HOUSE)!, 0)!;
}

const ACTS = ['pee-standing', 'pee-seated', 'poo', 'shower', 'bath'] as const;
const STEP = 1 / 30;

describe('the body in the bathroom (TASK-091)', () => {
  it.each(ACTS)('%s never jumps nor spins', (act) => {
    const plan = planOf(act);
    let before = visitMoment(plan, 0, 0);
    for (let seconds = STEP; seconds < plan.seconds; seconds += STEP) {
      const now = visitMoment(plan, 0, seconds);
      const moved = Math.hypot(
        now.position.x - before.position.x,
        now.position.z - before.position.z,
      );
      const turned = now.heading - before.heading;
      const angle = Math.abs(Math.atan2(Math.sin(turned), Math.cos(turned)));
      expect(moved, `${act} at ${seconds}`).toBeLessThan(0.12);
      expect(angle, `${act} at ${seconds}`).toBeLessThan(0.45);
      before = now;
    }
    expect(before.position.x).toBeCloseTo(plan.end.position.x, 1);
    expect(before.position.z).toBeCloseTo(plan.end.position.z, 1);
  });
});

describe('what is on (TASK-091)', () => {
  it.each(ACTS)('%s begins and ends dressed', (act) => {
    const plan = planOf(act);
    expect(modestyAt(plan, 0)).toBe(MODESTY.dressed);
    expect(modestyAt(plan, plan.seconds)).toBe(MODESTY.dressed);
  });

  // Written apart from `veiledZones` on purpose: this is the rule, and that is how it is kept.
  const bareZones = ({ bare, isFlyOpen }: Modesty, wears: Wears): IntimateZone[] => {
    // As `isOff` of `wornOutfit.ts` has it: a one-piece goes with the top and only with it.
    const isPelvisBare = bare.has(wears.isDress ? 'top' : 'bottom');
    const zones: IntimateZone[] = isPelvisBare ? ['pelvis'] : [];
    if (isFlyOpen && !isPelvisBare) zones.push('groin');
    if (wears.sex === 'female' && bare.has('top')) zones.push('chest');
    return zones;
  };

  interface Wears {
    readonly sex: 'male' | 'female';
    readonly isDress: boolean;
  }

  const WEARERS: readonly Wears[] = (['male', 'female'] as const).flatMap((sex) =>
    [false, true].map((isDress) => ({ sex, isDress })),
  );

  it.each(ACTS)('%s: no intimate zone is ever bare without the veil, for each character', (act) => {
    const plan = planOf(act);
    const veiled = new Set<string>();
    for (const wears of WEARERS) {
      for (let seconds = 0; seconds < plan.seconds; seconds += STEP) {
        const now = modestyAt(plan, seconds);
        const zones = veiledZones(now, wears.sex, wears.isDress);
        expect(zones, `${wears.sex} ${seconds}`).toEqual(
          expect.arrayContaining(bareZones(now, wears)),
        );
        for (const zone of zones) veiled.add(`${wears.sex} ${zone}`);
      }
    }
    expect([...veiled].some((zone) => /pelvis|groin/.test(zone))).toBe(true);
    // His chest is in sight.
    expect(veiled.has('male chest')).toBe(false);
  });

  it('has nothing veiled while everything is on', () => {
    for (const { sex, isDress } of WEARERS) {
      expect(veiledZones(MODESTY.dressed, sex, isDress)).toEqual([]);
      expect(veiledZones(MODESTY.barefoot, sex, isDress)).toEqual([]);
    }
  });

  it('is nothing under the shower, and the trousers down on the toilet', () => {
    const shower = planOf('shower');
    expect(modestyAt(shower, secondsAt(shower, 'wash', 0.5)!)).toBe(MODESTY.naked);
    const seated = planOf('pee-seated');
    expect(modestyAt(seated, secondsAt(seated, 'relieve', 0.5)!)).toBe(MODESTY.trousersDown);
    const standing = planOf('pee-standing');
    expect(modestyAt(standing, secondsAt(standing, 'relieve', 0.5)!)).toBe(MODESTY.flyOpen);
  });
});
