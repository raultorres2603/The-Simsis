import { describe, expect, it } from 'vitest';
import {
  DEFAULT_STUDIO_STAGE,
  STUDIO_STAGE_STORAGE_KEY,
  isStudioStage,
  readStudioStage,
  writeStudioStage,
  type StageStorage,
} from './avatarStudioPreference';

function memoryStorage(initial: Record<string, string> = {}): StageStorage & {
  values: Record<string, string>;
} {
  const values = { ...initial };
  return {
    values,
    getItem: (key) => values[key] ?? null,
    setItem: (key, value) => {
      values[key] = value;
    },
  };
}

describe('avatar studio stage preference', () => {
  it('defaults to light when nothing is stored', () => {
    expect(readStudioStage(memoryStorage())).toBe(DEFAULT_STUDIO_STAGE);
  });

  it('reads a valid dark preference', () => {
    expect(readStudioStage(memoryStorage({ [STUDIO_STAGE_STORAGE_KEY]: 'dark' }))).toBe('dark');
  });

  it('ignores an invalid stored value', () => {
    expect(readStudioStage(memoryStorage({ [STUDIO_STAGE_STORAGE_KEY]: 'neon' }))).toBe('light');
  });

  it('writes the chosen stage under the local UI key', () => {
    const storage = memoryStorage();
    writeStudioStage('dark', storage);
    expect(storage.values[STUDIO_STAGE_STORAGE_KEY]).toBe('dark');
  });

  it('survives unavailable storage without throwing', () => {
    const broken: StageStorage = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    };
    expect(readStudioStage(broken)).toBe('light');
    expect(() => writeStudioStage('dark', broken)).not.toThrow();
    expect(() => readStudioStage(null)).not.toThrow();
  });

  it('guards the stage union', () => {
    expect(isStudioStage('light')).toBe(true);
    expect(isStudioStage('dark')).toBe(true);
    expect(isStudioStage('LIGHT')).toBe(false);
  });
});
