import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_APPEARANCE, EMPTY_EQUIPMENT } from '@the-simsis/game-config';
import { useRoomStore } from './useRoomStore';

function resetStore() {
  useRoomStore.setState({
    status: 'offline',
    selfId: null,
    roomId: null,
    players: [],
    latencyMs: null,
    lastError: null,
    latestEmotes: {},
    emoteRevision: 0,
    latestActions: {},
    actionRevision: 0,
  });
}

describe('useRoomStore emote map', () => {
  it('stores the first emote with a positive revision', () => {
    resetStore();
    useRoomStore.getState().setPlayerEmote('p1', 'wave', 1000);
    const state = useRoomStore.getState();
    expect(state.latestEmotes['p1']).toEqual({
      emote: 'wave',
      at: 1000,
      revision: state.emoteRevision,
      receivedAt: expect.any(Number),
    });
    expect(state.emoteRevision).toBeGreaterThan(0);
  });

  it('records an injectable observation time without changing ordering', () => {
    resetStore();
    useRoomStore.getState().setPlayerEmote('p1', 'wave', 1000, 4242);
    expect(useRoomStore.getState().latestEmotes['p1']?.receivedAt).toBe(4242);
    useRoomStore.getState().setPlayerEmote('p1', 'wave', 999, 9999);
    expect(useRoomStore.getState().latestEmotes['p1']?.receivedAt).toBe(4242);
  });

  it('increments revision for each new emote', () => {
    resetStore();
    useRoomStore.getState().setPlayerEmote('p1', 'wave', 1000);
    const rev1 = useRoomStore.getState().emoteRevision;
    useRoomStore.getState().setPlayerEmote('p2', 'wave', 2000);
    const rev2 = useRoomStore.getState().emoteRevision;
    expect(rev2).toBeGreaterThan(rev1);
  });

  it('ignores stale or duplicate timestamps', () => {
    resetStore();
    useRoomStore.getState().setPlayerEmote('p1', 'wave', 5000);
    const revBefore = useRoomStore.getState().emoteRevision;

    useRoomStore.getState().setPlayerEmote('p1', 'wave', 4999);
    expect(useRoomStore.getState().emoteRevision).toBe(revBefore);
    expect(useRoomStore.getState().latestEmotes['p1']?.at).toBe(5000);

    useRoomStore.getState().setPlayerEmote('p1', 'wave', 5000);
    expect(useRoomStore.getState().emoteRevision).toBe(revBefore);
  });

  it('ignores non-finite and non-positive timestamps', () => {
    resetStore();
    useRoomStore.getState().setPlayerEmote('p1', 'wave', NaN);
    expect(useRoomStore.getState().latestEmotes['p1']).toBeUndefined();

    useRoomStore.getState().setPlayerEmote('p1', 'wave', 0);
    expect(useRoomStore.getState().latestEmotes['p1']).toBeUndefined();

    useRoomStore.getState().setPlayerEmote('p1', 'wave', -1);
    expect(useRoomStore.getState().latestEmotes['p1']).toBeUndefined();
  });

  it('clears the map on setWelcome but keeps the revision counter', () => {
    resetStore();
    useRoomStore.getState().setPlayerEmote('p1', 'wave', 1000);
    const revBefore = useRoomStore.getState().emoteRevision;

    useRoomStore.getState().setWelcome('self', 'room', []);
    expect(useRoomStore.getState().latestEmotes).toEqual({});
    expect(useRoomStore.getState().emoteRevision).toBe(revBefore);
  });

  it('clears the map on clearRoster but keeps the revision counter', () => {
    resetStore();
    useRoomStore.getState().setPlayerEmote('p1', 'wave', 1000);
    const revBefore = useRoomStore.getState().emoteRevision;

    useRoomStore.getState().clearRoster();
    expect(useRoomStore.getState().latestEmotes).toEqual({});
    expect(useRoomStore.getState().emoteRevision).toBe(revBefore);
  });

  it('a new emote after a clear has a greater revision', () => {
    resetStore();
    useRoomStore.getState().setPlayerEmote('p1', 'wave', 1000);
    const revBefore = useRoomStore.getState().emoteRevision;

    useRoomStore.getState().clearRoster();
    useRoomStore.getState().setPlayerEmote('p2', 'wave', 5000);
    expect(useRoomStore.getState().emoteRevision).toBeGreaterThan(revBefore);
  });

  it('removes a player emote entry on removePlayer', () => {
    resetStore();
    useRoomStore.getState().setPlayerEmote('p1', 'wave', 1000);
    useRoomStore.getState().setPlayerEmote('p2', 'wave', 2000);

    useRoomStore.getState().removePlayer('p1');
    expect(useRoomStore.getState().latestEmotes['p1']).toBeUndefined();
    expect(useRoomStore.getState().latestEmotes['p2']).toBeDefined();
  });
});

