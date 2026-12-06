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
    });
    expect(state.emoteRevision).toBeGreaterThan(0);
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
