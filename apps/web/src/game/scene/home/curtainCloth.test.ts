import { HOUSE_BOUNDS, HOUSE_WINDOWS } from '@the-simsis/game-config';
import { describe, expect, it } from 'vitest';
import { createCurtains, type Curtain } from './curtainCloth';

const FAR = { x: 3, z: 3 };
const [window] = HOUSE_WINDOWS;

function placesOf({ geometry }: Curtain): Float32Array {
  return Float32Array.from(geometry.getAttribute('position').array);
}

/** The furthest that a point went, in metres. */
function moved(from: Float32Array, to: Float32Array): number {
  let most = 0;
  for (let i = 0; i < from.length; i += 3)
    most = Math.max(
      most,
      Math.hypot(to[i]! - from[i]!, to[i + 1]! - from[i + 1]!, to[i + 2]! - from[i + 2]!),
    );
  return most;
}

/** Somebody walks past the window, this far from the wall. */
function passBy(curtain: Curtain, distance: number): number {
  const before = placesOf(curtain);
  let most = 0;
  for (let frame = 0; frame <= 120; frame += 1) {
    const z = window.z - 1.6 + (frame / 60) * 1.6;
    curtain.update(1 / 60, { x: HOUSE_BOUNDS.minX + distance, z });
    most = Math.max(most, moved(before, placesOf(curtain)));
  }
  return most;
}

describe('the curtains of the flat', () => {
  it('hang from their rod, clear of the floor and of the wall', () => {
    for (const curtain of createCurtains()) {
      const places = placesOf(curtain);
      for (let i = 0; i < places.length; i += 3) {
        expect(places[i]!).toBeGreaterThan(HOUSE_BOUNDS.minX);
        expect(places[i + 1]!).toBeGreaterThan(0.02);
        expect(Math.abs(places[i + 2]! - window.z)).toBeGreaterThan(window.width / 2 - 0.15);
      }
      curtain.dispose();
    }
  });

  it('sway a little when somebody passes, and then rest at no cost', () => {
    for (const curtain of createCurtains()) {
      const before = placesOf(curtain);
      const most = passBy(curtain, 0.8);
      expect(most).toBeGreaterThan(0.01);
      expect(most).toBeLessThan(0.3);
      for (let frame = 0; frame < 240; frame += 1) curtain.update(1 / 60, FAR);
      expect(curtain.update(1 / 60, FAR)).toBe(false);
      expect(moved(before, placesOf(curtain))).toBeLessThan(0.05);
      curtain.dispose();
    }
  });

  it('stay as they are with nobody near', () => {
    const [curtain] = createCurtains();
    curtain!.update(1, FAR);
    curtain!.update(1, FAR);
    curtain!.update(1, FAR);
    expect(curtain!.update(1 / 60, FAR)).toBe(false);
  });
});
