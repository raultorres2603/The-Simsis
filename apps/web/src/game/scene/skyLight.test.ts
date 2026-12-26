import { DataUtils, Loader } from 'three';
import { describe, expect, it } from 'vitest';
import { MAX_SKY_RADIANCE, limitRadiance, withoutSun } from './skyLight';

const half = (value: number) => DataUtils.toHalfFloat(value);

describe('limitRadiance', () => {
  it('cuts the sun down and leaves the sky as it is', () => {
    const pixels = Uint16Array.from([half(65504), half(0.3), half(4), half(1)]);
    limitRadiance(pixels);
    expect([...pixels]).toEqual([half(MAX_SKY_RADIANCE), half(0.3), half(4), half(1)]);
  });
});

describe('withoutSun', () => {
  it('limits what the loader decodes, and only once', () => {
    let decoded = 0;
    const loader = Object.assign(new Loader(), {
      parse: () => {
        decoded += 1;
        return { data: Uint16Array.from([half(1000)]) };
      },
    });
    withoutSun(loader);
    const { parse } = loader;
    withoutSun(loader);
    expect(loader.parse).toBe(parse);
    expect(loader.parse().data[0]).toBe(half(MAX_SKY_RADIANCE));
    expect(decoded).toBe(1);
  });
});
