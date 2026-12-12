import { describe, expect, it, vi } from 'vitest';
import { preloadBootMap } from '../../boot/preloadWorld';
import {
  preloadMapGroup,
  type MapAsset,
  type MapDescriptor,
  type MapPreloadProgress,
} from './mapPreload';

// A map that does not exist in the registry yet. The boot runner must preload it
// from its descriptor alone: no Plaza path, name or scene import may leak in.
const HARBOUR: MapDescriptor = {
  id: 'harbour',
  labelKey: 'boot.assets',
  assets: [
    { id: 'harbour:dock:albedo', url: '/maps/harbour/textures/dock-albedo.webp', group: 'texture' },
    { id: 'harbour:dock:normal', url: '/maps/harbour/textures/dock-normal.webp', group: 'texture' },
    { id: 'harbour:crane', url: '/maps/harbour/models/crane.glb', group: 'model' },
    { id: 'harbour:sky', url: '/maps/harbour/env/harbour-sky.hdr', group: 'environment' },
  ],
  procedural: ['pavement', 'waterNormal'],
};

function recordingLoader() {
  return vi.fn(
    async (
      _asset: MapAsset,
      { onProgress }: { onProgress: (fraction: number) => void },
    ): Promise<number | void> => {
      onProgress(0.4);
      onProgress(1);
      return 128;
    },
  );
}

describe('map-generic boot preload', () => {
  it('preloads a second map descriptor through the same runner with real progress', async () => {
    const events: MapPreloadProgress[] = [];
    const loadAsset = recordingLoader();
    const loadProcedural = vi.fn(async (_kind: string) => {});
    let previous = 0;

    const result = await preloadBootMap(HARBOUR, {
      loadAsset,
      loadProcedural,
      concurrency: 2,
      onProgress: (progress) => {
        events.push(progress);
        expect(progress.ratio).toBeGreaterThanOrEqual(previous);
        previous = progress.ratio;
      },
    });

    expect(result).toMatchObject({
      mapId: 'harbour',
      total: 6,
      completed: 6,
      failed: [],
      bytes: 512,
    });
    expect(loadAsset).toHaveBeenCalledTimes(4);
    expect(loadProcedural.mock.calls.map(([kind]) => kind)).toEqual(['pavement', 'waterNormal']);
    expect(events[0]?.ratio).toBeGreaterThan(0);
    expect(events.at(-1)).toMatchObject({ ratio: 1, completed: 6, total: 6, current: null });
  });

  it('loads one group for a future streaming caller without touching the rest', async () => {
    const loadAsset = recordingLoader();
    const result = await preloadBootMap(
      { ...HARBOUR, procedural: [] },
      { loadAsset, concurrency: 1 },
    );
    expect(result.completed).toBe(4);

    const groupLoad = recordingLoader();
    const grouped = await preloadMapGroup(HARBOUR, 'environment', {
      loadAsset: groupLoad,
      concurrency: 1,
    });
    expect(grouped).toMatchObject({ mapId: 'harbour', total: 1, completed: 1, failed: [] });
    expect(groupLoad.mock.calls.map(([asset]) => asset.id)).toEqual(['harbour:sky']);
  });

  it('reports a failed asset by id and still finishes the run', async () => {
    const loadAsset = vi.fn(
      async (
        asset: MapAsset,
        { onProgress }: { onProgress: (fraction: number) => void },
      ): Promise<number | void> => {
        if (asset.id === 'harbour:crane') throw new Error('404');
        onProgress(1);
        return 10;
      },
    );
    const result = await preloadBootMap(HARBOUR, { loadAsset, concurrency: 1 });
    expect(result.failed).toEqual(['harbour:crane']);
    expect(result.completed).toBe(4);
  });
});
