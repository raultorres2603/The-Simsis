import { STARTER_HOME, translate } from '@the-simsis/game-config';
import type { HomeAssemblyServerMessage, HomeItem } from '@the-simsis/game-types';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const refreshChangedHome = vi.fn(async () => {});
const refreshHome = vi.fn(async () => true);
vi.mock('./homeApi', () => ({
  refreshChangedHome: () => refreshChangedHome(),
  refreshHome: () => refreshHome(),
}));
vi.mock('../auth/client', () => ({ getSupabaseClient: () => null, isAuthConfigured: () => false }));
const room = {
  sendAssembly: vi.fn((_action: string, _itemId: string) => true),
  sendPosition: vi.fn(),
  sendAction: vi.fn(),
};
vi.mock('../net/roomClient', () => ({ roomClient: room }));

const { useGameStore } = await import('../state/useGameStore');
const { useRoomStore } = await import('../state/useRoomStore');
const { useWorldStore } = await import('../state/useWorldStore');
const { getActiveInteractables } = await import('../game/world/activeWorld');
const { localPlayerRuntime } = await import('../game/systems/localPlayer');
const { placeRuntime } = await import('../game/world/placeState');
const { performer } = await import('../game/scene/home/assembly/performer');
const { assemblyNews, assemblyRefused, beginAssembly, requestAssembly, stopAssembly } =
  await import('../game/world/assembleFurniture');
const {
  ASSEMBLY_CALL_TIMEOUT_MS,
  assemblyCallAnswered,
  assemblyCallRejected,
  callWorkers,
  openBoxes,
  resumeAssemblyCall,
} = await import('./homeAssembly');

const CHAIR: HomeItem = {
  id: 'chair',
  sku: 'dining-chair',
  at: { x: 28, z: 14, rotation: 0 },
  paidCoins: 4_995,
  assembly: { by: 'player', done: 1 },
};
const news = (change: Partial<HomeAssemblyServerMessage>): HomeAssemblyServerMessage => ({
  type: 'home-assembly',
  itemId: CHAIR.id,
  done: 1,
  playerId: 'me',
  elapsedMs: 0,
  ...change,
});
const chair = () => useGameStore.getState().home!.items.find((item) => item.id === CHAIR.id)!;
const world = () => useWorldStore.getState();
const toast = () => useGameStore.getState().toast;
const text = (key: Parameters<typeof translate>[1], name?: string) =>
  translate(useGameStore.getState().locale, key, name === undefined ? undefined : { name });
const name = () => text('furniture.dining-chair');

