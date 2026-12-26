import { Euler, Matrix4, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { SKY_ROTATION_Y, SUN_POSITION, fogStart, shadowNormalBias } from './sunlight';

const sun = new Vector3(...SUN_POSITION).normalize();

describe('the sun', () => {
  it('lights one visible side of a building and leaves the other in shade', () => {
    expect(sun.dot(new Vector3(0, 0, 1))).toBeGreaterThan(0.5);
    expect(sun.dot(new Vector3(1, 0, 0))).toBeLessThan(0);
  });

  it('throws shadows to the right of the picture, no longer than the thing itself by a third', () => {
    const right = new Vector3(1, 0, -1).normalize();
    expect(sun.dot(right)).toBeLessThan(-0.5);
    expect(Math.hypot(sun.x, sun.z) / sun.y).toBeLessThan(4 / 3);
  });

  it('has the glow of the sky on its side', () => {
    // The HDRI has it nine degrees up, 42 degrees from +x to +z.
    const glow = new Vector3(Math.cos(0.733), 0, Math.sin(0.733));
    glow.applyMatrix4(new Matrix4().makeRotationFromEuler(new Euler(0, SKY_ROTATION_Y, 0)));
    const flat = new Vector3(sun.x, 0, sun.z).normalize();
    expect(glow.dot(flat)).toBeCloseTo(1, 5);
  });
});

describe('fogStart', () => {
  it('brings haze to open maps, and leaves rooms and Low clear', () => {
    expect(fogStart('plaza', 'physical')).toBeLessThan(fogStart('mall', 'physical'));
    expect(fogStart('street', 'standard')).toBeLessThan(fogStart('house', 'standard'));
    expect(fogStart('plaza', 'basic')).toBe(fogStart('mall', 'basic'));
  });
});

describe('shadowNormalBias', () => {
  it('is one texel of the shadow map', () => {
    expect(shadowNormalBias(24, 2048)).toBeCloseTo(0.023, 3);
    expect(shadowNormalBias(24, 512)).toBeCloseTo(0.094, 3);
  });
});
