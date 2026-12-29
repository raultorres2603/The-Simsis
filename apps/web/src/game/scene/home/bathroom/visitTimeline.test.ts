import {
  STARTER_HOME,
  STARTER_HOUSE,
  bathroomStand,
  planBathroom,
  type BathroomPlan,
} from '@the-simsis/game-config';
import type { BathroomAct } from '@the-simsis/game-types';
import { describe, expect, it } from 'vitest';
import { MODESTY } from '../../modesty/modesty';
import { modestyAt, secondsAt, visitMoment } from './visitTimeline';

function planOf(act: BathroomAct): BathroomPlan {
  const sku = act === 'shower' ? 'shower' : 'toilet';
  const item = STARTER_HOME.items.find((entry) => entry.sku === sku)!;
  const place = { ...STARTER_HOME, item, house: STARTER_HOUSE, isUsable: () => true };
  return planBathroom(act, place, bathroomStand(item, STARTER_HOUSE)!, 0)!;
}

const ACTS = ['pee-standing', 'pee-seated', 'poo', 'shower'] as const;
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

  it('never leaves a part of the body bare without the mosaic', () => {
    for (const act of ACTS) {
      const plan = planOf(act);
      for (let seconds = 0; seconds < plan.seconds; seconds += STEP) {
        const { bare, mosaic } = modestyAt(plan, seconds);
        if (bare.has('top') || bare.has('bottom'))
          expect(mosaic, `${act} ${seconds}`).not.toBeNull();
      }
    }
  });

  it('is nothing under the shower, and the trousers down on the toilet', () => {
    const shower = planOf('shower');
    expect(modestyAt(shower, secondsAt(shower, 'wash', 0.5)!)).toBe(MODESTY.naked);
    const seated = planOf('pee-seated');
    expect(modestyAt(seated, secondsAt(seated, 'relieve', 0.5)!)).toBe(MODESTY.trousersDown);
    const standing = planOf('pee-standing');
    expect(modestyAt(standing, secondsAt(standing, 'relieve', 0.5)!)).toBe(MODESTY.groin);
  });
});