describe('the boxes of the home (TASK-084)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('window', { setTimeout, clearTimeout });
    vi.clearAllMocks();
    useRoomStore.setState({ selfId: 'me', status: 'online' });
    useWorldStore.setState({
      mapId: 'house',
      delivery: null,
      homeEditor: null,
      assembling: null,
      assemblyCall: null,
      busy: false,
    });
    useGameStore.setState({
      toast: null,
      home: { ...STARTER_HOME, items: [...STARTER_HOME.items, CHAIR], delivery: null } as never,
    });
    localPlayerRuntime.position = { x: 3.5, z: -1.75 };
    localPlayerRuntime.clickTarget = null;
    localPlayerRuntime.recovery = null;
    placeRuntime.pending = null;
  });
  afterEach(() => {
    useWorldStore.setState({ assembling: null });
    useGameStore.setState({ home: null });
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('are the ones the workers have left, and nobody sits on them', () => {
    const { items } = useGameStore.getState().home!;
    expect(openBoxes(items, undefined)).toEqual([CHAIR]);
    expect(openBoxes(items, new Set([CHAIR.id]))).toEqual([]);
    expect(openBoxes([{ ...CHAIR, at: null }], undefined)).toEqual([]);
    const isSeat = () => getActiveInteractables().some((object) => object.id === CHAIR.id);
    expect(isSeat()).toBe(false);
    assemblyNews(news({ done: 6, playerId: null }));
    expect(chair().assembly).toBeNull();
    expect(isSeat()).toBe(true);
    expect(toast()).toBe(text('assembly.built', name()));
  });

  it('take the character there first, and then the room is asked', () => {
    requestAssembly(CHAIR.id);
    expect(placeRuntime.pending?.target).toEqual({ kind: 'assembly', itemId: CHAIR.id });
    expect(localPlayerRuntime.clickTarget).toEqual(placeRuntime.pending?.approach);
    expect(room.sendAssembly).not.toHaveBeenCalled();
    beginAssembly(CHAIR.id);
    expect(room.sendPosition).toHaveBeenCalled();
    expect(room.sendAssembly).toHaveBeenCalledWith('start', CHAIR.id);
  });

  it('are asked to end when all the steps have had their time, and not before', () => {
    assemblyNews(news({ elapsedMs: 2_500 }));
    expect(world().assembling).toMatchObject({ isMine: true, done: 1 });
    vi.advanceTimersByTime(5 * 7_500 - 2_500);
    expect(room.sendAssembly).not.toHaveBeenCalled();
    vi.advanceTimersByTime(300);
    expect(room.sendAssembly).toHaveBeenCalledTimes(1);
    expect(room.sendAssembly).toHaveBeenCalledWith('stop', CHAIR.id);
  });

  it('keep the finished steps when the player stops, who goes back to where they began', () => {
    assemblyNews(news({}));
    performer.from = { x: 2.6, z: 1.1 };
    localPlayerRuntime.clickTarget = { x: 0, z: 0 };
    vi.advanceTimersByTime(2 * 7_500 + 100);
    stopAssembly();
    expect(room.sendAssembly).toHaveBeenCalledWith('stop', CHAIR.id);
    expect(world().assembling).toBeNull();
    expect(chair().assembly).toEqual({ by: 'player', done: 3 });
    expect(localPlayerRuntime.recovery).toMatchObject({
      approach: { x: 2.6, z: 1.1 },
      destination: { x: 0, z: 0 },
    });
    // What the room says counts.
    assemblyNews(news({ done: 2, playerId: null }));
    expect(chair().assembly).toEqual({ by: 'player', done: 2 });
    vi.advanceTimersByTime(600_000);
    expect(room.sendAssembly).toHaveBeenCalledTimes(1);
    performer.from = null;
  });

  it('are shown while another window builds, without ending it from here', () => {
    assemblyNews(news({ playerId: 'other' }));
    expect(world().assembling).toMatchObject({ playerId: 'other', isMine: false });
    stopAssembly();
    vi.advanceTimersByTime(60_000);
    expect(room.sendAssembly).not.toHaveBeenCalled();
  });

  it('stop with the connection, one step short of the end at most', () => {
    assemblyNews(news({}));
    vi.advanceTimersByTime(37_500);
    useRoomStore.setState({ status: 'reconnecting', selfId: null });
    expect(world().assembling).toBeNull();
    expect(chair().assembly).toEqual({ by: 'player', done: 5 });
  });

  it('are read again when the room refuses', () => {
    assemblyRefused();
    expect(toast()).toBe(text('assembly.refused'));
    expect(refreshHome).toHaveBeenCalled();
  });

  describe('paying a worker', () => {
    const send = vi.fn((_request: object) => true);
    const call = () => world().assemblyCall;

    it('asks with the fee and is answered once', () => {
      callWorkers(CHAIR, send);
      expect(send).toHaveBeenCalledWith({
        requestId: call()!.requestId,
        itemId: CHAIR.id,
        expectedCoins: 1_000,
      });
      callWorkers(CHAIR, send);
      expect(send).toHaveBeenCalledTimes(1);
      expect(assemblyCallAnswered('another one')).toBe(false);
      expect(assemblyCallAnswered(call()!.requestId)).toBe(true);
      expect(call()).toBeNull();
      vi.advanceTimersByTime(ASSEMBLY_CALL_TIMEOUT_MS * 2);
      expect(refreshChangedHome).not.toHaveBeenCalled();
    });

    it('tries again with the same id, so that it is not charged twice', () => {
      callWorkers(CHAIR, send);
      const { requestId } = call()!;
      vi.advanceTimersByTime(ASSEMBLY_CALL_TIMEOUT_MS);
      expect(call()).toMatchObject({ isWaiting: false, error: 'editor.error.timeout' });
      expect(refreshChangedHome).toHaveBeenCalled();
      callWorkers(CHAIR, send);
      expect(call()).toMatchObject({ requestId, isWaiting: true });
      resumeAssemblyCall(send);
      expect(send).toHaveBeenLastCalledWith({
        requestId,
        itemId: CHAIR.id,
        expectedCoins: 1_000,
      });
    });

    it('says why the room refused, and that there is no connection', () => {
      callWorkers(CHAIR, send);
      const { requestId } = call()!;
      assemblyCallRejected({
        type: 'home-save-rejected',
        requestId,
        code: 'insufficient-funds',
      });
      expect(call()).toMatchObject({ error: 'editor.error.insufficient-funds' });
      callWorkers(CHAIR, () => false);
      expect(call()).toMatchObject({ isWaiting: false, error: 'editor.offline' });
    });
  });
});
