import { NEEDS_BALANCE } from '@the-simsis/game-config';
import { describe, expect, it } from 'vitest';
import type { NeedsSnapshot } from '../../state/useRoomStore';
import { displayNeeds, needHints, needRows } from './needsDisplay';

const snapshot: NeedsSnapshot = {
  values: { hunger: 50, thirst: 50, energy: 50 },
  activity: 'none',
  at: 1000,
  receivedAt: 10_000,
};

describe('needs display (TASK-055)', () => {
  it('extends the last snapshot with the shared rates while online', () => {
    const shown = displayNeeds(snapshot, 10_000 + 60_000, true);
    expect(shown.hunger).toBeCloseTo(50 - 100 / NEEDS_BALANCE.decayMinutes.hunger);
    expect(shown.thirst).toBeCloseTo(50 - 100 / NEEDS_BALANCE.decayMinutes.thirst);
  });

  it('does not decay offline, before the snapshot, or past one server step', () => {
    expect(displayNeeds(snapshot, 10_000 + 600_000, false)).toEqual(snapshot.values);
    expect(displayNeeds(snapshot, 5_000, true)).toEqual(snapshot.values);
    const capped = displayNeeds(snapshot, 10_000 + 10 * NEEDS_BALANCE.maxElapsedPerStepMs, true);
    const oneStep = displayNeeds(snapshot, 10_000 + NEEDS_BALANCE.maxElapsedPerStepMs, true);
    expect(capped).toEqual(oneStep);
  });

  it('holds a frozen snapshot still even after the socket is back online', () => {
    const frozen = { ...snapshot, frozen: true };
    expect(displayNeeds(frozen, 10_000 + 600_000, true)).toEqual(snapshot.values);
  });

  it('recovers energy while sleeping', () => {
    const shown = displayNeeds({ ...snapshot, activity: 'sleeping' }, 70_000, true);
    expect(shown.energy).toBeGreaterThan(50);
  });

  it('builds rows with text status bands that match the thresholds', () => {
    const rows = needRows({ hunger: 51, thirst: 24.2, energy: 0 });
    expect(rows.map((row) => [row.id, row.value, row.status])).toEqual([
      ['hunger', 51, 'normal'],
      // The band follows the number shown, so a displayed "25" never reads Critical.
      ['thirst', 25, 'low'],
      ['energy', 0, 'empty'],
    ]);
    expect(needRows({ hunger: 50, thirst: 25, energy: 100 })[0]!.status).toBe('low');
    expect(needRows({ hunger: 50, thirst: 23.5, energy: 100 })[1]!.status).toBe('critical');
    expect(needRows({ hunger: 50, thirst: 0.2, energy: 100 })[1]!).toMatchObject({
      value: 1,
      status: 'critical',
    });
    expect(rows[1]!.statusKey).toBe('needs.status.low');
  });

  it('hints at the café and the beds only for needs that are not fine', () => {
    expect(needHints(needRows({ hunger: 90, thirst: 90, energy: 90 }))).toEqual([]);
    expect(needHints(needRows({ hunger: 20, thirst: 90, energy: 40 }))).toEqual([
      'needs.hint.food',
      'needs.hint.sleep',
    ]);
  });
});
