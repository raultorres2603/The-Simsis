import type { MapDescriptor } from '../loaders/mapPreload';

/**
 * Mall entry for the map preload registry.
 *
 * The mall is procedural: flat-colour materials, instanced racks, and canvas
 * signage drawn at runtime. It ships no textures, models, or font files, so
 * there is nothing to download and the loading screen only waits for the scene
 * compile. Entering the mall therefore never keeps plaza assets resident.
 */
export const MALL_MAP: MapDescriptor = {
  id: 'mall',
  labelKey: 'mall.loading',
  assets: [],
};
