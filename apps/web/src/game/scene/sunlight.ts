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
