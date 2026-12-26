/**
 * The glow of what shines, worked out at half the size of the picture (TASK-083). A glow has no
 * detail to lose, and the full-size passes of the effect were most of its cost.
 */
import { BloomEffect } from 'postprocessing';

/** One level of blur fewer than the default: from half the size, that is the same width. */
const BLUR_LEVELS = 7;

export class HalfSizeBloomEffect extends BloomEffect {
  constructor(luminanceThreshold: number, intensity: number) {
    super({ luminanceThreshold, intensity, mipmapBlur: true, levels: BLUR_LEVELS });
  }

  override setSize(width: number, height: number): void {
    super.setSize(Math.ceil(width / 2), Math.ceil(height / 2));
  }
}
