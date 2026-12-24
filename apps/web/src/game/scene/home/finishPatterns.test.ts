import { FINISHES } from '@the-simsis/game-config';
import { describe, expect, it } from 'vitest';
import { buildPattern, patternKey, rasterise } from './finishPatterns';
import { hasTexture, textureKey } from './finishTextures';

const keys = [
  ...new Set(
    FINISHES.flatMap(({ kind, variant }) => {
      const key = patternKey(kind, variant);
      return key ? [key] : [];
    }),
  ),
];

describe('the drawn finishes', () => {
  it('leave no finish without a look, but the plain ones', () => {
    const plain = FINISHES.filter(({ kind, variant }) => !hasTexture(kind, variant));
    expect(new Set(plain.map((finish) => finish.kind))).toEqual(
      new Set(['smooth', 'ceiling-smooth', 'moulding']),
    );
    // Every colour of a gotelé shares its drawing.
    expect(textureKey('gotele-fine', 'white')).toBe(textureKey('gotele-fine', 'navy'));
    expect(textureKey('brick', 'brick-red')).not.toBe(textureKey('brick', 'brick-grey'));
  });

  it.each(keys)('%s goes on across the edges of its tile', (key) => {
    const { size, height, colour } = buildPattern(key)!;
    const [width, tall] = size;
    for (let step = 0; step < 40; step += 1) {
      const t = (step + 0.37) / 40;
      // The same place, one tile further on.
      const [x, y] = [t * width, ((step * 7) % 40) * (tall / 40) + 0.0007];
      for (const [dx, dy] of [
        [width, 0],
        [0, tall],
      ] as const) {
        expect(height(x + dx, y + dy), `${key} at ${x}, ${y}`).toBeCloseTo(height(x, y), 4);
        const [here, there] = [colour(x, y), colour(x + dx, y + dy)];
        here.forEach((value, channel) => expect(there[channel]!).toBeCloseTo(value, 0));
      }
    }
  });

  it('draws the colour and the normals of the relief', () => {
    const { colour, normal } = rasterise(buildPattern('wall-tile/tile-metro')!, 64);
    expect(colour).toHaveLength(64 * 64 * 4);
    for (let index = 0; index < normal.length; index += 4) {
      const [x, y, z] = [0, 1, 2].map((channel) => normal[index + channel]! / 127.5 - 1);
      expect(Math.hypot(x!, y!, z!)).toBeCloseTo(1, 1);
      expect(z!).toBeGreaterThan(0);
    }
  });
});
