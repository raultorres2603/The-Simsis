import { isHomeAddress } from '@the-simsis/game-config';
import type { SupabaseClient } from '@supabase/supabase-js';
import { accountLoaded } from '../account/accountPersistence';
import { getSupabaseClient } from '../auth/client';
import { useAuthStore } from '../auth/useAuthStore';
import { useGameStore } from '../state/useGameStore';

/** The account's home and its street (TASK-073). Read-only: the database hands out the addresses. */

export interface Resident {
  building: number;
  unit: number;
  name: string;
}

export interface HomeState {
  building: number;
  unit: number;
  squareMetres: number;
  /** Per game month, in euro cents. */
  rentCoins: number;
  /** Everyone on the street, the player included. */
  residents: readonly Resident[];
}

export function parseHome(row: unknown, residents: unknown): HomeState | null {
  if (typeof row !== 'object' || row === null) return null;
  const { building, unit, square_metres, rent_coins } = row as Record<string, unknown>;
  if (
    !isHomeAddress(building, unit) ||
    !Number.isSafeInteger(square_metres) ||
    !Number.isSafeInteger(rent_coins)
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
  };
}

/** Throws when either read fails. */
export async function loadHome(client: SupabaseClient, userId: string): Promise<HomeState | null> {
  const [home, street] = await Promise.all([
    client
      .from('homes')
      .select('building, unit, square_metres, rent_coins')
      .eq('user_id', userId)
      .maybeSingle(),
    client.rpc('street_residents'),
  ]);
  if (home.error) throw home.error;
  if (street.error) throw street.error;
  return parseHome(home.data, street.data);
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
    if (useAuthStore.getState().userId === userId) useGameStore.getState().setHome(home);
    return home !== null;
  } catch {
    return false;
  }
}
