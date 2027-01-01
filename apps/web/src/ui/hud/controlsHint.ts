import type { StageStorage } from '../illustrations/avatarStudioPreference';

const STORAGE_KEY = 'the-simsis-controls-hint';
/** Visits in which the help is shown before it stays in Settings alone. */
export const CONTROLS_HINT_VISITS = 3;

/** Already used since the page was loaded: a door does not bring the help back. */
let isUsedInThisVisit = false;

function browserStorage(): StageStorage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

function visitsUsed(storage: StageStorage | null): number {
  try {
    const count = Number(storage?.getItem(STORAGE_KEY) ?? 0);
    return Number.isInteger(count) && count > 0 ? count : 0;
  } catch {
    return 0;
  }
}

export function shouldShowControlsHint(storage: StageStorage | null = browserStorage()): boolean {
  return !isUsedInThisVisit && visitsUsed(storage) < CONTROLS_HINT_VISITS;
}

export function noteControlsUsed(storage: StageStorage | null = browserStorage()): void {
  if (isUsedInThisVisit) return;
  isUsedInThisVisit = true;
  try {
    storage?.setItem(STORAGE_KEY, String(visitsUsed(storage) + 1));
  } catch {
    // Without storage the help is shown again on the next visit, which does no harm.
  }
}
