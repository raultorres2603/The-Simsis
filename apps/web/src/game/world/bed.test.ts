import {
  STARTER_HOME_ITEMS,
  STARTER_STRUCTURE,
  bedClothes,
  getSeatPose,
} from '@the-simsis/game-config';
import type { BedVisit } from '@the-simsis/game-types';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { HomeState } from '../../home/homeApi';
import { useGameStore } from '../../state/useGameStore';
import { useRoomStore } from '../../state/useRoomStore';
import { useWorldStore } from '../../state/useWorldStore';

const asked: string[] = [];
vi.mock('../../net/roomClient', () => ({
  roomClient: {
    sendPosition: () => true,
    sendAction: ({ actionId }: { actionId: string }) => asked.push(actionId) > 0,
  },
}));

const { bedNews, goToBed, isSettled, occupiedBeds, ownBed, playerLeftBed, requestGetUp } =
  await import('./bed');
const { getActiveHouse } = await import('./activeWorld');
const { localPlayerRuntime } = await import('../systems/localPlayer');

const BED = 'house-bed';
const AWAY = { target: { x: 3.5, z: -1.75 }, running: true };
const HOME: HomeState = {
  building: 1,
  unit: 1,
  squareMetres: 65,
  rentCoins: 1,
  residents: [],
  layoutRevision: 1,
  delivery: null,
  structure: STARTER_STRUCTURE,
  items: STARTER_HOME_ITEMS,
};

function visitOf(elapsedMs: number, leavesAtMs: number | null = null): BedVisit {
  const bed = getActiveHouse().objects.find(({ id }) => id === BED)!;
  const from = getSeatPose(bed, 0, 'sleep')!.approach;
  const clothes = bedClothes({ bed, seatIndex: 0 }, null)!;
  return { objectId: BED, seatIndex: 0, from, heading: 0, clothes, elapsedMs, leavesAtMs };
}
const news = (playerId: string, visit: BedVisit | null) =>
  bedNews({ type: 'bed', playerId, visit });

beforeEach(() => {
  vi.useFakeTimers();
  asked.length = 0;
  useGameStore.setState({ home: HOME });
  useWorldStore.getState().setMap('house', null);
  useRoomStore.setState({ status: 'online', selfId: 'me' });
  localPlayerRuntime.clickTarget = null;
  localPlayerRuntime.pendingStandMovement = null;
});
afterEach(() => {
  for (const id of ['me', 'other']) playerLeftBed(id);
  useWorldStore.getState().setMap('plaza', null);
  vi.useRealTimers();
});

describe('a bed, as the browser follows it (TASK-098)', () => {
  it('holds nobody when the room says no', () => {
    goToBed(BED, 0);
    expect(asked).toEqual(['sleep']);
    expect(ownBed()).toBeNull();
    expect(isSettled()).toBe(false);
  });

  it('asks once to get up, and again when the room does not answer', () => {
    news('me', visitOf(0));
    localPlayerRuntime.clickTarget = null;
    expect(requestGetUp()).toBe(true);
    requestGetUp();
    expect(asked).toEqual(['stand']);
    vi.advanceTimersByTime(2000);
    requestGetUp();
    expect(asked).toEqual(['stand', 'stand']);
    news('me', visitOf(2000, 2000));
    vi.advanceTimersByTime(2000);
    requestGetUp();
    expect(asked).toHaveLength(2);
  });

  it('goes where it was asked to only once they are up', () => {
    news('me', visitOf(0));
    requestGetUp(AWAY);
    news('me', visitOf(100, 100));
    expect(localPlayerRuntime.clickTarget).toBeNull();
    const { plan } = ownBed()!;
    news('me', null);
    expect(localPlayerRuntime.position).toEqual(plan.end.position);
    expect(localPlayerRuntime.clickTarget).toEqual(AWAY.target);
    expect(isSettled()).toBe(false);
  });

  it('keeps the visit and its clock through a late message, and corrects a clock that is off', () => {
    news('other', visitOf(1000));
    const { id, startedAt } = useWorldStore.getState().beds.other!;
    news('other', visitOf(1300));
    expect(useWorldStore.getState().beds.other).toMatchObject({ id, startedAt });
    news('other', visitOf(5000));
    expect(useWorldStore.getState().beds.other).toMatchObject({ id, startedAt: startedAt - 4000 });
    expect(occupiedBeds()).toHaveLength(1);
  });

  it('gives the clothes and the way back when the connection ends', () => {
    news('me', visitOf(8000));
    requestGetUp(AWAY);
    useWorldStore.getState().setModesty('me', { bare: new Set(['top']) } as never);
    const { plan } = ownBed()!;
    useRoomStore.setState({ status: 'offline' });
    expect(ownBed()).toBeNull();
    expect(useWorldStore.getState().modesty).toEqual({});
    expect(localPlayerRuntime.position).toEqual(plan.end.position);
    expect(localPlayerRuntime.clickTarget).toBeNull();
  });

  it('forgets the beds of another map', () => {
    news('other', visitOf(0));
    useWorldStore.getState().setMap('plaza', null);
    expect(useWorldStore.getState().beds).toEqual({});
  });

  it('shows a visit that came before the furniture, by its own clock', () => {
    const visit = visitOf(1000);
    useGameStore.setState({ home: { ...HOME, items: [] } });
    news('me', visit);
    expect(ownBed()).toBeNull();
    vi.advanceTimersByTime(3000);
    useGameStore.setState({ home: HOME });
    expect(Date.now() - ownBed()!.startedAt).toBe(4000);
  });
});
