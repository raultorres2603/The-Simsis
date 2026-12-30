import { describe, expect, it } from 'vitest';
import { isLyingDownOrUp } from './stance';

describe('clothes of who goes to bed', () => {
  it.each(['LieDown', 'WakeUp'])('follow the bones during %s', (clip) => {
    expect(isLyingDownOrUp(clip)).toBe(true);
  });

  it.each([null, 'Sleeping', 'Sitting', 'StandUp'])('are free during %s', (clip) => {
    expect(isLyingDownOrUp(clip)).toBe(false);
  });
});
