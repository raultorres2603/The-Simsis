/**
 * Takes the sun out of a sky photograph (TASK-083).
 *
 * The shipped HDRI contains the real sun, 265,000 times brighter than white and nine degrees over
 * the horizon. The scene already has a sun of its own, so walls that faced the one in the
 * photograph were lit twice, five times brighter than the ground, and lost their texture. What is
 * left after this is the sky, which is what image-based lighting has to add.
 */
import type { Loader } from 'three';
import { DataUtils } from 'three';

/** Brightest radiance kept. The sky next to the sun is at about 4. */
export const MAX_SKY_RADIANCE = 6;

/** Limits every channel of a half-float image in place. Positive half floats sort like integers. */
export function limitRadiance(pixels: Uint16Array, max = MAX_SKY_RADIANCE): void {
  const limit = DataUtils.toHalfFloat(max);
  for (let index = 0; index < pixels.length; index += 1) {
    if (pixels[index]! > limit) pixels[index] = limit;
  }
}

type HdrLoader = Loader & { parse: (buffer: ArrayBuffer) => { data: unknown } };

const patched = new WeakSet<Loader>();

/** `extensions` hook of drei's `<Environment>`: the image is limited once, when it is decoded. */
export function withoutSun(loader: Loader): void {
  if (patched.has(loader)) return;
  patched.add(loader);
  const hdr = loader as HdrLoader;
  const parse = hdr.parse.bind(hdr);
  hdr.parse = (buffer) => {
    const image = parse(buffer);
    if (image.data instanceof Uint16Array) limitRadiance(image.data);
    return image;
  };
}
