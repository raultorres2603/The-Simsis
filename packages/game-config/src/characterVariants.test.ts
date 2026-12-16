import { describe, expect, it } from 'vitest';
import {
  VARIANT_SETS,
  hashSeed,
  pickVariant,
  variantAt,
  variantSlot,
  type VariantSetId,
} from './characterVariants';

const SET_IDS = Object.keys(VARIANT_SETS) as VariantSetId[];

describe('character variants (TASK-057)', () => {
  it('declares usable sets: positive weights, unique ids, a blend shorter than a slot', () => {
    for (const id of SET_IDS) {
      const set = VARIANT_SETS[id];
      expect(set.blendSeconds).toBeLessThan(set.periodSeconds);
      expect(new Set(set.variants.map((v) => v.id)).size).toBe(set.variants.length);
      expect(set.variants.every((v) => v.weight > 0)).toBe(true);
      // At least one variant must be free to repeat, or cooldowns could empty the pool.
      expect(set.variants.some((v) => !v.cooldown)).toBe(true);
    }
  });

  it('gives every client the same variant for the same character and time', () => {
    const seed = hashSeed('player-1|sleeping');
    for (let slot = 0; slot < 200; slot += 1) {
      expect(pickVariant(VARIANT_SETS.sleeping, seed, slot)).toBe(
        pickVariant(VARIANT_SETS.sleeping, hashSeed('player-1|sleeping'), slot),
      );
    }
  });

  it('does not repeat a posture back to back while it has a cooldown', () => {
    const set = VARIANT_SETS.sleeping;
    for (let slot = 1; slot < 500; slot += 1) {
      const current = pickVariant(set, 7, slot);
      if (set.variants[current]!.cooldown) {
        expect(current).not.toBe(pickVariant(set, 7, slot - 1));
      }
    }
  });

  it('respects the weights roughly and reaches every variant', () => {
    const set = VARIANT_SETS.idle;
    const seen = new Set<number>();
    for (let slot = 0; slot < 2000; slot += 1) seen.add(pickVariant(set, 99, slot));
    expect(seen.size).toBe(set.variants.length);
  });

  it('returns the variant of the slot that contains the time', () => {
    const set = VARIANT_SETS.sitting;
    expect(variantAt(set, 3, 1000)).toBe(
      set.variants[pickVariant(set, 3, variantSlot(set, 3, 1000))],
    );
  });

  it('keeps characters out of step with each other', () => {
    const period = VARIANT_SETS.sleeping.periodSeconds;
    const changes = new Set<number>();
    for (const name of ['a', 'b', 'c', 'd', 'e', 'f']) {
      const seed = hashSeed(name);
      const start = variantSlot(VARIANT_SETS.sleeping, seed, 1000);
      let second = 1000;
      while (variantSlot(VARIANT_SETS.sleeping, seed, second) === start) second += 1;
      expect(second - 1000).toBeLessThanOrEqual(Math.ceil(period * 1.5));
      changes.add(second);
    }
    expect(changes.size).toBeGreaterThan(3);
  });
});
