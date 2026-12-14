import { describe, expect, it } from 'vitest';
import { createNavGrid } from '../pathfinding';
import { isBodyWalkable, PLAYER_RADIUS } from '../world';
import { simulateFollower, type Point } from './followerSim';
import { MALL_WORLD } from './mall';
import { getWorldEntry } from './index';

const ROTATIONS = Array.from({ length: 8 }, (_, i) => (i * Math.PI) / 4);
const FPS = [60, 20] as const;
/** Deterministic spread of facings; a start is only used when the body fits in it. */
function startRotation(point: Point): number {
  return Math.abs(point.x * 7 + point.z * 3) % (2 * Math.PI);
}

const mallGrid = createNavGrid(MALL_WORLD.geometry, { bodyAware: true });

/**
 * Regression for the original mall kiosk freeze, kept for the new obstacles: the follower
 * must round the corners of the atrium garden and its benches from the spots next to them at
 * 60 and 20 fps for every start rotation.
 */
describe('mall click-to-move follower', () => {
  it('walks past the atrium corners at 60 and 20 fps, any facing', () => {
    const target = { x: 0.75, z: 16.25 };
    const starts = [
      { x: 6.9, z: -0.6 },
      { x: 6.6, z: 1.0 },
      { x: -6.9, z: 0.4 },
      { x: -6.6, z: 9.8 },
    ];
    for (const fps of FPS) {
      for (const rotation of ROTATIONS) {
        for (const start of starts) {
          if (!isBodyWalkable(start, rotation, PLAYER_RADIUS, MALL_WORLD.geometry)) continue;
          const outcome = simulateFollower(mallGrid, start, rotation, target, fps);
          expect(
            outcome.arrived,
            `fps ${fps} rotation ${rotation.toFixed(2)} from ${start.x},${start.z}`,
          ).toBe(true);
        }
      }
    }
  });

  it('reaches every shop counter and the gate from a sweep of concourse starts', () => {
    const geometry = MALL_WORLD.geometry;
    const targets: Point[] = [
      ...MALL_WORLD.shops.map((shop) => shop.approach),
      ...MALL_WORLD.portals.map((portal) => portal.approach),
      { x: 0.75, z: 16.25 },
      { x: 8.5, z: 4.5 },
    ];
    const starts: Point[] = [];
    for (let x = -12; x <= 12; x += 1.5) {
      for (let z = -9; z <= 18; z += 1.5) {
        const point = { x: x + 0.07, z: z + 0.13 };
        if (isBodyWalkable(point, startRotation(point), PLAYER_RADIUS, geometry))
          starts.push(point);
      }
    }
    starts.push(getWorldEntry(MALL_WORLD, 'plaza-gate').position);

    const stuck: string[] = [];
    for (const start of starts) {
      for (const target of targets) {
        const rotation = startRotation(start);
        for (const fps of FPS) {
          const outcome = simulateFollower(mallGrid, start, rotation, target, fps);
          if (!outcome.arrived) {
            stuck.push(
              `${start.x.toFixed(2)},${start.z.toFixed(2)} -> ${target.x},${target.z} @${fps} stopped at ${outcome.position.x.toFixed(2)},${outcome.position.z.toFixed(2)}`,
            );
          }
        }
      }
    }
    expect(stuck).toEqual([]);
    // CPU-bound sweep (about 3 s locally, over the 5 s default on a shared CI runner).
  }, 60_000);
});
