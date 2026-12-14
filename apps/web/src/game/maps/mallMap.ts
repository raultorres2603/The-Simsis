import type { MapDescriptor } from '../loaders/mapPreload';

/**
 * Mall entries for the map preload registry (ground floor and first floor).
 *
 * The mall is procedural: merged per-material geometry, canvas-drawn textures
 * and signage generated at runtime. It ships no textures, models, or font files, so
 * there is nothing to download and the loading screen only waits for the scene
 * compile. Entering the mall therefore never keeps plaza assets resident.
 */
export const MALL_MAP: MapDescriptor = {
  id: 'mall',
  labelKey: 'mall.loading',
  assets: [],
};

export const MALL1_MAP: MapDescriptor = {
  id: 'mall1',
  labelKey: 'mall.loading',
  assets: [],
};
