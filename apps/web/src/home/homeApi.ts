import { isHomeAddress, type HomeDesign } from '@the-simsis/game-config';
import type { HomeItem } from '@the-simsis/game-types';
import { parseHomeDelivery, parseHomeItems, parseHomeStructure } from '@the-simsis/validation';
import type { SupabaseClient } from '@supabase/supabase-js';
import { accountLoaded } from '../account/accountPersistence';
import { getSupabaseClient } from '../auth/client';
import { useAuthStore } from '../auth/useAuthStore';
import { useGameStore } from '../state/useGameStore';
import { onThisClock, type DeliveryTimes } from './homeDelivery';

/**
 * The account's home, its furniture, its walls and its street (TASK-073, 076, 077). Read-only: the
 * database hands out the addresses, and the rest is saved through the room of the home.
 */

export interface Resident {
  building: number;
  unit: number;
  name: string;
}

export interface HomeState extends HomeDesign {
  building: number;
  unit: number;
  squareMetres: number;
  /** Per game month, in euro cents. */
  rentCoins: number;
  /** Everyone on the street, the player included. */
  residents: readonly Resident[];
  /** Goes up with every saved change of the furniture or the walls. */
  layoutRevision: number;
  /** What the workers bring (TASK-082). */
  delivery: DeliveryTimes | null;
}

/** Rows of `home_items` as the pieces the room sends. Null when any of them makes no sense. */
function parseItemRows(rows: unknown): HomeItem[] | null {
  if (!Array.isArray(rows)) return null;
  return parseHomeItems(
    rows.map((row: Record<string, unknown>) => ({
      id: row.id,
      sku: row.sku,
      at: row.x === null ? null : { x: row.x, z: row.z, rotation: row.rotation },
      paidCoins: row.paid_coins,
      ...(row.assembly_by ? { assembly: { by: row.assembly_by, done: row.assembly_done } } : {}),
    })),
  );
}

export function parseHome(
  row: unknown,
  residents: unknown,
  itemRows: unknown,
  visit: unknown = null,
): HomeState | null {
  if (typeof row !== 'object' || row === null) return null;
  const { building, unit, square_metres, rent_coins, layout_revision, ...rest } = row as Record<
    string,
    unknown
  >;
  const items = parseItemRows(itemRows);
  const structure = parseHomeStructure(rest.structure);
  const delivery = parseHomeDelivery(visit);
  if (
    !isHomeAddress(building, unit) ||
    !Number.isSafeInteger(square_metres) ||
    !Number.isSafeInteger(rent_coins) ||
    !Number.isSafeInteger(layout_revision) ||
    !items ||
    !structure ||
    delivery === undefined
  ) {
    return null;
  }
  return {
    building: building as number,
    unit: unit as number,
    squareMetres: square_metres as number,
    rentCoins: rent_coins as number,
    residents: (Array.isArray(residents) ? residents : []).flatMap((entry: unknown) => {
      const resident = entry as Record<string, unknown> | null;
      return isHomeAddress(resident?.building, resident?.unit) &&
        typeof resident?.display_name === 'string'
        ? [
            {
              building: resident.building as number,
              unit: resident.unit as number,
              name: resident.display_name,
            },
          ]
        : [];
    }),
    layoutRevision: layout_revision as number,
    items,
    structure,
    delivery: onThisClock(delivery),
  };
}

/** Throws when a read fails. */
async function loadHome(client: SupabaseClient, userId: string): Promise<HomeState | null> {
  const [home, street] = await Promise.all([
    client
      .from('homes')
      .select('building, unit, square_metres, rent_coins, layout_revision, structure')
      .eq('user_id', userId)
      .maybeSingle(),
    client.rpc('street_residents'),
  ]);
  if (home.error) throw home.error;
  if (street.error) throw street.error;
  // After the revision, never before: if a save falls between both reads the revision is the old one,
  // and the room's `home-layout` makes this browser read again.
  const [items, delivery] = await Promise.all([
    client
      .from('home_items')
      .select('id, sku, x, z, rotation, paid_coins, assembly_by, assembly_done')
      .eq('user_id', userId)
      .order('id'),
    client.rpc('home_delivery', { p_user: userId }),
  ]);
  if (items.error) throw items.error;
  if (delivery.error) throw delivery.error;
  return parseHome(home.data, street.data, items.data, delivery.data);
}

/** A save, or the opening of the door, can finish while a read is in flight: what is known is newer. */
function newerDelivery(read: HomeState, known: HomeState): DeliveryTimes | null {
  const opened = known.delivery?.startedAt != null && read.delivery?.startedAt === null;
  return known.layoutRevision > read.layoutRevision || opened ? known.delivery : read.delivery;
}

const boxState = ({ id, assembly }: HomeItem): string => `${id}${assembly?.by}${assembly?.done}`;

/** The pieces after a read. The same ones are kept as they are, so that nothing is built twice. */
function newerItems(read: HomeState, known: HomeState): HomeState['items'] {
  if (known.layoutRevision > read.layoutRevision) return known.items;
  // The steps of a box are saved without a new revision (TASK-084).
  const isSame = read.items.map(boxState).join() === known.items.map(boxState).join();
  return isSame ? known.items : read.items;
}

/** Reads the signed-in account's home into the store. Returns false when it could not be read. */
export async function refreshHome(): Promise<boolean> {
  const userId = useAuthStore.getState().userId;
  if (!userId) return false;
  // The first sign-in creates the profile, and the database gives it a home at that moment.
  await accountLoaded();
  try {
    const home = await loadHome(getSupabaseClient(), userId);
    // The account can change while the read is in flight.
    if (useAuthStore.getState().userId === userId) {
      const known = useGameStore.getState().home;
      // A save can finish while this read is in flight; and the same furniture is not built twice.
      const keep = home && known && known.layoutRevision >= home.layoutRevision;
      useGameStore.getState().setHome(
        keep
          ? {
              ...home,
              layoutRevision: known.layoutRevision,
              items: newerItems(home, known),
              structure: known.structure,
              delivery: newerDelivery(home, known),
            }
          : home,
      );
    }
    return home !== null;
  } catch {
    return false;
  }
}

/** Another window saved the home: reads the furniture, and the money that save moved. */
export async function refreshChangedHome(): Promise<void> {
  await Promise.all([refreshHome(), refreshCoins()]);
}

async function refreshCoins(): Promise<void> {
  const userId = useAuthStore.getState().userId;
  if (!userId) return;
  await accountLoaded();
  const { coins: shown } = useGameStore.getState();
  try {
    const { data } = await getSupabaseClient()
      .from('wallets')
      .select('coins')
      .eq('user_id', userId)
      .maybeSingle();
    const coins = (data as { coins?: unknown } | null)?.coins;
    const store = useGameStore.getState();
    // A payment or a payslip that arrived during the read is newer than it.
    if (store.coins !== shown || useAuthStore.getState().userId !== userId) return;
    if (Number.isSafeInteger(coins)) store.setWallet({ coins: coins as number, gems: store.gems });
  } catch {
    // The balance on screen stays; the next sign-in reads it again.
  }
}
