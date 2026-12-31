import {
  NEEDS_SYNC,
  advanceNeeds,
  getAnchoredExecution,
  initialNeeds,
  isNeedsActivity,
  restoreNeed,
  roundNeeds,
  safeElapsedMs,
  sanitizeNeeds,
  type NeedId,
  type NeedsActivity,
  type NeedsValues,
} from '@the-simsis/game-config';
import type { ActionId, NeedsServerMessage } from '@the-simsis/game-types';

/**
 * TASK-055: per-socket needs state, kept in the hibernation-safe socket
 * attachment. Values only move on server events (join, activity change,
 * consume, ping checkpoint, close), each advanced from the previous server
 * timestamp. Between two events the activity is constant, so the result is
 * exact no matter how rarely the state is advanced. Nothing here reads a clock.
 */
export interface NeedsSessionState {
  /** `loading` until the saved row arrives; `unavailable` never saves. */
  status: 'loading' | 'ready' | 'unavailable';
  values: NeedsValues;
  activity: NeedsActivity;
  /** Server time the values are valid at. */
  tickAt: number;
  /** Last database checkpoint attempt; 0 forces one at the next chance. */
  savedAt: number;
  /** Last owner snapshot sent. */
  snapshotAt: number;
}

export function loadingNeeds(now: number): NeedsSessionState {
  return {
    status: 'loading',
    values: initialNeeds(),
    activity: 'none',
    tickAt: now,
    savedAt: now,
    snapshotAt: 0,
  };
}

export function unavailableNeeds(now: number): NeedsSessionState {
  return { ...loadingNeeds(now), status: 'unavailable' };
}

/**
 * Starts the ready state from a loaded row (or the initial values). The clock
 * starts now: time spent offline never drains a bar.
 */
export function readyNeeds(
  values: NeedsValues | null,
  activity: NeedsActivity,
  now: number,
  persisted: boolean,
): NeedsSessionState {
  return {
    status: 'ready',
    values: values ? sanitizeNeeds(values) : initialNeeds(),
    activity,
    tickAt: now,
    savedAt: persisted ? now : 0,
    snapshotAt: now,
  };
}

/** Repairs a state read back from an attachment written by any earlier build. */
export function normalizeNeedsState(value: unknown): NeedsSessionState | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Partial<NeedsSessionState>;
  const status =
    raw.status === 'ready' || raw.status === 'loading' || raw.status === 'unavailable'
      ? raw.status
      : 'unavailable';
  const finite = (input: unknown) =>
    typeof input === 'number' && Number.isFinite(input) ? input : 0;
  return {
    status,
    values: sanitizeNeeds(raw.values),
    activity: isNeedsActivity(raw.activity) ? raw.activity : 'none',
    tickAt: finite(raw.tickAt),
    savedAt: finite(raw.savedAt),
    snapshotAt: finite(raw.snapshotAt),
  };
}

/** Advances the values to `now` at the current activity. Never moves time backwards. */
export function tickNeeds(state: NeedsSessionState, now: number): NeedsSessionState {
  if (state.status !== 'ready') return state;
  const elapsed = safeElapsedMs(state.tickAt, now);
  return {
    ...state,
    values: advanceNeeds(state.values, state.activity, elapsed),
    tickAt: Number.isFinite(now) && now > state.tickAt ? now : state.tickAt,
  };
}

/** Closes the previous activity window at `now`, then opens the new one. */
export function withActivity(
  state: NeedsSessionState,
  activity: NeedsActivity,
  now: number,
): NeedsSessionState {
  if (state.status !== 'ready') return { ...state, activity };
  return { ...tickNeeds(state, now), activity };
}

export function withRestore(
  state: NeedsSessionState,
  need: NeedId,
  amount: number,
  now: number,
): NeedsSessionState {
  if (state.status !== 'ready') return state;
  const ticked = tickNeeds(state, now);
  return { ...ticked, values: restoreNeed(ticked.values, need, amount) };
}

/**
 * Recovery activity implied by the anchored action that owns the player's seat. Whoever is in a bed is only asleep
 * once they lie in it (TASK-098): the room of the beds says when.
 */
export function activityForSeat(seat: { actionId: ActionId } | null): NeedsActivity {
  if (!seat || seat.actionId === 'sleep') return 'none';
  return getAnchoredExecution(seat.actionId)?.needsActivity ?? 'none';
}

export function snapshotDue(state: NeedsSessionState, now: number): boolean {
  return state.status === 'ready' && now - state.snapshotAt >= NEEDS_SYNC.snapshotIntervalMs;
}

export function checkpointDue(state: NeedsSessionState, now: number): boolean {
  return state.status === 'ready' && now - state.savedAt >= NEEDS_SYNC.checkpointIntervalMs;
}

/** Release checkpoints are spaced so a sit/stand loop cannot hammer the database. */
export function releaseCheckpointDue(
  state: NeedsSessionState | null | undefined,
  now: number,
): boolean {
  return state?.status === 'ready' && now - state.savedAt >= NEEDS_SYNC.releaseCheckpointMinMs;
}

/** Owner-only snapshot. `needs: null` tells the HUD that needs are unavailable. */
export function needsMessage(state: NeedsSessionState | null, now: number): NeedsServerMessage {
  const ready = state?.status === 'ready';
  return {
    type: 'needs',
    needs: ready ? roundNeeds(state.values) : null,
    activity: ready ? state.activity : 'none',
    at: now,
  };
}
