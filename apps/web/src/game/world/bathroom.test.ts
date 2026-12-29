import { STARTER_HOME_ITEMS, STARTER_STRUCTURE, bathroomStand } from '@the-simsis/game-config';
import type { BathroomAct, BathroomClientMessage, BathroomVisit } from '@the-simsis/game-types';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { HomeState } from '../../home/homeApi';
import { useGameStore } from '../../state/useGameStore';
import { useRoomStore } from '../../state/useRoomStore';
import { useWorldStore } from '../../state/useWorldStore';

const sent: BathroomClientMessage[] = [];
vi.mock('../../net/roomClient', () => ({
  roomClient: {
    sendPosition: () => undefined,
    sendCook: () => true,
    sendAssembly: () => true,
    sendBathroom: (message: BathroomClientMessage) => sent.push(message) > 0,
  },
}));

const {
  bathroomNews,
  cancelBathroom,
  closedDoors,
  followLead,
  isBodyHeld,
  isInUse,
  isStepIntoClosed,
  ownVisit,
  playerLeftBathroom,
  requestBathroom,
} = await import('./bathroom');
const { getActiveHouse } = await import('./activeWorld');
const { localPlayerRuntime } = await import('../systems/localPlayer');
const { placeRuntime } = await import('./placeState');

const HALL = { x: 3.5, z: -1.75 };
const INSIDE = { x: -3.3, z: -1.5 };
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

function visitOf(act: BathroomAct, elapsedMs: number | null): BathroomVisit {
  const itemId = act === 'shower' ? 'house-shower' : 'house-toilet';
  const item = STARTER_HOME_ITEMS.find(({ id }) => id === itemId)!;
  return { itemId, act, from: bathroomStand(item, getActiveHouse())!, heading: 0, elapsedMs };
}

const news = (playerId: string, visit: BathroomVisit | null) =>
  bathroomNews({ type: 'bathroom', playerId, visit });
let toast: string | null = null;
const showToast = (text: string): void => {
  toast = text;
};

beforeEach(() => {
  sent.length = 0;
  toast = null;
  useGameStore.setState({ locale: 'es', home: HOME, showToast });
  useWorldStore.getState().setMap('house', null);
  useWorldStore.setState({ busy: false, heldItem: null });
  useRoomStore.setState({ status: 'online', selfId: 'me' });
  localPlayerRuntime.position = { ...HALL };
  localPlayerRuntime.clickTarget = null;
  placeRuntime.pending = null;
});
afterEach(() => useWorldStore.getState().setMap('plaza', null));

describe('asking for the bathroom (TASK-091)', () => {
  it('walks to the piece first', () => {
    requestBathroom('house-toilet');
    expect(placeRuntime.pending?.target).toEqual({ kind: 'bathroom', itemId: 'house-toilet' });
    expect(localPlayerRuntime.clickTarget).toEqual(placeRuntime.pending?.approach);
    expect(sent).toEqual([]);
  });

  it('does not go to one that somebody uses', () => {
    news('other', visitOf('poo', 0));
    expect(isInUse('house-toilet')).toBe(true);
    requestBathroom('house-toilet');
    expect(placeRuntime.pending).toBeNull();
    expect(toast).toBe('Alguien lo está usando.');
  });

  it('can be called off only while waiting', () => {
    news('me', visitOf('shower', null));
    expect(isBodyHeld()).toBe(false);
    cancelBathroom();
    cancelBathroom();
    expect(sent).toEqual([{ type: 'bathroom', action: 'cancel' }]);
    news('me', visitOf('shower', 0));
    expect(isBodyHeld()).toBe(true);
    cancelBathroom();
    expect(sent).toHaveLength(1);
  });

  it('goes on with the same visit when it is cut short, and ends where the room has the player', () => {
    news('me', visitOf('shower', 0));
    const { id, plan } = ownVisit()!;
    news('me', visitOf('shower', plan.main.to * 1000));
    expect(ownVisit()!.id).toBe(id);
    news('me', null);
    expect(ownVisit()).toBeNull();
    expect(localPlayerRuntime.position).toEqual(plan.end.position);
  });
});

describe('a bathroom that closes (TASK-091)', () => {
  it('takes the player out, whatever they ask for, and only from inside', () => {
    news('other', visitOf('shower', null));
    expect(followLead()).toBe(false);
    news('other', null);

    localPlayerRuntime.position = { ...INSIDE };
    news('other', visitOf('shower', null));
    expect(followLead()).toBe(true);
    const out = { ...localPlayerRuntime.clickTarget! };
    expect(out.x).toBeGreaterThan(-2.75);
    localPlayerRuntime.clickTarget = { x: -4, z: -1.5 };
    expect(followLead()).toBe(true);
    expect(localPlayerRuntime.clickTarget).toEqual(out);
    expect(isBodyHeld()).toBe(true);
    localPlayerRuntime.position = out;
    expect(followLead()).toBe(false);
    expect(isBodyHeld()).toBe(false);
  });

  it('goes on taking them out however many times they ask for something else', () => {
    localPlayerRuntime.position = { ...INSIDE };
    news('other', visitOf('shower', null));
    for (let again = 0; again < 20; again += 1) {
      localPlayerRuntime.clickTarget = { x: -4, z: -1.5 };
      expect(followLead()).toBe(true);
    }
    expect(isBodyHeld()).toBe(true);
  });

  it('lets the player stay when it is called off', () => {
    localPlayerRuntime.position = { ...INSIDE };
    news('other', visitOf('shower', null));
    news('other', null);
    expect(followLead()).toBe(false);
  });

  it('lets nobody in until the clothes are on again', () => {
    const doorway = { x: -2.6, z: -1.5 };
    expect(isStepIntoClosed(doorway, INSIDE)).toBe(false);
    news('other', visitOf('shower', 0));
    expect(isStepIntoClosed(doorway, INSIDE)).toBe(true);
    expect(isStepIntoClosed(INSIDE, doorway)).toBe(false);
    expect(toast).toBe('Está ocupado. Podrás entrar cuando se haya vestido.');
    expect(closedDoors(useWorldStore.getState().bathrooms).size).toBe(1);
    playerLeftBathroom('other');
    expect(isStepIntoClosed(doorway, INSIDE)).toBe(false);
    expect(closedDoors(useWorldStore.getState().bathrooms).size).toBe(0);
  });

  it('stays open for who only uses the toilet', () => {
    news('other', visitOf('poo', 0));
    expect(isStepIntoClosed({ x: -2.6, z: -1.5 }, INSIDE)).toBe(false);
    expect(closedDoors(useWorldStore.getState().bathrooms).size).toBe(0);
  });

  it('is forgotten without a connection', () => {
    news('other', visitOf('shower', 0));
    useRoomStore.getState().setStatus('reconnecting');
    expect(useWorldStore.getState().bathrooms).toEqual({});
  });
});
