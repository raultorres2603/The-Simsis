import { describe, expect, it } from 'vitest';
import { bodyStance } from './stance';

describe('how the feet meet the floor', () => {
  it.each([
    [null, 'standing'],
    ['Talking', 'standing'],
    ['SitDown', 'seated'],
    ['Sitting', 'seated'],
    ['StandUp', 'seated'],
  ])('during %s the body is %s', (clip, stance) => {
    expect(bodyStance(clip)).toBe(stance);
  });
});
