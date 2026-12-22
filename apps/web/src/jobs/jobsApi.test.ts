import type { SupabaseClient } from '@supabase/supabase-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const from = vi.fn();
const accountLoaded = vi.fn(async () => {});
vi.mock('../account/accountPersistence', () => ({ accountLoaded: () => accountLoaded() }));
vi.mock('../auth/client', () => ({
  getSupabaseClient: () => ({ from }),
  isAuthConfigured: () => true,
}));

const { useGameStore } = await import('../state/useGameStore');
const { useAuthStore } = await import('../auth/useAuthStore');
const { parseJob, parsePayslipRow, receivePayslip, refreshJob, takeJob } =
  await import('./jobsApi');

const ROW = { career_id: 'health', level: 2, month_seconds: 7200, months_at_level: 1 };
const JOB = { careerId: 'health', level: 2, monthSeconds: 7200, monthsAtLevel: 1 };

/** Answers the `character_jobs` read. */
function jobRead(response: { data: unknown; error: unknown }) {
  const query = { select: () => query, eq: () => query, maybeSingle: async () => response };
  from.mockReturnValue(query);
}

beforeEach(() => {
  from.mockReset();
  useGameStore.getState().resetWallet();
  useAuthStore.setState({ userId: 'u1' });
});

describe('parsing database rows', () => {
  it('reads a job and refuses unknown careers, levels and times', () => {
    expect(parseJob(ROW)).toEqual(JOB);
    expect(parseJob(null)).toBeNull();
    expect(parseJob({ ...ROW, career_id: 'piracy' })).toBeNull();
    expect(parseJob({ ...ROW, level: 9 })).toBeNull();
    expect(parseJob({ ...ROW, month_seconds: 'long' })).toBeNull();
  });

  it('reads a payslip and refuses a broken amount', () => {
    const row = { ...ROW, id: 'p1', net_coins: 4444, created_at: '2026-12-20T10:00:00Z' };
    expect(parsePayslipRow(row)).toEqual({
      careerId: 'health',
      level: 2,
      id: 'p1',
      netCoins: 4444,
      createdAt: '2026-12-20T10:00:00Z',
    });
    expect(parsePayslipRow({ ...row, net_coins: 1.5 })).toBeNull();
  });
});

describe('takeJob', () => {
  it('sends only the career and returns the new job', async () => {
    const rpc = vi.fn(async () => ({
      data: { ...ROW, level: 1, month_seconds: 0, months_at_level: 0 },
      error: null,
    }));
    const job = await takeJob({ rpc } as unknown as SupabaseClient, 'health');
    expect(rpc).toHaveBeenCalledWith('take_job', { p_career_id: 'health' });
    expect(job).toEqual({ careerId: 'health', level: 1, monthSeconds: 0, monthsAtLevel: 0 });
  });

  it('returns null when the server refuses or is unreachable', async () => {
    const refused = { rpc: async () => ({ data: null, error: { message: 'no_profile' } }) };
    const down = { rpc: async () => Promise.reject(new Error('down')) };
    expect(await takeJob(refused as unknown as SupabaseClient, 'health')).toBeNull();
    expect(await takeJob(down as unknown as SupabaseClient, 'health')).toBeNull();
  });
});

describe('refreshJob', () => {
  it('stores the job, or null without one', async () => {
    jobRead({ data: ROW, error: null });
    expect(await refreshJob()).toBe(true);
    expect(useGameStore.getState().job).toEqual(JOB);
    jobRead({ data: null, error: null });
    await refreshJob();
    expect(useGameStore.getState().job).toBeNull();
  });

  it('keeps the job unknown when the read fails', async () => {
    jobRead({ data: null, error: { message: 'down' } });
    expect(await refreshJob()).toBe(false);
    expect(useGameStore.getState().job).toBeUndefined();
  });

  it('drops an answer that arrives after the account changed', async () => {
    jobRead({ data: ROW, error: null });
    const read = refreshJob();
    useAuthStore.setState({ userId: null });
    await read;
    expect(useGameStore.getState().job).toBeUndefined();
  });
});

describe('receivePayslip', () => {
  it('takes the balance from the server, keeps gems and queues the payslip', async () => {
    jobRead({ data: ROW, error: null });
    useGameStore.getState().setWallet({ coins: 1, gems: 17 });
    const payslip = {
      careerId: 'health',
      level: 1,
      netCoins: 145_000,
      newLevel: 2,
      coinsAfter: 345_000,
    };
    await receivePayslip({ type: 'payslip', ...payslip });
    expect(useGameStore.getState()).toMatchObject({ coins: 345_000, gems: 17, payslip });
    useGameStore.getState().resetWallet();
    expect(useGameStore.getState().payslip).toBeNull();
  });

  it('waits for a wallet read that started before the payment', async () => {
    jobRead({ data: ROW, error: null });
    // The account read finishes later and brings the balance from before the payday.
    accountLoaded.mockImplementationOnce(async () => {
      await Promise.resolve();
      useGameStore.getState().setWallet({ coins: 200_000, gems: 0 });
    });
    await receivePayslip({
      type: 'payslip',
      careerId: 'health',
      level: 1,
      netCoins: 145_000,
      newLevel: null,
      coinsAfter: 345_000,
    });
    expect(useGameStore.getState().coins).toBe(345_000);
  });
});
