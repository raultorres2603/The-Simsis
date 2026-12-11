export type StudioStage = 'light' | 'dark';

export const STUDIO_STAGE_STORAGE_KEY = 'the-simsis-avatar-stage';
export const DEFAULT_STUDIO_STAGE: StudioStage = 'light';

export interface StageStorage {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
}

function browserStorage(): StageStorage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export function isStudioStage(value: unknown): value is StudioStage {
  return value === 'light' || value === 'dark';
}

/** Reads the remembered preview stage; unreadable or invalid values stay light. */
export function readStudioStage(storage: StageStorage | null = browserStorage()): StudioStage {
  if (!storage) return DEFAULT_STUDIO_STAGE;
  try {
    const stored = storage.getItem(STUDIO_STAGE_STORAGE_KEY);
    return isStudioStage(stored) ? stored : DEFAULT_STUDIO_STAGE;
  } catch {
    return DEFAULT_STUDIO_STAGE;
  }
}

/** Best-effort persistence of a local UI-only preference. */
export function writeStudioStage(
  stage: StudioStage,
  storage: StageStorage | null = browserStorage(),
): void {
  if (!storage) return;
  try {
    storage.setItem(STUDIO_STAGE_STORAGE_KEY, stage);
  } catch {
    // A full or blocked storage keeps the in-memory toggle working.
  }
}
