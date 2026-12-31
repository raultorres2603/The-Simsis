import {
  EMPTY_EQUIPMENT,
  STARTER_HOME,
  STARTER_HOUSE,
  bedClothes,
  getInteractablesForMap,
  isBed,
  planBedtime,
  type BedtimePlan,
} from '@the-simsis/game-config';
import { describe, expect, it } from 'vitest';
import { bareParts, type WornLook } from '../../../makehuman/wornLooks';
import {
  BED_MODESTY,
  MODESTY,
  veiledZones,
  withoutBare,
  type Modesty,
} from '../../modesty/modesty';
import { bedModestyAt, bedMoment } from './bedTimeline';

const homeBed = STARTER_HOUSE.objects.find(isBed)!;
const shopBed = getInteractablesForMap('mall1').find(isBed)!;
const item = STARTER_HOME.items.find(({ id }) => id === homeBed.id)!;
const around = { ...STARTER_HOME, item, house: STARTER_HOUSE, isUsable: () => true };

function planOf(where: 'home' | 'shop', leavesAt: number | null): BedtimePlan {
  const isHome = where === 'home';
  const place = { bed: isHome ? homeBed : shopBed, seatIndex: 0 };
  const clothes = bedClothes(place, isHome ? around : null)!;
  return planBedtime(place, { from: clothes.stand, heading: 0, clothes, leavesAt })!;
}
const SLEEPS_FROM = planOf('home', null).sleep!.from;
const LEAVES = [0, 4, 8, 12, 16, 20, 24, SLEEPS_FROM + 20];

describe('somebody who goes to bed and gets up (TASK-098)', () => {
  it.each(LEAVES)('never jumps nor spins when asked to get up at %s s', (leavesAt) => {
    const plan = planOf('home', leavesAt);
    let before = bedMoment(plan, 0, 0);
    for (let seconds = 1 / 30; seconds < plan.seconds; seconds += 1 / 30) {
      const now = bedMoment(plan, 0, seconds);
      const [dx, dz] = [now.position.x - before.position.x, now.position.z - before.position.z];
      const turned = now.heading - before.heading;
      expect(Math.hypot(dx, dz), `at ${seconds}`).toBeLessThan(0.12);
      expect(Math.abs(Math.atan2(Math.sin(turned), Math.cos(turned)))).toBeLessThan(0.45);
      before = now;
    }
  });

  it.each(LEAVES)('ends in the own clothes when asked to get up at %s s', (leavesAt) => {
    const plan = planOf('home', leavesAt);
    expect(bedModestyAt(plan, false, 0)).toBe(BED_MODESTY.dressed);
    expect(bedModestyAt(plan, false, plan.seconds)).toBe(BED_MODESTY.dressed);
  });

  it('sleeps in the pyjama at home, and in the own clothes and barefoot in the shop', () => {
    expect(bedModestyAt(planOf('home', null), false, SLEEPS_FROM + 60)).toBe(BED_MODESTY.pyjama);
    const shop = planOf('shop', null);
    expect(bedModestyAt(shop, true, shop.sleep!.from + 60)).toBe(MODESTY.barefoot);
  });
});

describe('what is veiled with a pyjama (TASK-094)', () => {
  const piece = (...covers: WornLook['covers'][number][]): WornLook => ({
    slot: covers[0]!,
    asset: 'any',
    covers,
  });
  const pyjama = (part: 'top' | 'bottom'): WornLook => ({ ...piece(part), isPyjama: true });
  const veiled = (state: Modesty, own: WornLook[], isLoaded: (look: WornLook) => boolean) =>
    veiledZones(
      bareParts([...own, pyjama('top'), pyjama('bottom')], state, isLoaded),
      state.isFlyOpen,
      'female',
    );
  const OUTFITS = {
    pieces: [piece('top'), piece('bottom'), piece('shoes')],
    dress: [piece('top', 'bottom'), piece('shoes')],
  };

  it.each(Object.entries(OUTFITS))('covers what neither covers (%s)', (_name, own) => {
    const zones = (state: Modesty) => veiled(state, own, () => true);
    expect(zones(BED_MODESTY.dressed)).toEqual([]);
    expect(zones(BED_MODESTY.barefoot)).toEqual([]);
    expect(zones(BED_MODESTY.naked)).toEqual(['pelvis', 'chest']);
    expect(zones(BED_MODESTY.halfPyjama)).toEqual(['chest']);
    expect(zones(BED_MODESTY.pyjama)).toEqual([]);
  });

  it('stays while the files of the pyjama are on their way', () => {
    const zones = veiled(BED_MODESTY.pyjama, OUTFITS.pieces, (look) => !look.isPyjama);
    expect(zones).toEqual(['pelvis', 'chest']);
  });

  it('takes nothing from the equipment that is stored', () => {
    const stored = Object.freeze({ ...EMPTY_EQUIPMENT, top: 'any', head: 'hat' });
    expect(withoutBare(stored, BED_MODESTY.pyjama.bare)).toMatchObject({ top: null, head: null });
    expect(stored).toMatchObject({ top: 'any', head: 'hat' });
  });
});
