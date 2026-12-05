import { describe, expect, it, vi } from 'vitest';
import { clearAssetCachePaths } from './useAssetGLTF';

describe('asset cache disposal', () => {
  it('clears one suspense-cache entry per path, not one array key', () => {
    const clear = vi.fn();
    const paths = [
      '/assets/models/characters/remy.glb',
      '/assets/models/characters/kate.glb',
      '/assets/models/animations/remy-idle.glb',
    ];

    clearAssetCachePaths(paths, clear);

    expect(clear).toHaveBeenCalledTimes(paths.length);
    expect(clear.mock.calls).toEqual(paths.map((path) => [path]));
    for (const call of clear.mock.calls) {
      expect(typeof call[0]).toBe('string');
    }
  });

  it('does nothing for an empty path list', () => {
    const clear = vi.fn();
    clearAssetCachePaths([], clear);
    expect(clear).not.toHaveBeenCalled();
  });
});
