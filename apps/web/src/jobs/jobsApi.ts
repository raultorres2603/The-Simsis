import { getJobLevel, isCareerId, type CareerId, type JobLevel } from '@the-simsis/game-config';
import type { PayslipServerMessage } from '@the-simsis/game-types';
import type { SupabaseClient } from '@supabase/supabase-js';
import { accountLoaded } from '../account/accountPersistence';
import { getSupabaseClient } from '../auth/client';
import { useAuthStore } from '../auth/useAuthStore';
import { useGameStore } from '../state/useGameStore';

/**
 * Job reads and the `take_job` call (TASK-071). The browser never reports time worked or pay: the
 * database measures it and the room delivers the payslip.
 */

export interface CharacterJob {
  careerId: CareerId;
  level: JobLevel;
  /** Time worked towards the next payday. */
  monthSeconds: number;
  /** Paid months at this level, towards the promotion. */
  monthsAtLevel: number;
}

export interface PayslipRow {
  id: string;
  careerId: CareerId;
  level: JobLevel;
  netCoins: number;
  createdAt: string;
}

const PAYSLIP_HISTORY = 5;

/** The career and level of a database row, or null when this build does not know them. */
function parsePosition(
  value: unknown,
): { row: Record<string, unknown>; careerId: CareerId; level: JobLevel } | null {
  if (typeof value !== 'object' || value === null) return null;
  const row = value as Record<string, unknown>;
  if (!isCareerId(row.career_id)) return null;
  const level = getJobLevel(row.career_id, Number(row.level))?.level;
  return level ? { row, careerId: row.career_id, level } : null;
}

export function parseJob(value: unknown): CharacterJob | null {
  const position = parsePosition(value);
  if (!position) return null;
  const { row, careerId, level } = position;
  const { month_seconds, months_at_level } = row;
  if (!Number.isSafeInteger(month_seconds) || !Number.isSafeInteger(months_at_level)) return null;
  return {
    careerId,
    level,
    monthSeconds: month_seconds as number,
    monthsAtLevel: months_at_level as number,
  };
}

export function parsePayslipRow(value: unknown): PayslipRow | null {
  const position = parsePosition(value);
  if (!position) return null;
  const { row, careerId, level } = position;
  const { id, created_at, net_coins } = row;
  if (
    typeof id !== 'string' ||
    typeof created_at !== 'string' ||
    !Number.isSafeInteger(net_coins)
  ) {
    return null;
  }
  return { id, careerId, level, netCoins: net_coins as number, createdAt: created_at };
}

/** The account's job, `null` without one. Throws when the read fails. */
export async function loadJob(
  client: SupabaseClient,
  userId: string,
): Promise<CharacterJob | null> {
  const { data, error } = await client
    .from('character_jobs')
    .select('career_id, level, month_seconds, months_at_level')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw error;
  return parseJob(data);
}

/** The newest payslips first. Throws when the read fails. */
export async function loadPayslips(client: SupabaseClient, userId: string): Promise<PayslipRow[]> {
  const { data, error } = await client
    .from('payslips')
    .select('id, career_id, level, net_coins, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(PAYSLIP_HISTORY);
  if (error) throw error;
  return ((data ?? []) as unknown[])
    .map(parsePayslipRow)
    .filter((row): row is PayslipRow => row !== null);
}

/** Starts a career at its first level; `null` when the server refused or could not be reached. */
export async function takeJob(
  client: Pick<SupabaseClient, 'rpc'>,
  careerId: CareerId,
): Promise<CharacterJob | null> {
  try {
    const { data, error } = await client.rpc('take_job', { p_career_id: careerId });
    return error ? null : parseJob(data);
  } catch {
    return null;
  }
}

/** Reads the signed-in account's job into the store. Returns false when it could not be read. */
export async function refreshJob(): Promise<boolean> {
  const userId = useAuthStore.getState().userId;
  if (!userId) return false;
  try {
    const job = await loadJob(getSupabaseClient(), userId);
    // The account can change while the read is in flight.
    if (useAuthStore.getState().userId === userId) useGameStore.getState().setJob(job);
    return true;
  } catch {
    return false;
  }
}

/** The room says a month was paid: show the new balance and the payslip. */
export async function receivePayslip(message: PayslipServerMessage): Promise<void> {
  const { type: _type, ...payslip } = message;
  const userId = useAuthStore.getState().userId;
  // At sign-in the wallet may have been read just before this payment and arrive after it.
  await accountLoaded();
  if (useAuthStore.getState().userId !== userId) return;
  const store = useGameStore.getState();
  store.setWallet({ coins: payslip.coinsAfter, gems: store.gems });
  store.setPayslip(payslip);
  void refreshJob();
}
