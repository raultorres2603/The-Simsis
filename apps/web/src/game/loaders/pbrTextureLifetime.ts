/**
 * Per-URL retain/release bookkeeping for photographic PBR texture URLs.
 *
 * `usePBRMaterial` shares textures by URL through the drei suspense cache, and
 * the 1K and 512 variants of road/pavement/facade deliberately share the same
 * 512 normal and roughness files. A texture may therefore have several mounted
 * users; it must only be disposed and evicted from the cache when the last
 * user releases it.
 *
 * The registry is pure: callers supply the eviction callback so the module is
 * unit-testable without a WebGL renderer.
 */

export interface TextureLifetimeRegistry {
  /** Registers one user and returns the new count. */
  retain(url: string): number;
  /** Drops one user and returns the remaining count (0 evicts and removes). */
  release(url: string): number;
  /** Current user count, or 0 when the URL is untracked. */
  users(url: string): number;
  /** Every tracked URL with its count, in insertion order. */
  entries(): readonly (readonly [string, number])[];
  /** Whole-asset retirement: forget counts and evict each URL once. */
  retire(urls: readonly string[]): void;
}

export function createTextureLifetimeRegistry(
  onEvict: (url: string) => void,
): TextureLifetimeRegistry {
  const counts = new Map<string, number>();

  return {
    retain(url) {
      const next = (counts.get(url) ?? 0) + 1;
      counts.set(url, next);
      return next;
    },
    release(url) {
      const current = counts.get(url) ?? 0;
      if (current <= 0) {
        counts.delete(url);
        return 0;
      }
      const next = current - 1;
      if (next === 0) {
        counts.delete(url);
        onEvict(url);
        return 0;
      }
      counts.set(url, next);
      return next;
    },
    users(url) {
      return counts.get(url) ?? 0;
    },
    entries() {
      return [...counts.entries()];
    },
    retire(urls) {
      const evicted = new Set<string>();
      for (const url of urls) {
        counts.delete(url);
        if (!evicted.has(url)) {
          evicted.add(url);
          onEvict(url);
        }
      }
    },
  };
}
