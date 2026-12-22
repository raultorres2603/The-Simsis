import type { MapDescriptor } from '../loaders/mapPreload';
import { HOUSE_MAP, STREET_MAP } from './homeMaps';
import { MALL1_MAP, MALL_MAP } from './mallMap';
import { PLAZA_MAP } from './plazaMap';

/**
 * Map registry.
 *
 * Adding a map: create a descriptor module beside `plazaMap.ts` (texture sets,
 * GLTF/scene assets, environment maps, procedural kinds), import it here, and
 * add it to `MAP_REGISTRY`. The preload runner, progress channel, loading
 * screen, and session gate need no changes. See
 * `docs/technical/rendering-performance.md` ("Adding a map to preload").
 */
export const MAP_REGISTRY = {
  plaza: PLAZA_MAP,
  mall: MALL_MAP,
  mall1: MALL1_MAP,
  street: STREET_MAP,
  house: HOUSE_MAP,
} as const satisfies Record<string, MapDescriptor>;

export type MapId = keyof typeof MAP_REGISTRY;

export const DEFAULT_MAP_ID: MapId = 'plaza';

export function isMapId(value: string | null | undefined): value is MapId {
  return Boolean(value && Object.hasOwn(MAP_REGISTRY, value));
}

/**
 * Resolves the map to boot. `?map=` is the only override today; it lets a new
 * map be exercised before it becomes the default. The session gate does not
 * read or depend on this value.
 */
export function resolveBootMapId(search: string): MapId {
  const requested = new URLSearchParams(search).get('map');
  return isMapId(requested) ? requested : DEFAULT_MAP_ID;
}

export function getMapDescriptor(id: MapId): MapDescriptor {
  return MAP_REGISTRY[id];
}
