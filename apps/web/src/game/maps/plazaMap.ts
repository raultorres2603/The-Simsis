import type { MapAsset, MapDescriptor } from '../loaders/mapPreload';
import {
  ALL_ASSET_ENTRIES,
  selectTextureVariant,
  type TextureResolution,
} from '../loaders/assetManifest';
import { runtimeModelUrl, runtimeTextureUrl } from '../loaders/compressedAssets';

/**
 * Plaza entry for the map preload registry.
 *
 * This is the only place that knows which Plaza manifest entries are heavy.
 * The preload runner itself only sees the generic `MapDescriptor` shape, so a
 * second map adds its own file and registry line with no runner changes.
 *
 * Boot uses the 1K PBR variants. Higher tiers keep their existing on-demand
 * staging so a map never over-fetches resolutions the quality setting may not
 * ask for.
 */
const BOOT_RESOLUTION: TextureResolution = '1k';

function plazaAssets(): MapAsset[] {
  const assets = new Map<string, MapAsset>();
  for (const entry of ALL_ASSET_ENTRIES) {
    if (entry.kind === 'texture') {
      const { resolution, variant } = selectTextureVariant(entry, BOOT_RESOLUTION);
      for (const [map, url] of Object.entries(variant)) {
        assets.set(`${entry.id}:${map}:${resolution}`, {
          id: `${entry.id}:${map}:${resolution}`,
          url: runtimeTextureUrl(url),
          group: 'texture',
        });
      }
      continue;
    }
    assets.set(entry.id, {
      id: entry.id,
      url: entry.kind === 'hdri' ? entry.path : runtimeModelUrl(entry.path),
      group: entry.kind === 'hdri' ? 'environment' : 'model',
    });
  }
  return [...assets.values()];
}

export const PLAZA_MAP: MapDescriptor = {
  id: 'plaza',
  labelKey: 'boot.assets',
  assets: plazaAssets(),
  // The plaza textures are generated per material by `textures.ts` today; the
  // inventory is declared so a shared procedural warmer can reuse it later
  // without touching the runner. Measured generation is 78 ms for the full set
  // (docs/reviews/TASK-034), so boot does not duplicate that work.
  procedural: ['pavement', 'plaster', 'shingle', 'stone', 'waterNormal', 'grass'],
};
