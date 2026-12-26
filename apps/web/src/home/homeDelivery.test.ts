import { STARTER_HOME, translate } from '@the-simsis/game-config';
import type { HomeDelivery } from '@the-simsis/game-types';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../auth/client', () => ({
  getSupabaseClient: () => null,
  isAuthConfigured: () => false,
}));

const { useGameStore } = await import('../state/useGameStore');
const { useWorldStore } = await import('../state/useWorldStore');
const { getActiveInteractables } = await import('../game/world/activeWorld');
const { getDeliveryPlan, onThisClock, setHomeDelivery } = await import('./homeDelivery');

const [SOFA, BED] = ['house-sofa', 'house-bed'] as const;
const visit = (change: Partial<HomeDelivery> = {}): HomeDelivery => ({
  arrivesInMs: 10_000,
  elapsedMs: null,
  items: [
    { id: SOFA, readyInMs: null },
    { id: BED, readyInMs: null },
  ],
  ...change,
});
const view = () => useWorldStore.getState().delivery;
const toast = () => useGameStore.getState().toast;
const text = (key: Parameters<typeof translate>[1]) =>
  translate(useGameStore.getState().locale, key);
const usable = (id: string) => getActiveInteractables().some((object) => object.id === id);

describe('what is on order for the home (TASK-082)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('window', { setTimeout, clearTimeout });
    useWorldStore.setState({ mapId: 'house', delivery: null, homeEditor: null });
    useGameStore.setState({ toast: null, home: { ...STARTER_HOME, delivery: null } as never });
  });
  afterEach(() => {
    useGameStore.setState({ home: null });
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('is counted on the clock of this browser', () => {
    expect(onThisClock(null)).toBeNull();
    const items = [{ id: SOFA, readyInMs: 4_000 }];
    expect(onThisClock(visit({ arrivesInMs: 0, elapsedMs: 6_000, items }), 100_000)).toEqual({
      arrivesAt: 100_000,
      startedAt: 94_000,
      items: [{ id: SOFA, readyAt: 104_000 }],
    });
  });

  it('goes from the road to the door by itself, and waits there', () => {
    setHomeDelivery(visit());
    expect(view()).toMatchObject({ stage: 'coming', total: 2 });
    expect(usable(SOFA)).toBe(false);
    expect(usable('house-chair-n')).toBe(true);
    vi.advanceTimersByTime(10_010);
    expect(view()!.stage).toBe('waiting');
    expect(toast()).toBe(text('delivery.arrived'));
    vi.advanceTimersByTime(24 * 3_600_000);
    expect(view()!.stage).toBe('waiting');
  });

  it('gives the use of each piece when it is installed, and ends when everybody has left', () => {
    setHomeDelivery(visit({ arrivesInMs: 0 }));
    const plan = getDeliveryPlan()!;
    const items = plan.jobs.map((job) => ({
      id: job.itemId,
      readyInMs: job.installedAt * 1_000,
    }));
    setHomeDelivery(visit({ arrivesInMs: 0, elapsedMs: 0, items }));
    expect(view()).toMatchObject({ stage: 'working', total: 2 });
    const [first, second] = plan.jobs;
    vi.advanceTimersByTime(first!.installedAt * 1_000 + 10);
    expect([usable(first!.itemId), usable(second!.itemId)]).toEqual([true, false]);
    expect(view()!.missing.size).toBe(1);
    vi.advanceTimersByTime((second!.installedAt - first!.installedAt) * 1_000);
    expect(usable(second!.itemId)).toBe(true);
    expect(toast()).toBe(text('delivery.done'));
    expect(view()!.stage).toBe('working');
    vi.advanceTimersByTime((plan.endsAt - second!.installedAt + 1.1) * 1_000);
    expect(view()).toBeNull();
  });

  it('says nothing new about a visit that was over before looking', () => {
    const items = [SOFA, BED].map((id) => ({ id, readyInMs: -5_000 }));
    setHomeDelivery(visit({ arrivesInMs: 0, elapsedMs: 3_600_000, items }));
    expect(view()).toBeNull();
    expect(toast()).toBeNull();
    expect(usable(SOFA)).toBe(true);
  });

  it('is forgotten with the account', () => {
    setHomeDelivery(visit());
    useGameStore.getState().resetWallet();
    expect(view()).toBeNull();
  });
});
