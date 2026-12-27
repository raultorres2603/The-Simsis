import {
  FURNITURE,
  STARTER_HOME_ITEMS,
  STARTER_HOUSE,
  STARTER_STRUCTURE,
  coverFloor,
  footprint,
  getFurniture,
  homeIssues,
} from '@the-simsis/game-config';
import type { HomeItem, HomeSavedServerMessage } from '@the-simsis/game-types';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../auth/client', () => ({ getSupabaseClient: () => null, isAuthConfigured: () => false }));

const editorModule = await import('./homeEditor');
const {
  buyPiece,
  cancelCarry,
  dropCarry,
  editorTicket,
  findFreePlace,
  followBase,
  getHomeEditor,
  homeCarry,
  liftPiece,
  moveCarry,
  nudgePiece,
  openHomeEditor,
  orderAssembly,
  placementAt,
  removePiece,
  requestDiscard,
  selectPiece,
  stepHistory,
  takeOutPiece,
  turnPiece,
} = editorModule;
const { HOME_SAVE_TIMEOUT_MS, homeSaveRejected, homeSaved, payTicket, resumeSave } =
  await import('./homeSave');
const { findInteractable, getActiveHouse } = await import('../game/world/activeWorld');
const { useAuthStore } = await import('../auth/useAuthStore');
const { useGameStore } = await import('../state/useGameStore');
const { useRoomStore } = await import('../state/useRoomStore');
const { useWorldStore } = await import('../state/useWorldStore');

