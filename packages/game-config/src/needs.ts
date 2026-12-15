/**
 * Life-simulation needs (TASK-055): Hunger, Thirst and Energy.
 *
 * Everything here is pure and deterministic so the room server, tests and a future NPC
 * simulation share one model. The server is the only authority for real values; the browser may
 * call `advanceNeeds` to interpolate the HUD between snapshots, but it never submits values.
 *
 * Rates are constant inside one interval, so advancing by `a` then `b` milliseconds equals
 * advancing once by `a + b` (up to clamping at 0 or 100). No global clock or tick loop exists:
 * the room advances a player's needs only when one of their own messages arrives.
 */

export const NEED_IDS = ['hunger', 'thirst', 'energy'] as const;
export type NeedId = (typeof NEED_IDS)[number];

/** 100 is fully satisfied, 0 is empty. */
export type NeedsValues = Readonly<Record<NeedId, number>>;

/**
 * What the body is doing between two observations. `sitting` covers every anchored seat
 * action, `sleeping` the bed action; overlays such as Drink do not change activity.
 */
export const NEEDS_ACTIVITIES = ['none', 'sitting', 'sleeping'] as const;
export type NeedsActivity = (typeof NEEDS_ACTIVITIES)[number];

export const NEED_MIN = 0;
export const NEED_MAX = 100;

export const NEEDS_BALANCE = {
  /** Active-play minutes for a full bar to reach 0 with no recovery. */
  decayMinutes: { hunger: 90, thirst: 60, energy: 120 },
  /** Energy recovered per minute while seated (net, decay already offset). */
  sitEnergyPerMinute: 6,
  /** Energy recovered per minute while asleep in a bed (net). */
  sleepEnergyPerMinute: 24,
  /** Hunger/thirst decay multiplier while asleep; 1 keeps the waking rate. */
  sleepDecayMultiplier: 1,
  /** Starting values for a player with no saved needs. */
  initial: { hunger: 100, thirst: 100, energy: 100 },
  /**
   * Longest gap one observation may cover. A hibernated room or a silent client cannot
   * produce a jump bigger than this; pings arrive every 5 s, so live play never hits it.
   */
  maxElapsedPerStepMs: 15 * 60_000,
} as const;

/** HUD status bands. A value is `normal` above `low`, `low` down to `critical`, and so on. */
export const NEED_THRESHOLDS = {
  /** Values strictly above this are Normal. */
  low: 50,
  /** Values strictly below this are Critical (and Low is [critical, low]). */
  critical: 25,
} as const;

export type NeedStatus = 'normal' | 'low' | 'critical' | 'empty';

/** Server-side cadence for owner snapshots and database checkpoints. */
export const NEEDS_SYNC = {
  /** Minimum spacing between two unprompted owner snapshots. */
  snapshotIntervalMs: 60_000,
  /** Minimum spacing between two periodic database checkpoints. */
  checkpointIntervalMs: 60_000,
  /** Minimum spacing between two release (stand/wake) checkpoints; close always saves. */
  releaseCheckpointMinMs: 10_000,
  /** HUD repaint cadence for local interpolation; never per frame. */
  hudRefreshMs: 2_000,
} as const;

/** Clamps one need into [0, 100]; non-finite input becomes `fallback`. */
export function clampNeed(value: unknown, fallback: number = NEED_MAX): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(NEED_MAX, Math.max(NEED_MIN, value));
}

/** Sanitizes a possibly corrupt record; missing or invalid entries use the initial value. */
export function sanitizeNeeds(input: unknown): NeedsValues {
  const source = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;
  return {
    hunger: clampNeed(source.hunger, NEEDS_BALANCE.initial.hunger),
    thirst: clampNeed(source.thirst, NEEDS_BALANCE.initial.thirst),
    energy: clampNeed(source.energy, NEEDS_BALANCE.initial.energy),
  };
}

export function initialNeeds(): NeedsValues {
  return { ...NEEDS_BALANCE.initial };
}

/**
 * Milliseconds between two server timestamps that one step may apply. Negative, non-finite
 * or reversed clocks give 0; very large gaps are capped so a hibernation cannot drain a bar.
 */
export function safeElapsedMs(
  from: number,
  to: number,
  cap: number = NEEDS_BALANCE.maxElapsedPerStepMs,
): number {
  if (!Number.isFinite(from) || !Number.isFinite(to)) return 0;
  const elapsed = to - from;
  if (!(elapsed > 0)) return 0;
  return Math.min(elapsed, cap);
}

/** Signed change per minute of each need for one activity. */
export function needRatesPerMinute(activity: NeedsActivity): NeedsValues {
  const balance = NEEDS_BALANCE;
  const decay = (need: NeedId) => NEED_MAX / balance.decayMinutes[need];
  const sleepMultiplier = activity === 'sleeping' ? balance.sleepDecayMultiplier : 1;
  const energy =
    activity === 'sleeping'
      ? balance.sleepEnergyPerMinute
      : activity === 'sitting'
        ? balance.sitEnergyPerMinute
        : -decay('energy');
  return {
    hunger: -decay('hunger') * sleepMultiplier,
    thirst: -decay('thirst') * sleepMultiplier,
    energy,
  };
}

/**
 * Advances needs by an already-guarded elapsed time. Deterministic: the same inputs always give
 * the same output, with no clock or random reads.
 */
export function advanceNeeds(
  values: NeedsValues,
  activity: NeedsActivity,
  elapsedMs: number,
): NeedsValues {
  const safeValues = sanitizeNeeds(values);
  const ms = Number.isFinite(elapsedMs) && elapsedMs > 0 ? elapsedMs : 0;
  if (ms === 0) return safeValues;
  const minutes = ms / 60_000;
  const rates = needRatesPerMinute(isNeedsActivity(activity) ? activity : 'none');
  return {
    hunger: clampNeed(safeValues.hunger + rates.hunger * minutes),
    thirst: clampNeed(safeValues.thirst + rates.thirst * minutes),
    energy: clampNeed(safeValues.energy + rates.energy * minutes),
  };
}

/** Applies a finite, non-negative restore to one need. */
export function restoreNeed(values: NeedsValues, need: NeedId, amount: number): NeedsValues {
  const safeValues = sanitizeNeeds(values);
  const safeAmount = Number.isFinite(amount) && amount > 0 ? amount : 0;
  return { ...safeValues, [need]: clampNeed(safeValues[need] + safeAmount) };
}

export function needStatus(value: number): NeedStatus {
  const safe = clampNeed(value, NEED_MIN);
  if (safe <= NEED_MIN) return 'empty';
  if (safe < NEED_THRESHOLDS.critical) return 'critical';
  if (safe <= NEED_THRESHOLDS.low) return 'low';
  return 'normal';
}

export function isNeedsActivity(value: unknown): value is NeedsActivity {
  return typeof value === 'string' && (NEEDS_ACTIVITIES as readonly string[]).includes(value);
}

/** Rounds for the wire and the database: two decimals keep sub-point drift deterministic. */
export function roundNeeds(values: NeedsValues): NeedsValues {
  const round = (value: number) => Math.round(value * 100) / 100;
  return {
    hunger: round(values.hunger),
    thirst: round(values.thirst),
    energy: round(values.energy),
  };
}
