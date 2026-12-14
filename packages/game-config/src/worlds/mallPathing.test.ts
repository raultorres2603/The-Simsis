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
 * Regression for the mall kiosk freeze: the follower must reach its target from the
 * reported spot at 60 and 20 fps for every start rotation, and from a sweep of starts.
 */
describe('mall click-to-move follower', () => {
  it('walks past the kiosk corner from the reported freeze spot at 60 and 20 fps, any facing', () => {
    // Frozen at about (1.56, 1.35) on the segment (1.75, 1.25) -> (0.75, 16.25).
    const target = { x: 0.75, z: 16.25 };
    for (const fps of FPS) {
      for (const rotation of ROTATIONS) {
        for (const start of [
          { x: 1.75, z: 1.25 },
          { x: 1.56, z: 1.35 },
        ]) {
          const outcome = simulateFollower(mallGrid, start, rotation, target, fps);
          expect(outcome.arrived, `fps ${fps} rotation ${rotation.toFixed(2)}`).toBe(true);
        }
      }
    }
  });

  it('reproduces the freeze on a grid without body-aware shortcuts (guards this test)', () => {
    const naive = createNavGrid(MALL_WORLD.geometry);
    const outcome = simulateFollower(
      naive,
      { x: 1.75, z: 1.25 },
      Math.PI,
      { x: 0.75, z: 16.25 },
      60,
      false,
    );
    expect(outcome.arrived).toBe(false);
  });

  it('also needs the turn hold: easing into an overlapping pose froze the avatar beside the kiosk', () => {
    const outcome = simulateFollower(
      mallGrid,
      { x: 1.56, z: 1.35 },
      2.36,
      { x: 0.75, z: 16.25 },
      60,
      false,
    );
    expect(outcome.arrived).toBe(false);
  });

  it('reaches every shop counter and the gate from a sweep of concourse starts', () => {
    const geometry = MALL_WORLD.geometry;
    const targets: Point[] = [
      ...MALL_WORLD.shops.map((shop) => shop.approach),
      ...MALL_WORLD.portals.map((portal) => portal.approach),
      { x: 0.75, z: 16.25 },
      { x: -1.75, z: 6.25 },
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
