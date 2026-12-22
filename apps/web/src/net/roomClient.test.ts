import { getInteractableById, getSeatPose, mealDurationMs } from '@the-simsis/game-config';
import type { PlayerState, ServerMessage } from '@the-simsis/game-types';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../auth/client', () => ({
  getSupabaseClient: () => null,
  isAuthConfigured: () => false,
}));

const { roomClient } = await import('./roomClient');
const { useRoomStore } = await import('../state/useRoomStore');
const { useWorldStore } = await import('../state/useWorldStore');
const { useGameStore } = await import('../state/useGameStore');
const { dropHeldItem, holdItem, requestConsume } = await import('../game/world/heldItem');
const { remoteRuntime } = await import('./runtime');

const ORDER = '11111111-1111-4111-8111-111111111111';
const CHAIR = 'mall-mercat-chair-0-n';
const POSE = getSeatPose(getInteractableById(CHAIR)!, 0, 'dine')!;
const T0 = 1_800_000_000_000;

function player(id: string, position = { x: 0, z: 0 }): PlayerState {
  return { id, name: id, appearance: {} as never, position, rotation: 0, moving: false };
}

/** The handler that every validated server message goes through. */
const receive = (message: ServerMessage): void =>
  (roomClient as unknown as { handleMessage(message: ServerMessage): void }).handleMessage(message);

const act = (
  playerId: string,
  actionId: 'dine' | 'eat' | 'stand',
  extra: { itemId?: string; objectId?: string; seatIndex?: number } = {},
) => receive({ type: 'player-action', playerId, actionId, at: Date.now(), ...extra });

const SEAT = { objectId: CHAIR, seatIndex: 0 };
const meal = (id: string) => useRoomStore.getState().latestMeals[id];

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(T0);
  vi.stubGlobal('window', {
    setTimeout: (handler: () => void, ms?: number) => setTimeout(handler, ms),
    clearTimeout: (id: ReturnType<typeof setTimeout>) => clearTimeout(id),
  });
  useWorldStore.setState({ mapId: 'mall', heldItem: null });
  useGameStore.setState({ toast: null });
  // The handler places late joiners on the map of the room it connected to.
  Object.assign(roomClient, { destination: { roomId: 'mall:001', entry: null } });
  receive({
    type: 'welcome',
    selfId: 'me',
    roomId: 'mall:001',
    players: [player('me'), player('other', POSE.approach)],
  });
});

afterEach(() => {
  dropHeldItem();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('room client meals (TASK-070)', () => {
  it('eats at the table after dine and ends the own meal on stand', () => {
    holdItem('food', 'salad', ORDER);
    act('me', 'dine', SEAT);
    requestConsume(() => true);
    act('me', 'eat', { itemId: 'salad', ...SEAT });
    expect(meal('me')).toMatchObject({ itemId: 'salad', place: 'table' });
    expect(useWorldStore.getState().heldItem?.status).toBe('consumed');
    act('me', 'stand', SEAT);
    expect(useWorldStore.getState().heldItem).toBeNull();
  });

  it('goes on in the hand when the stand reaches the room before the meal', () => {
    act('other', 'dine', SEAT);
    act('other', 'stand', SEAT);
    act('other', 'eat', { itemId: 'salad' });
    expect(meal('other')?.place).toBe('hand');
  });

  it('puts the meal on the table for an observer who joined after the sit-down', () => {
    // The welcome only says where the diner is, which reads as a plain sit.
    receive({
      type: 'welcome',
      selfId: 'me',
      roomId: 'mall:001',
      players: [player('me'), player('other', POSE.position)],
    });
    expect(useRoomStore.getState().latestActions.other?.seated?.actionId).toBe('sit');
    act('other', 'eat', { itemId: 'sandwich', ...SEAT });
    expect(useRoomStore.getState().latestActions.other?.seated?.actionId).toBe('dine');
    expect(meal('other')?.place).toBe('table');
  });

  it('frees the hands when the room changes mid-meal, but keeps an item not eaten yet', () => {
    holdItem('food', 'salad', ORDER);
    requestConsume(() => true);
    act('me', 'eat', { itemId: 'salad' });
    const welcome: ServerMessage = {
      type: 'welcome',
      selfId: 'me2',
      roomId: 'mall1:001',
      players: [player('me2')],
    };
    receive(welcome);
    expect(useWorldStore.getState().heldItem).toBeNull();
    useGameStore.setState({ toast: null });
    vi.advanceTimersByTime(mealDurationMs('salad', 'table'));
    expect(useGameStore.getState().toast).toBeNull();

    holdItem('drink', 'latte', ORDER);
    receive(welcome);
    expect(useWorldStore.getState().heldItem?.status).toBe('held');
  });

  it('plays no stand-up for a remote player who cancels while still serving', () => {
    act('other', 'dine', SEAT);
    expect(remoteRuntime.get('other')?.transition).toBe('sitting-down');
    vi.setSystemTime(T0 + 1000);
    act('other', 'stand', SEAT);
    expect(remoteRuntime.get('other')).toMatchObject({ transition: null, seated: false });

    act('other', 'dine', SEAT);
    vi.setSystemTime(T0 + 6000);
    act('other', 'stand', SEAT);
    expect(remoteRuntime.get('other')?.transition).toBe('standing-up');
  });
});
