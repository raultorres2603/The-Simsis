import { STARTER_STRUCTURE } from '@the-simsis/game-config';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const from = vi.fn();
const rpc = vi.fn();
const accountLoaded = vi.fn(async () => {});
vi.mock('../account/accountPersistence', () => ({ accountLoaded: () => accountLoaded() }));
vi.mock('../auth/client', () => ({
  getSupabaseClient: () => ({ from, rpc }),
  isAuthConfigured: () => true,
}));

const { useGameStore } = await import('../state/useGameStore');
const { useAuthStore } = await import('../auth/useAuthStore');
const { setHomeDelivery } = await import('./homeDelivery');
const { parseHome, refreshChangedHome, refreshHome } = await import('./homeApi');

const ROW = {
  building: 3,
  unit: 2,
  square_metres: 65,
  rent_coins: 89_000,
  layout_revision: 2,
  structure: STARTER_STRUCTURE,
};
const ITEM_ID = '00000000-0000-4000-8000-000000000001';
const ITEM_ROWS = [
  { id: ITEM_ID, sku: 'plant', x: 3, z: 4, rotation: 1, paid_coins: 3_995 },
  {
    id: ITEM_ID.replace('1', '2'),
    sku: 'toilet',
    x: null,
    z: null,
    rotation: null,
    paid_coins: null,
  },
];
const STREET = [
  { building: 3, unit: 2, display_name: 'Ana' },
  { building: 4, unit: 1, display_name: 'Bea' },
];
const HOME = {
  building: 3,
  unit: 2,
  squareMetres: 65,
  rentCoins: 89_000,
  residents: [
    { building: 3, unit: 2, name: 'Ana' },
    { building: 4, unit: 1, name: 'Bea' },
  ],
  layoutRevision: 2,
  items: [
    { id: ITEM_ID, sku: 'plant', at: { x: 3, z: 4, rotation: 1 }, paidCoins: 3_995 },
    { id: ITEM_ID.replace('1', '2'), sku: 'toilet', at: null, paidCoins: null },
  ],
  structure: STARTER_STRUCTURE,
  delivery: null,
};

function answers(
  home: object,
  street: object,
  items: unknown = ITEM_ROWS,
  delivery: unknown = null,
) {
  const query = {
    select: () => query,
    eq: () => query,
    maybeSingle: async () => home,
    order: async () => ({ data: items, error: null }),
  };
  from.mockReturnValue(query);
  rpc.mockImplementation(async (name: string) =>
    name === 'home_delivery' ? { data: delivery, error: null } : street,
  );
}

beforeEach(() => {
  useGameStore.getState().resetWallet();
  useAuthStore.setState({ userId: 'u1' });
});

describe('parseHome', () => {
  it('reads the address, the rent and the neighbours', () => {
    expect(parseHome(ROW, STREET, ITEM_ROWS)).toEqual(HOME);
  });

  it('refuses an impossible address and skips broken neighbours', () => {
    expect(parseHome(null, STREET, ITEM_ROWS)).toBeNull();
    expect(parseHome({ ...ROW, unit: 6 }, STREET, ITEM_ROWS)).toBeNull();
    expect(parseHome({ ...ROW, rent_coins: 1.5 }, STREET, ITEM_ROWS)).toBeNull();
    expect(parseHome(ROW, STREET, [{ ...ITEM_ROWS[0], x: 99 }])).toBeNull();
    expect(parseHome({ ...ROW, structure: null }, STREET, ITEM_ROWS)).toBeNull();
    expect(parseHome(ROW, STREET, null)).toBeNull();
    expect(parseHome(ROW, [null, { building: 3 }, STREET[0]], [])?.residents).toHaveLength(1);
    expect(parseHome(ROW, null, [])?.residents).toEqual([]);
  });
});

