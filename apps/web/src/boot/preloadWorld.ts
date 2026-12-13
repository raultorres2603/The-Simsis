import {
  preloadMap,
  type MapDescriptor,
  type MapPreloadOptions,
  type MapPreloadResult,
} from '../game/loaders/mapPreload';

/**
 * Boot adapter for the map-generic preload runner.
 *
 * The runner and the progress channel live in `game/loaders/mapPreload.ts` and
 * know nothing about a specific map. Boot receives a descriptor from the map
 * registry, so entering a second map only adds a descriptor; this file does not
 * change and contains no Plaza path or texture name.
 */
export type PreloadResult = MapPreloadResult;
export type PreloadOptions = MapPreloadOptions;

export function preloadBootMap(
  descriptor: MapDescriptor,
  options: PreloadOptions = {},
): Promise<PreloadResult> {
  return preloadMap(descriptor, options);
}
