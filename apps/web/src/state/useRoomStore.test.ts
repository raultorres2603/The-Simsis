import { describe, expect, it } from 'vitest';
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