describe('useRoomStore action map', () => {
  it('records a seat and preserves seat index zero', () => {
    resetStore();
    useRoomStore.getState().setPlayerAction('p1', 'sit', 1000, {
      objectId: 'bench-0',
      seatIndex: 0,
    });

    const action = useRoomStore.getState().latestActions['p1'];
    expect(action?.seated).toEqual({ objectId: 'bench-0', seatIndex: 0, actionId: 'sit' });
    expect(action?.seatIndex).toBe(0);
    expect(action?.receivedAt).toEqual(expect.any(Number));
    expect(action?.revision).toBeGreaterThan(0);
  });

  it('preserves the original anchored action through Talk and clears it on release', () => {
    resetStore();
    useRoomStore.getState().setPlayerAction('p1', 'sit', 1000, {
      objectId: 'bench-1',
      seatIndex: 2,
    });
    useRoomStore.getState().setPlayerAction('p1', 'talk', 1001);

    expect(useRoomStore.getState().latestActions['p1']?.seated).toEqual({
      objectId: 'bench-1',
      seatIndex: 2,
      actionId: 'sit',
    });

    useRoomStore.getState().setPlayerAction('p1', 'stand', 1002);
    expect(useRoomStore.getState().latestActions['p1']?.seated).toBeNull();
    expect(useRoomStore.getState().latestActions['p1']?.actionId).toBe('stand');
  });

  it('clears the seat on stand and duplicates are not treated as stale', () => {
    resetStore();
    useRoomStore.getState().setPlayerAction('p1', 'sit', 2000, {
      objectId: 'bench-0',
      seatIndex: 1,
    });
    useRoomStore.getState().setPlayerAction('p1', 'stand', 2000);
    expect(useRoomStore.getState().latestActions['p1']?.seated).toBeNull();
  });

  it('ignores stale timestamps and invalid times', () => {
    resetStore();
    useRoomStore.getState().setPlayerAction('p1', 'sit', 5000, {
      objectId: 'bench-0',
      seatIndex: 1,
    });
    const revision = useRoomStore.getState().actionRevision;

    useRoomStore.getState().setPlayerAction('p1', 'stand', 4999);
    expect(useRoomStore.getState().latestActions['p1']?.seated).not.toBeNull();
    expect(useRoomStore.getState().actionRevision).toBe(revision);

    useRoomStore.getState().setPlayerAction('p2', 'sit', 0, {
      objectId: 'bench-0',
      seatIndex: 2,
    });
    expect(useRoomStore.getState().latestActions['p2']).toBeUndefined();
  });

  it('clears actions on welcome, roster clear, and player removal', () => {
    resetStore();
    useRoomStore.getState().setPlayerAction('p1', 'sit', 1000, {
      objectId: 'bench-0',
      seatIndex: 1,
    });
    useRoomStore.getState().setWelcome('self', 'room', []);
    expect(useRoomStore.getState().latestActions).toEqual({});

    useRoomStore.getState().setPlayerAction('p1', 'sit', 1000, {
      objectId: 'bench-0',
      seatIndex: 1,
    });
    useRoomStore.getState().clearRoster();
    expect(useRoomStore.getState().latestActions).toEqual({});

    useRoomStore.getState().setPlayerAction('p1', 'sit', 1000, {
      objectId: 'bench-0',
      seatIndex: 1,
    });
    useRoomStore.getState().removePlayer('p1');
    expect(useRoomStore.getState().latestActions['p1']).toBeUndefined();
  });
});

/** The needs of TASK-091, for the cases that are about the others. */
const CLEAN = { bladder: 100, hygiene: 100 };

