import { describe, expect, it } from 'vitest';
import { createTextureLifetimeRegistry } from './pbrTextureLifetime';

function createRegistry() {
  const evicted: string[] = [];
  const registry = createTextureLifetimeRegistry((url) => evicted.push(url));
  return { registry, evicted };
}

describe('PBR texture lifetime', () => {
  it('keeps a shared URL alive until the last user releases it', () => {
    const { registry, evicted } = createRegistry();
    const sharedNormal = '/assets/textures/road/asphalt_floor_normal_512.webp';

    expect(registry.retain(sharedNormal)).toBe(1);
    expect(registry.retain(sharedNormal)).toBe(2);
    expect(evicted).toEqual([]);

    expect(registry.release(sharedNormal)).toBe(1);
    expect(evicted).toEqual([]);
    expect(registry.users(sharedNormal)).toBe(1);

    expect(registry.release(sharedNormal)).toBe(0);
    expect(evicted).toEqual([sharedNormal]);
    expect(registry.users(sharedNormal)).toBe(0);
  });

  it('tracks distinct URLs independently', () => {
    const { registry, evicted } = createRegistry();
    registry.retain('a');
    registry.retain('b');
    registry.retain('a');

    expect(registry.entries()).toEqual([
      ['a', 2],
      ['b', 1],
    ]);

    registry.release('b');
    expect(evicted).toEqual(['b']);
    expect(registry.users('a')).toBe(2);
  });

  it('tolerates out-of-order cleanup without negative counts', () => {
    const { registry, evicted } = createRegistry();
    expect(registry.release('never-retained')).toBe(0);
    expect(evicted).toEqual([]);

    registry.retain('a');
    expect(registry.release('a')).toBe(0);
    // A duplicate cleanup must not evict again or go negative.
    expect(registry.release('a')).toBe(0);
    expect(evicted).toEqual(['a']);
    expect(registry.users('a')).toBe(0);
  });

  it('allows a URL to be retained again after eviction', () => {
    const { registry, evicted } = createRegistry();
    registry.retain('a');
    registry.release('a');
    expect(registry.retain('a')).toBe(1);
    expect(registry.users('a')).toBe(1);
    expect(evicted).toEqual(['a']);
  });

  it('retires a whole asset once per URL regardless of counts', () => {
    const { registry, evicted } = createRegistry();
    registry.retain('a');
    registry.retain('a');
    registry.retain('b');

    registry.retire(['a', 'b', 'a']);
    expect(evicted).toEqual(['a', 'b']);
    expect(registry.entries()).toEqual([]);
  });
});
