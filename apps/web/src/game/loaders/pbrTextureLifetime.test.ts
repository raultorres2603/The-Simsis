import { describe, expect, it } from 'vitest';
import { ASSET_MANIFEST } from './assetManifest';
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

  it('keeps the garden data URLs alive while foliage users remain', () => {
    const { registry, evicted } = createRegistry();
    const normal = ASSET_MANIFEST.textures.garden.variants['512']?.normal;
    const roughness = ASSET_MANIFEST.textures.garden.variants['512']?.roughness;
    expect(normal).toBe(ASSET_MANIFEST.textures.foliage.variants['512']?.normal);
    expect(roughness).toBe(ASSET_MANIFEST.textures.foliage.variants['512']?.roughness);
    expect(normal).toBeDefined();
    expect(roughness).toBeDefined();

    // Two foliage consumers and two garden consumers share both data maps.
    for (let index = 0; index < 2; index += 1) {
      registry.retain(normal!);
      registry.retain(roughness!);
    }
    for (let index = 0; index < 2; index += 1) {
      expect(registry.retain(normal!)).toBe(3 + index);
      expect(registry.retain(roughness!)).toBe(3 + index);
    }
    expect(evicted).toEqual([]);

    // The two garden consumers release first; the two foliage users keep the
    // maps alive until their own release.
    registry.release(normal!);
    registry.release(roughness!);
    registry.release(normal!);
    registry.release(roughness!);
    expect(evicted).toEqual([]);
    expect(registry.users(normal!)).toBe(2);
    expect(registry.users(roughness!)).toBe(2);

    registry.release(normal!);
    registry.release(roughness!);
    expect(evicted).toEqual([]);
    registry.release(normal!);
    registry.release(roughness!);
    expect(evicted.sort()).toEqual([normal!, roughness!].sort());
  });

  it('survives repeated tier-style retain/release cycles without drift', () => {
    const { registry, evicted } = createRegistry();
    const urls = [
      ASSET_MANIFEST.textures.roof.variants['1k']?.albedo,
      ASSET_MANIFEST.textures.roof.variants['1k']?.normal,
      ASSET_MANIFEST.textures.roof.variants['1k']?.roughness,
    ].filter((url): url is string => Boolean(url));

    for (let cycle = 0; cycle < 20; cycle += 1) {
      for (const url of urls) registry.retain(url);
      for (const url of urls) registry.release(url);
    }
    expect(registry.entries()).toEqual([]);
    // Each complete cycle evicts the URL set exactly once; no drift remains.
    expect(evicted).toHaveLength(urls.length * 20);
    for (const url of urls) {
      expect(evicted.filter((value) => value === url)).toHaveLength(20);
    }
  });
});