describe('useRoomStore needs (TASK-055)', () => {
  it('stores the owner snapshot and ignores an older one', () => {
    useRoomStore.getState().clearNeeds();
    useRoomStore
      .getState()
      .setNeeds({ hunger: 80, thirst: 70, energy: 60, ...CLEAN }, 'none', 2000, 5000);
    expect(useRoomStore.getState().needsAvailability).toBe('ready');
    useRoomStore
      .getState()
      .setNeeds({ hunger: 10, thirst: 10, energy: 10, ...CLEAN }, 'none', 1000, 6000);
    expect(useRoomStore.getState().needs?.values.hunger).toBe(80);
    useRoomStore
      .getState()
      .setNeeds({ hunger: 79, thirst: 69, energy: 61, ...CLEAN }, 'sitting', 3000, 7000);
    expect(useRoomStore.getState().needs).toMatchObject({ activity: 'sitting', receivedAt: 7000 });
  });

  it('marks needs unavailable on a null snapshot and keeps them across a roster reset', () => {
    useRoomStore.getState().clearNeeds();
    useRoomStore
      .getState()
      .setNeeds({ hunger: 80, thirst: 70, energy: 60, ...CLEAN }, 'none', 2000, 5000);
    useRoomStore.getState().clearRoster();
    expect(useRoomStore.getState().needs?.values.thirst).toBe(70);
    useRoomStore.getState().setNeeds(null, 'none', 3000, 6000);
    expect(useRoomStore.getState().needsAvailability).toBe('unavailable');
    useRoomStore.getState().clearNeeds();
    expect(useRoomStore.getState().needsAvailability).toBe('none');
  });

  describe('offline freeze', () => {
    afterEach(() => {
      vi.useRealTimers();
    });

    it('freezes the shown values when the connection drops and unfreezes on the next snapshot', () => {
      vi.useFakeTimers();
      vi.setSystemTime(10_000);
      const store = useRoomStore.getState();
      store.clearNeeds();
      store.setStatus('online');
      store.setNeeds({ hunger: 80, thirst: 60, energy: 50, ...CLEAN }, 'none', 2000, 10_000);
      vi.setSystemTime(70_000);
      useRoomStore.getState().setStatus('reconnecting');
      const frozen = useRoomStore.getState().needs!;
      expect(frozen.frozen).toBe(true);
      expect(frozen.receivedAt).toBe(70_000);
      // One online minute was folded in before freezing; the offline gap adds nothing.
      expect(frozen.values.thirst).toBeCloseTo(60 - 100 / 60, 5);
      vi.setSystemTime(600_000);
      useRoomStore.getState().setStatus('online');
      expect(useRoomStore.getState().needs).toBe(frozen);
      useRoomStore
        .getState()
        .setNeeds({ hunger: 79, thirst: 58, energy: 49, ...CLEAN }, 'none', 3000, 600_000);
      expect(useRoomStore.getState().needs?.frozen).toBeUndefined();
    });
  });
});

describe('useRoomStore equipment (TASK-060)', () => {
  const player = {
    id: 'p1',
    name: 'Ola',
    appearance: DEFAULT_APPEARANCE,
    position: { x: 0, z: 0 },
    rotation: 0,
    moving: false,
  };

  it('dresses one player and keeps the object when nothing changed', () => {
    resetStore();
    useRoomStore.setState({ players: [player, { ...player, id: 'p2' }] });
    const equipment = { ...EMPTY_EQUIPMENT, head: 'head.olastreet.bucket-hat' };
    useRoomStore.getState().updatePlayerEquipment('p1', equipment);
    const [first, second] = useRoomStore.getState().players;
    expect(first?.equipment).toEqual(equipment);
    expect(second?.equipment).toBeUndefined();
    useRoomStore.getState().updatePlayerEquipment('p1', { ...equipment });
    expect(useRoomStore.getState().players[0]).toBe(first);
  });
});

describe('useRoomStore meals (TASK-070)', () => {
  it('eats at the table only from a dine seat, and forgets players who leave', () => {
    resetStore();
    const store = useRoomStore.getState();
    const seat = { objectId: 'mall-mercat-chair-0-n', seatIndex: 0 };

    expect(store.startMeal('p1', 'salad', 1000)).toBe('hand');
    store.setPlayerAction('p1', 'sit', 2000, seat);
    expect(store.startMeal('p1', 'salad', 2000)).toBe('hand');
    store.setPlayerAction('p1', 'stand', 3000);
    store.setPlayerAction('p1', 'dine', 4000, seat);
    // Chatting at the table does not take the place away.
    store.setPlayerAction('p1', 'talk', 4500);
    expect(store.startMeal('p1', 'salad', 5000)).toBe('table');
    expect(useRoomStore.getState().latestMeals.p1).toEqual({
      itemId: 'salad',
      place: 'table',
      startedAt: 5000,
    });

    // The empty dish stays while standing up; serving the next one clears it.
    store.setPlayerAction('p1', 'stand', 6000);
    expect(useRoomStore.getState().latestMeals.p1).toBeDefined();
    store.setPlayerAction('p1', 'dine', 7000, seat);
    expect(useRoomStore.getState().latestMeals.p1).toBeUndefined();

    store.startMeal('p1', 'latte', 8000);
    useRoomStore.getState().removePlayer('p1');
    expect(useRoomStore.getState().latestMeals.p1).toBeUndefined();
  });
});
