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
const { parseJob, parsePayslipRow, promoteJob, receivePayslip, refreshJob, takeJob } =
  await import('./jobsApi');

const ROW = { career_id: 'health', level: 2, month_seconds: 7200 };
const JOB = { careerId: 'health', level: 2, monthSeconds: 7200 };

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
    const row = {
      ...ROW,
      id: 'p1',
      net_coins: 4444,
      rent_coins: 89,
      created_at: '2026-12-20T10:00:00Z',
    };
    expect(parsePayslipRow(row)).toEqual({
      careerId: 'health',
      level: 2,
      id: 'p1',
      netCoins: 4444,
      rentCoins: 89,
      createdAt: '2026-12-20T10:00:00Z',
    });
    expect(parsePayslipRow({ ...row, net_coins: 1.5 })).toBeNull();
  });
});

describe('takeJob', () => {
  it('sends only the career and returns the new job', async () => {
    const rpc = vi.fn(async () => ({
      data: { ...ROW, level: 1, month_seconds: 0 },
      error: null,
    }));
    const job = await takeJob({ rpc } as unknown as SupabaseClient, 'health');
    expect(rpc).toHaveBeenCalledWith('take_job', { p_career_id: 'health' });
    expect(job).toEqual({ careerId: 'health', level: 1, monthSeconds: 0 });
  });

  it('returns null when the server refuses or is unreachable', async () => {
    const refused = { rpc: async () => ({ data: null, error: { message: 'no_profile' } }) };
    const down = { rpc: async () => Promise.reject(new Error('down')) };
    expect(await takeJob(refused as unknown as SupabaseClient, 'health')).toBeNull();
    expect(await takeJob(down as unknown as SupabaseClient, 'health')).toBeNull();
  });
});

describe('promoteJob', () => {
  const job = { careerId: 'health', level: 2, monthSeconds: 7200 } as const;

  it('names the position it buys and shows the new job and gems', async () => {
    useGameStore.getState().setWallet({ coins: 500, gems: 45 });
    const rpc = vi.fn(async () => ({
      data: { ...ROW, level: 3, gems_after: 15 },
      error: null,
    }));
    const result = await promoteJob({ rpc } as unknown as SupabaseClient, job, 30);
    expect(rpc).toHaveBeenCalledWith('promote_job', {
      p_career_id: 'health',
      p_level: 3,
      p_expected_gems: 30,
    });
    expect(result).toEqual({ ok: true, job: { ...JOB, level: 3 } });
    expect(useGameStore.getState()).toMatchObject({
      coins: 500,
      gems: 15,
      job: { ...JOB, level: 3 },
    });
  });

  it('reads the job and the gems again when the reply was lost', async () => {
    useGameStore.getState().setWallet({ coins: 500, gems: 45 });
    // The database did promote: only the answer never arrived.
    jobRead({ data: { ...ROW, level: 3, gems: 15 }, error: null });
    const client = { rpc: async () => Promise.reject(new Error('down')), from };
    const result = await promoteJob(client as unknown as SupabaseClient, job, 30);
    expect(result).toEqual({ ok: false, code: 'failed' });
    expect(useGameStore.getState()).toMatchObject({
      coins: 500,
      gems: 15,
      job: { ...JOB, level: 3 },
    });
  });

  it('tells a missing balance apart from other refusals', async () => {
    jobRead({ data: { ...ROW, gems: 0 }, error: null });
    const refuse = (message: string) =>
      ({
        rpc: async () => ({ data: null, error: { message } }),
        from,
      }) as unknown as SupabaseClient;
    expect(await promoteJob(refuse('insufficient_gems'), job, 30)).toEqual({
      ok: false,
      code: 'insufficient_gems',
    });
    expect(await promoteJob(refuse('position_changed'), job, 30)).toEqual({
      ok: false,
      code: 'failed',
    });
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
      rentCoins: 89_000,
      coinsAfter: 256_000,
    };
    await receivePayslip({ type: 'payslip', ...payslip });
    expect(useGameStore.getState()).toMatchObject({ coins: 256_000, gems: 17, payslip });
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
      rentCoins: 89_000,
      coinsAfter: 256_000,
    });
    expect(useGameStore.getState().coins).toBe(256_000);
  });
});
