import { getJobLevel, isCareerId, type CareerId, type JobLevel } from '@the-simsis/game-config';
import type { PayslipServerMessage } from '@the-simsis/game-types';
import type { SupabaseClient } from '@supabase/supabase-js';
import { accountLoaded } from '../account/accountPersistence';
import { getSupabaseClient } from '../auth/client';
import { useAuthStore } from '../auth/useAuthStore';
import { useGameStore } from '../state/useGameStore';

/**
 * Job reads and the `take_job` and `promote_job` calls (TASK-071, TASK-072). The browser never
 * reports time worked or pay: the database measures it and the room delivers the payslip.
 */

export interface CharacterJob {
  careerId: CareerId;
  level: JobLevel;
  /** Time worked towards the next payday. */
  monthSeconds: number;
}

export interface PayslipRow {
  id: string;
  careerId: CareerId;
  level: JobLevel;
  netCoins: number;
  rentCoins: number;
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
  const { month_seconds } = row;
  if (!Number.isSafeInteger(month_seconds)) return null;
  return { careerId, level, monthSeconds: month_seconds as number };
}

export function parsePayslipRow(value: unknown): PayslipRow | null {
  const position = parsePosition(value);
  if (!position) return null;
  const { row, careerId, level } = position;
  const { id, created_at, net_coins, rent_coins } = row;
  if (
    typeof id !== 'string' ||
    typeof created_at !== 'string' ||
    !Number.isSafeInteger(net_coins) ||
    !Number.isSafeInteger(rent_coins)
  ) {
    return null;
  }
  return {
    id,
    careerId,
    level,
    netCoins: net_coins as number,
    rentCoins: rent_coins as number,
    createdAt: created_at,
  };
}

/** The account's job, `null` without one. Throws when the read fails. */
export async function loadJob(
  client: SupabaseClient,
  userId: string,
): Promise<CharacterJob | null> {
  const { data, error } = await client
    .from('character_jobs')
    .select('career_id, level, month_seconds')
    .eq('user_id', userId)
    .maybeSingle();
  if (error) throw error;
  return parseJob(data);
}

/** The newest payslips first. Throws when the read fails. */
export async function loadPayslips(client: SupabaseClient, userId: string): Promise<PayslipRow[]> {
  const { data, error } = await client
    .from('payslips')
    .select('id, career_id, level, net_coins, rent_coins, created_at')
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

export type PromotionResult =
  { ok: true; job: CharacterJob } | { ok: false; code: 'insufficient_gems' | 'failed' };

/**
 * Buys the next position with gems. The request names the position, so sending it twice cannot buy
 * two. After any failure the job and the balance are read again: the reply may have been lost.
 */
export async function promoteJob(
  client: SupabaseClient,
  job: CharacterJob,
  expectedGems: number,
): Promise<PromotionResult> {
  const userId = useAuthStore.getState().userId;
  let code: 'insufficient_gems' | 'failed' = 'failed';
  try {
    const { data, error } = await client.rpc('promote_job', {
      p_career_id: job.careerId,
      p_level: job.level + 1,
      p_expected_gems: expectedGems,
    });
    const promoted = error ? null : parseJob(data);
    const gems = (data as { gems_after?: unknown } | null)?.gems_after;
    if (promoted && Number.isSafeInteger(gems)) {
      const store = useGameStore.getState();
      if (useAuthStore.getState().userId === userId) {
        store.setWallet({ coins: store.coins, gems: gems as number });
        store.setJob(promoted);
      }
      return { ok: true, job: promoted };
    }
    if (error?.message === 'insufficient_gems') code = 'insufficient_gems';
  } catch {
    // Unreachable: read the real state below.
  }
  if (userId) await Promise.all([refreshJob(), refreshGems(client, userId)]);
  return { ok: false, code };
}

async function refreshGems(client: SupabaseClient, userId: string): Promise<void> {
  try {
    const { data } = await client
      .from('wallets')
      .select('gems')
      .eq('user_id', userId)
      .maybeSingle();
    const gems = (data as { gems?: unknown } | null)?.gems;
    if (!Number.isSafeInteger(gems) || useAuthStore.getState().userId !== userId) return;
    const store = useGameStore.getState();
    store.setWallet({ coins: store.coins, gems: gems as number });
  } catch {
    // The balance on screen stays; the next sign-in reads it again.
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
