import { ASSET_PATHS } from '../loaders/assetManifest';
import type { MapDescriptor } from '../loaders/mapPreload';

/**
 * The residential street and the starter flat (TASK-073). Both are procedural. The street preloads
 * the sky it is lit by; the photographic surfaces of both swap in over flat colours when ready.
 */
export const STREET_MAP: MapDescriptor = {
  id: 'street',
  labelKey: 'street.loading',
  assets: [{ id: 'street-sky', url: ASSET_PATHS.environment1k, group: 'environment' }],
};

export const HOUSE_MAP: MapDescriptor = {
  id: 'house',
  labelKey: 'house.loading',
  assets: [],
};
