import { MAP_IDS, getWorld } from '@the-simsis/game-config';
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

  it('registers exactly the maps the shared world catalog knows', () => {
    expect(Object.keys(MAP_REGISTRY).sort()).toEqual([...MAP_IDS].sort());
    for (const id of MAP_IDS) {
      expect(getMapDescriptor(id).id).toBe(id);
      expect(getWorld(id).id).toBe(id);
    }
  });

  it('boots the mall when asked for it and ships it without downloads', () => {
    expect(resolveBootMapId('?map=mall')).toBe('mall');
    expect(MAP_REGISTRY.mall.assets).toHaveLength(0);
    expect(resolveBootMapId('?map=mall1')).toBe('mall1');
    expect(MAP_REGISTRY.mall1.assets).toHaveLength(0);
  });
});