describe('refreshHome', () => {
  it('stores the home and forgets it with the account', async () => {
    answers({ data: ROW, error: null }, { data: STREET, error: null });
    expect(await refreshHome()).toBe(true);
    expect(rpc).toHaveBeenCalledWith('street_residents');
    expect(useGameStore.getState().home).toEqual(HOME);
    useGameStore.getState().resetWallet();
    expect(useGameStore.getState().home).toBeUndefined();
  });

  it('waits for the first sign-in to create the profile that gets the home', async () => {
    answers({ data: null, error: null }, { data: [], error: null });
    accountLoaded.mockImplementationOnce(async () => {
      answers({ data: ROW, error: null }, { data: STREET, error: null });
    });
    expect(await refreshHome()).toBe(true);
    expect(useGameStore.getState().home).toEqual(HOME);
  });

  it('keeps the last known home when a read fails', async () => {
    answers({ data: ROW, error: null }, { data: STREET, error: null });
    await refreshHome();
    answers({ data: ROW, error: null }, { data: null, error: { message: 'down' } });
    expect(await refreshHome()).toBe(false);
    expect(useGameStore.getState().home).toEqual(HOME);
  });

  it('keeps the furniture of a save that finished during the read, and does not build it twice', async () => {
    answers({ data: ROW, error: null }, { data: STREET, error: null });
    await refreshHome();
    const { home } = useGameStore.getState();
    await refreshHome();
    expect(useGameStore.getState().home!.items).toBe(home!.items);
    useGameStore.getState().setHome({ ...home!, layoutRevision: 3, items: [] });
    await refreshHome();
    expect(useGameStore.getState().home).toMatchObject({ layoutRevision: 3, items: [] });
  });

  it('keeps the opening of the door that arrived during the read (TASK-082)', async () => {
    const visit = (elapsedMs: number | null) => ({
      arrivesInMs: 0,
      elapsedMs,
      items: [{ id: ITEM_ID, readyInMs: elapsedMs === null ? null : 30_000 }],
    });
    const home = [{ data: ROW, error: null }, { data: STREET, error: null }, ITEM_ROWS] as const;
    answers(...home, visit(null));
    await refreshHome();
    expect(useGameStore.getState().home!.delivery).toMatchObject({ startedAt: null });
    setHomeDelivery(visit(0));
    const { delivery } = useGameStore.getState().home!;
    await refreshHome();
    expect(useGameStore.getState().home!.delivery).toBe(delivery);
    // A later read says where they are by now, or that they have left.
    answers(...home, visit(9_000));
    await refreshHome();
    expect(Date.now() - useGameStore.getState().home!.delivery!.startedAt!).toBeCloseTo(9_000, -2);
    answers(...home);
    await refreshHome();
    expect(useGameStore.getState().home!.delivery).toBeNull();
    answers(...home, { items: 3 });
    expect(await refreshHome()).toBe(false);
  });

  it('drops an answer that arrives after the account changed', async () => {
    answers({ data: ROW, error: null }, { data: STREET, error: null });
    const read = refreshHome();
    useAuthStore.setState({ userId: null });
    await read;
    expect(useGameStore.getState().home).toBeUndefined();
  });
});

describe('refreshChangedHome', () => {
  /** Answers each table; `during` runs while the balance is being read. */
  function tables(coins: number, during = () => {}) {
    answers({ data: ROW, error: null }, { data: STREET, error: null });
    const rest = from();
    const wallet = {
      select: () => wallet,
      eq: () => wallet,
      maybeSingle: async () => {
        during();
        return { data: { coins }, error: null };
      },
    };
    from.mockImplementation((table: string) => (table === 'wallets' ? wallet : rest));
  }

  it('reads the furniture and the money another window moved', async () => {
    useGameStore.getState().setWallet({ coins: 200_000, gems: 7 });
    tables(182_100);
    await refreshChangedHome();
    expect(useGameStore.getState()).toMatchObject({ coins: 182_100, gems: 7 });
    expect(useGameStore.getState().home).toEqual(HOME);
  });

  it('keeps a balance that arrived during the read', async () => {
    useGameStore.getState().setWallet({ coins: 200_000, gems: 7 });
    tables(182_100, () => useGameStore.getState().setWallet({ coins: 150_000, gems: 7 }));
    await refreshChangedHome();
    expect(useGameStore.getState().coins).toBe(150_000);
  });
});
