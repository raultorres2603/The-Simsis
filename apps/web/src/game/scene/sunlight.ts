import type { MapId } from '@the-simsis/game-config';
import type { MaterialQuality } from '../settings/GraphicsConfig';

/**
 * The one sun of the game. Everything that needs its direction reads it here, so shadows,
 * water sparkle, translucency and the glow of the sky agree.
 *
 * The camera never turns: it looks from +x +z. A sun on the camera's side hides every shadow
 * behind its object and lights both visible walls of a building alike, so this one stands to the
 * left. Walls that face +z are lit, walls that face +x are in shade, and shadows fall to the right.
 */
export const SUN_POSITION: readonly [number, number, number] = [-7, 17.5, 16];

/** Where the glow of the sun is in the shipped HDRI, as `atan2(z, x)`. */
const HDRI_SUN_AZIMUTH = 0.733;

/** Turn about y that puts the glow of the HDRI where the sun is. */
export const SKY_ROTATION_Y = HDRI_SUN_AZIMUTH - Math.atan2(SUN_POSITION[2], SUN_POSITION[0]);

/**
 * Metres from the camera at which haze starts; the camera stands about 40 from the player. Outdoors
 * the far side of the picture is a little paler, as distance is on a clear day. Not on Low, whose
 * fog ends so near that it would hide the far side.
 */
export function fogStart(map: MapId, quality: MaterialQuality): number {
  return isOutdoors(map) && quality !== 'basic' ? 42 : 55;
}

/**
 * How far a surface is pushed out of its own shadow, in metres: a texel of the shadow map. Less
 * leaves dashes along every edge on the small maps of the lower tiers.
 */
export function shadowNormalBias(extent: number, mapSize: number): number {
  return (extent * 2) / mapSize;
}

/** Maps under the open sky: the rest have a roof, or a flat that has lost it for the camera. */
export function isOutdoors(map: MapId): boolean {
  return map === 'plaza' || map === 'street';
}
