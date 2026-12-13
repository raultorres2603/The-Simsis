import { describe, expect, it } from 'vitest';
import {
  DEFAULT_MAP_ID,
  MAP_REGISTRY,
  getMapDescriptor,
  isMapId,
  resolveBootMapId,
} from './registry';

describe('map registry', () => {
  it('accepts a registered map id', () => {
    expect(isMapId(DEFAULT_MAP_ID)).toBe(true);
    expect(resolveBootMapId(`?map=${DEFAULT_MAP_ID}`)).toBe(DEFAULT_MAP_ID);
  });

  it('falls back to the default for prototype-named keys without throwing', () => {
    const prototypeKeys = ['toString', 'constructor', '__proto__', 'hasOwnProperty'];

    for (const key of prototypeKeys) {
      expect(isMapId(key)).toBe(false);
      expect(resolveBootMapId(`?map=${key}`)).toBe(DEFAULT_MAP_ID);
      expect(getMapDescriptor(resolveBootMapId(`?map=${key}`))).toBe(MAP_REGISTRY[DEFAULT_MAP_ID]);
    }
  });
});