/** A chair the player paid for, on top of the landlord's furniture. */
const CHAIR: HomeItem = {
  id: 'my-chair',
  sku: 'dining-chair',
  at: { x: 30, z: 14, rotation: 0 },
  paidCoins: 4_995,
};
const ITEMS = [...STARTER_HOME_ITEMS, CHAIR];
const home = (items: readonly HomeItem[]) => ({ items, structure: STARTER_STRUCTURE });
const editor = () => getHomeEditor()!;
const inDraft = (id: string) => editor().draft.find((item) => item.id === id);

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('window', {
    setTimeout: (handler: () => void, ms?: number) => setTimeout(handler, ms),
    clearTimeout: (id: ReturnType<typeof setTimeout>) => clearTimeout(id),
    matchMedia: () => ({ matches: false }),
  });
  useAuthStore.setState({ status: 'signed-in' });
  useWorldStore.setState({ mapId: 'house', busy: false, homeEditor: null });
  useRoomStore.setState({ status: 'online' });
  useGameStore.setState({
    toast: null,
    coins: 100_000,
    gems: 3,
    home: {
      building: 1,
      unit: 1,
      squareMetres: 65,
      rentCoins: 89_000,
      residents: [],
      layoutRevision: 7,
      delivery: null,
      items: ITEMS,
      structure: STARTER_STRUCTURE,
    },
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('opening the home editor', () => {
  it('opens at home with a connection, and nowhere else', () => {
    useRoomStore.setState({ status: 'reconnecting' });
    expect(openHomeEditor()).toBe(false);
    expect(useGameStore.getState().toast).toBeTruthy();
    useRoomStore.setState({ status: 'online' });
    useWorldStore.setState({ mapId: 'plaza' });
    expect(openHomeEditor()).toBe(false);
    useWorldStore.setState({ mapId: 'house' });
    expect(openHomeEditor()).toBe(true);
    expect(editor()).toMatchObject({ revision: 7, selectedId: null, step: 'edit' });
  });

  it('closes on signing out and on leaving the flat', () => {
    openHomeEditor();
    useAuthStore.setState({ status: 'signed-out' });
    expect(getHomeEditor()).toBeNull();
    useAuthStore.setState({ status: 'signed-in' });
    openHomeEditor();
    useWorldStore.getState().setMap('street', null);
    expect(getHomeEditor()).toBeNull();
  });
});

describe('moving furniture', () => {
  beforeEach(() => void openHomeEditor());

  it('leaves the draft alone until the piece is put down, and refuses a bad place', () => {
    liftPiece(CHAIR.id, true);
    moveCarry({ x: 0, z: 15, rotation: 0 });
    expect(editor().carry?.issue).toBe('overlap');
    expect(dropCarry()).toBe(false);
    expect(inDraft(CHAIR.id)).toEqual(CHAIR);
    moveCarry({ x: 32, z: 16, rotation: 1 });
    expect(editor().carry?.issue).toBeNull();
    expect(dropCarry()).toBe(true);
    expect(inDraft(CHAIR.id)!.at).toEqual({ x: 32, z: 16, rotation: 1 });
    stepHistory(-1);
    expect(inDraft(CHAIR.id)).toEqual(CHAIR);
    stepHistory(1);
    expect(inDraft(CHAIR.id)!.at!.x).toBe(32);
  });

  it('goes back to its place when cancelled', () => {
    liftPiece(CHAIR.id, true);
    moveCarry({ x: 33, z: 17, rotation: 0 });
    cancelCarry();
    expect(editor()).toMatchObject({ carry: null, selectedId: CHAIR.id });
    expect(editor().draft).toBe(ITEMS);
    expect(editor().past).toHaveLength(0);
  });

  it('moves with the arrows, never out of the flat', () => {
    selectPiece(CHAIR.id);
    for (let step = 0; step < 30; step += 1) nudgePiece(1, 0);
    expect(homeCarry.pieces[0]!.at).toEqual({ x: 38, z: 14, rotation: 0 });
  });

  it('goes over the wall of the terrace with the arrows, and back (TASK-086)', () => {
    selectPiece(CHAIR.id);
    const at = () => homeCarry.pieces[0]!.at;
    for (let step = 0; step < 30; step += 1) nudgePiece(-1, 0);
    expect(at()).toEqual({ x: 0, z: 14, rotation: 0 });
    nudgePiece(-1, 0);
    expect(at()).toEqual({ x: -3, z: 14, rotation: 0 });
    expect(editor().carry?.issue).toBeNull();
    for (let step = 0; step < 30; step += 1) nudgePiece(0, 1);
    expect(at()).toEqual({ x: -3, z: 22, rotation: 0 });
    for (let step = 0; step < 30; step += 1) nudgePiece(-1, 0);
    expect(at()!.x).toBe(-8);
    for (let step = 0; step < 6; step += 1) nudgePiece(1, 0);
    expect(at()!.x).toBe(0);
  });

  it('follows the pointer out to the terrace, and turns there (TASK-086)', () => {
    const [chair, shelf] = [getFurniture('dining-chair')!, getFurniture('wall-shelf')!];
    const place = { x: -6, z: 1.75 };
    const at = placementAt(chair, place, 0, STARTER_STRUCTURE);
    expect(at).toEqual({ x: -5, z: 19, rotation: 0 });
    expect(placementAt(chair, { x: -20, z: 20 }, 0, STARTER_STRUCTURE)).toMatchObject({
      x: -8,
      z: 22,
    });
    // What hangs stays with the walls of the flat.
    expect(placementAt(shelf, place, 0, STARTER_STRUCTURE).x).toBeGreaterThanOrEqual(0);
    liftPiece(CHAIR.id, true);
    moveCarry(at);
    dropCarry();
    turnPiece();
    expect(inDraft(CHAIR.id)!.at).toEqual({ x: -5, z: 19, rotation: 1 });
    expect(editorTicket(editor()).changes.moves).toHaveLength(1);
    selectPiece(CHAIR.id);
    removePiece('store');
    expect(inDraft(CHAIR.id)!.at).toBeNull();
  });

  it('takes along what stands on a piece, on every turn', () => {
    liftPiece('house-tv-unit', true);
    expect(homeCarry.pieces.map((item) => item.id)).toEqual(['house-tv-unit', 'house-tv']);
    moveCarry({ x: 15, z: 18, rotation: 1 });
    expect(homeCarry.pieces[1]!.at).toEqual({ x: 15, z: 19, rotation: 1 });

    const [unit, tv] = [getFurniture('tv-unit')!, getFurniture('television')!];
    const base = { x: 10, z: 10, rotation: 0 };
    let top = { x: 10, z: 10, rotation: 0 };
    let from = base;
    for (let turn = 1; turn <= 4; turn += 1) {
      const to = { ...base, rotation: turn % 4 };
      top = followBase(tv, top, unit, from, to);
      from = to;
      const [inner, outer] = [footprint(tv, top), footprint(unit, to)];
      expect(inner.minX >= outer.minX && inner.maxX <= outer.maxX, `turn ${turn}`).toBe(true);
      expect(inner.minZ >= outer.minZ && inner.maxZ <= outer.maxZ, `turn ${turn}`).toBe(true);
    }
    expect(top).toEqual({ x: 10, z: 10, rotation: 0 });
  });

  it('turns on the spot, and is back after four turns', () => {
    selectPiece('house-plant-hall');
    const before = inDraft('house-plant-hall')!.at;
    for (let turn = 0; turn < 4; turn += 1) turnPiece();
    expect(inDraft('house-plant-hall')!.at).toEqual(before);
  });

  it('turns what hangs on a wall towards the wall that is near', () => {
    const hood = getFurniture('extractor-hood')!;
    // By the north wall, and by the west one.
    expect(placementAt(hood, { x: 2, z: -2.6 }, 1, STARTER_STRUCTURE)).toMatchObject({
      z: 0,
      rotation: 0,
    });
    expect(placementAt(hood, { x: -4.5, z: 2 }, 0, STARTER_STRUCTURE)).toMatchObject({
      x: 0,
      rotation: 1,
    });
    // Too far from any of them it stays under the pointer.
    expect(placementAt(hood, { x: 2, z: 1 }, 0, STARTER_STRUCTURE).z).toBeGreaterThan(10);
  });
});

describe('buying, storing and selling', () => {
  beforeEach(() => void openHomeEditor());

  it('offers a free place, and only counts a piece once it is put down', () => {
    buyPiece('armchair-green');
    expect(editor().carry?.issue).toBeNull();
    expect(editor().draft).toBe(ITEMS);
    dropCarry();
    expect(editorModule.editorTicket(editor())).toMatchObject({ total: 17_900 });
    removePiece('sell');
    expect(editorModule.editorTicket(editor()).total).toBe(0);
  });

  it('finds a place for a piece on a table, and none without one', () => {
    const lamp = { id: 'lamp', sku: 'table-lamp' };
    expect(findFreePlace(lamp, home(ITEMS))).not.toBeNull();
    expect(findFreePlace(lamp, home([]))).toBeNull();
  });

  it('offers a place that leaves every other piece within reach', () => {
    // The nearest free place to the middle would shut in the chairs of the table.
    for (const { sku } of FURNITURE) {
      const at = findFreePlace({ id: 'tried', sku }, home(ITEMS));
      if (!at) continue;
      const items = [...ITEMS, { id: 'tried', sku, at, paidCoins: 1 }];
      expect([...homeIssues(home(items))], sku).toEqual([]);
    }
  });

  it('sells what was paid for, and only stores what is the landlord’s', () => {
    selectPiece(CHAIR.id);
    removePiece('sell');
    expect(inDraft(CHAIR.id)).toBeUndefined();
    expect(editorModule.editorTicket(editor()).total).toBe(-4_745);

    selectPiece('house-sofa');
    removePiece('sell');
    expect(inDraft('house-sofa')!.at).not.toBeNull();
    removePiece('store');
    expect(inDraft('house-sofa')!.at).toBeNull();
    takeOutPiece('house-sofa');
    expect(editor().carry).toMatchObject({ id: 'house-sofa', issue: null });
  });

  it('stores what stood on a piece that goes', () => {
    selectPiece('house-tv-unit');
    removePiece('store');
    expect(inDraft('house-tv')!.at).toBeNull();
    expect(editor().issues.size).toBe(0);
  });

  it('asks before throwing changes away, and forgets them all', () => {
    requestDiscard();
    expect(getHomeEditor()).toBeNull();
    openHomeEditor();
    selectPiece(CHAIR.id);
    removePiece('sell');
    requestDiscard();
    expect(editor().step).toBe('discard');
    editorModule.closeHomeEditor();
    expect(useGameStore.getState().home!.items).toBe(ITEMS);
  });
});

describe('paying the ticket', () => {
  const send = vi.fn(() => true);
  const saved = (requestId: string): HomeSavedServerMessage => ({
    type: 'home-saved',
    requestId,
    revision: 8,
    coinsAfter: 104_745,
    items: STARTER_HOME_ITEMS.map((item) => ({ ...item })),
    structure: STARTER_STRUCTURE,
    delivery: null,
  });
  const firstRequest = () => send.mock.calls[0]! as unknown as [{ requestId: string }];

  beforeEach(() => {
    send.mockClear();
    openHomeEditor();
    selectPiece(CHAIR.id);
    removePiece('sell');
  });

  it('sends the changes and the total seen, once', () => {
    payTicket(send);
    payTicket(send);
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith({
      requestId: expect.any(String),
      revision: 7,
      expectedTotal: -4_745,
      changes: { moves: [], sells: [CHAIR.id], buys: [] },
    });
  });

  it('shows the saved home and balance, and closes', () => {
    payTicket(send);
    homeSaved(saved(firstRequest()[0].requestId));
    expect(getHomeEditor()).toBeNull();
    expect(useGameStore.getState()).toMatchObject({ coins: 104_745, gems: 3 });
    expect(useGameStore.getState().home).toMatchObject({ layoutRevision: 8 });
  });

  it('keeps the id of a try without an answer, and a new one after another change', () => {
    payTicket(send);
    vi.advanceTimersByTime(HOME_SAVE_TIMEOUT_MS);
    expect(editor().save).toMatchObject({ saving: false, error: 'editor.error.timeout' });
    payTicket(send);
    const ids = () =>
      (send.mock.calls as unknown as [{ requestId: string }][]).map(
        ([request]) => request.requestId,
      );
    expect(ids()[1]).toBe(ids()[0]);
    homeSaveRejected({ type: 'home-save-rejected', requestId: ids()[0]!, code: 'price-changed' });
    expect(editor().save).toMatchObject({ saving: false, error: 'editor.error.price-changed' });
    selectPiece('house-plant-hall');
    removePiece('store');
    payTicket(send);
    expect(ids()[2]).not.toBe(ids()[0]);
  });

  it('pays for the assembly that is ticked, one piece at a time (TASK-084)', () => {
    const before = useGameStore.getState().home!.items;
    for (const sku of ['dining-chair', 'dining-chair', 'toaster']) {
      buyPiece(sku);
      expect(dropCarry(), sku).toBe(true);
    }
    const [first, second] = editorTicket(editor()).assembly;
    expect([first, second]).toMatchObject([
      { sku: 'dining-chair', coins: 1_000, isOrdered: false },
      { sku: 'dining-chair', coins: 1_000, isOrdered: false },
    ]);
    const without = editorTicket(editor()).total;
    payTicket(send);
    vi.advanceTimersByTime(HOME_SAVE_TIMEOUT_MS);
    orderAssembly(second!.id, true);
    // It is another ticket, so the first try cannot answer for this one.
    expect(editor().save).toBeNull();
    payTicket(send);
    const [, request] = send.mock.calls as unknown as [
      [{ expectedTotal: number; changes: { assembly?: number[] } }],
    ][];
    expect(request![0]).toMatchObject({
      expectedTotal: without + 1_000,
      changes: { assembly: [1] },
    });
    // Nothing changes while it is being paid, nor on what is not new.
    orderAssembly(second!.id, false);
    expect(editorTicket(editor()).total).toBe(without + 1_000);
    expect(useGameStore.getState().home!.items).toBe(before);
  });

  it('sends the same payment again when the connection comes back, and only then', () => {
    resumeSave(send);
    expect(send).not.toHaveBeenCalled();
    payTicket(send);
    resumeSave(send);
    expect(send).toHaveBeenCalledTimes(2);
    expect(send.mock.calls[1]).toEqual(send.mock.calls[0]);
    homeSaved(saved(firstRequest()[0].requestId));
    resumeSave(send);
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('pays for the works, and shows them done after a moment in black (TASK-077)', async () => {
    const structure = coverFloor(STARTER_STRUCTURE, [0, 1], 'm');
    editorModule.setStructure(structure);
    payTicket(send);
    expect(send.mock.calls[0]).toEqual([
      expect.objectContaining({
        changes: expect.objectContaining({ structure: { floor: expect.any(String) } }),
      }),
    ]);
    homeSaved({ ...saved(firstRequest()[0].requestId), structure });
    expect(getHomeEditor()).toBeNull();
    expect(useGameStore.getState().home!.structure).toBe(structure);
    expect(useWorldStore.getState().cover).toBe('black');
    await vi.advanceTimersByTimeAsync(2_000);
    expect(useWorldStore.getState().cover).toBe('clear');
  });

  it('does not send more than the room reads', () => {
    // A different finish in every cell cannot be written in less.
    const codes = 'abcdefghijklmnopq';
    const mixed = Array.from({ length: 1040 }, (_, index) => codes[(index * 7) % 17]!).join('');
    editorModule.setStructure({
      wallsX: STARTER_STRUCTURE.wallsX,
      wallsZ: STARTER_STRUCTURE.wallsZ,
      floor: mixed,
      facesX: STARTER_STRUCTURE.facesX,
      facesZ: STARTER_STRUCTURE.facesZ,
    });
    payTicket(send);
    expect(send).toHaveBeenCalledTimes(1);
    for (let index = 0; index < 74 - 28; index += 1) {
      buyPiece('table-lamp');
      dropCarry();
    }
    // Every piece moved and as many bought, besides.
    const editorNow = editor();
    useWorldStore.getState().setHomeEditor({
      ...editorNow,
      before: { ...editorNow.before, items: [] },
      draft: Array.from({ length: 74 }, (_, index) => ({
        ...CHAIR,
        sku: 'kitchen-wall-unit',
        id: `new-${index}`,
      })),
      structure: {
        ...editorNow.structure,
        wallsX: 'w.'.repeat(500),
        wallsZ: 'w.'.repeat(507),
        facesX: mixed,
        facesZ: mixed,
      },
      save: null,
    });
    payTicket(send);
    expect(send).toHaveBeenCalledTimes(1);
    expect(editor().save).toMatchObject({ saving: false, error: 'editor.error.too-big' });
  });

  it('says so when there is no connection', () => {
    payTicket(() => false);
    expect(editor().save).toMatchObject({ saving: false, error: 'editor.offline' });
  });
});

describe('the flat the player walks in', () => {
  it('has the furniture of the account, and the starter one until it is known', () => {
    expect(findInteractable(CHAIR.id)?.type).toBe('chair');
    expect(getActiveHouse()).toBe(getActiveHouse());
    expect([...homeIssues(home(ITEMS))]).toEqual([]);
    useGameStore.setState({ home: undefined });
    expect(getActiveHouse()).toBe(STARTER_HOUSE);
    useWorldStore.setState({ mapId: 'mall' });
    expect(findInteractable(CHAIR.id)).toBeNull();
  });
});
