import { describe, expect, it } from 'vitest';
import {
  CONTACT_STEP_MAX,
  getInteractablesForMap,
  getSeatPose,
  getSeatStaging,
  isClearStep,
} from './interactables';
import { MAX_REPLANS, RouteWalker, createWorldNavGrid, planRoute } from './navigation';
import { PLAYER_RADIUS, isBodyWalkable, isWalkable, type WorldGeometry } from './world';
import { WORLDS } from './worlds';
import { simulateFollower, type Point } from './worlds/followerSim';

const MAPS = ['plaza', 'mall', 'mall1'] as const;
const SEAT_TOLERANCE = 0.05;
/** A walked centre may touch a prop corner while sliding, never enter it. */
const INSIDE_TOLERANCE = 0;

function startPoints(geometry: WorldGeometry, spacing: number): Point[] {
  const points: Point[] = [];
  const { minX, maxX, minZ, maxZ } = geometry.bounds;
  for (let x = minX + 0.6; x < maxX; x += spacing) {
    for (let z = minZ + 0.7; z < maxZ; z += spacing) {
      if (isWalkable({ x, z }, 0.22, geometry)) points.push({ x, z });
    }
  }
  return points;
}

/** A clear room of `width` x `depth` with optional props, centred on the origin. */
function room(props: WorldGeometry['colliders']): WorldGeometry {
  return {
    bounds: { minX: -5, maxX: 5, minZ: -5, maxZ: 5 },
    colliders: props,
    benches: [],
    fountain: null,
  };
}

/** A wall across the room along x = 0 with one opening of `gap` around z = `at`. */
function wallWithGap(gap: number, at = 0.1): WorldGeometry {
  return room([
    { minX: -0.3, maxX: 0.3, minZ: -5, maxZ: at - gap / 2, label: 'wall-n' },
    { minX: -0.3, maxX: 0.3, minZ: at + gap / 2, maxZ: 5, label: 'wall-s' },
  ]);
}

describe.each(MAPS)('%s: walking to furniture', (map) => {
  const world = WORLDS[map];
  const grid = createWorldNavGrid(world.geometry);
  const starts = startPoints(world.geometry, map === 'plaza' ? 3.1 : 6.3);
  const seats = getInteractablesForMap(map).flatMap((object) =>
    object.seats.flatMap((seat) => {
      const pose = getSeatPose(object, seat.index);
      return pose ? [{ name: `${object.id}/${seat.index}`, object, seat, pose }] : [];
    }),
  );

  it('gives every seat a staging point with a short clear step to the contact', () => {
    for (const { name, object, seat, pose } of seats) {
      const staging = getSeatStaging(object, seat.index);
      expect(staging.length, name).toBeGreaterThan(0);
      for (const point of staging) {
        expect(
          Math.hypot(point.x - pose.approach.x, point.z - pose.approach.z),
        ).toBeLessThanOrEqual(CONTACT_STEP_MAX);
        expect(isClearStep(point, pose.approach, world.geometry), name).toBe(true);
      }
    }
  });

  it('reaches every seat, counter and portal at 60 and 20 fps without entering a prop', () => {
    const targets = [
      ...seats.map(({ name, object, seat }) => ({
        name,
        goals: getSeatStaging(object, seat.index),
        tolerance: SEAT_TOLERANCE,
      })),
      ...[...world.shops, ...world.cafes, ...world.portals].map((place) => ({
        name: place.id,
        goals: [place.approach],
        tolerance: 0.15,
      })),
    ];
    const failures: string[] = [];
    targets.forEach((target, t) => {
      starts.forEach((start, s) => {
        // Each pair runs once; the frame rate and facing alternate across the sweep.
        if ((s + t) % 3 !== 0) return;
        const fps = (s + t) % 2 === 0 ? 60 : 20;
        const rotation = ((s + t) % 8) * (Math.PI / 4);
        if (!isBodyWalkable(start, rotation, PLAYER_RADIUS, world.geometry)) return;
        const outcome = simulateFollower(grid, start, rotation, target.goals[0]!, fps, {
          goals: target.goals,
          snap: false,
          arrivalTolerance: target.tolerance,
        });
        const inside = outcome.trail.find(
          (point) => !isWalkable(point, INSIDE_TOLERANCE, world.geometry),
        );
        if (!outcome.arrived || inside) {
          failures.push(
            `${target.name} from ${start.x.toFixed(2)},${start.z.toFixed(2)} @${fps}: ` +
              `${inside ? 'entered a prop' : 'stopped'} at ` +
              `${outcome.position.x.toFixed(2)},${outcome.position.z.toFixed(2)}`,
          );
        }
      });
    });
    expect(failures).toEqual([]);
  }, 120_000);
});

describe('narrow gaps', () => {
  const from = { x: -3, z: 0.1 };
  const to = { x: 3, z: 0.1 };

  it.each([0.75, 1.2])('walks through a %s gap', (gap) => {
    const grid = createWorldNavGrid(wallWithGap(gap, 0));
    const outcome = simulateFollower(grid, { x: -3, z: 0 }, 0, { x: 3, z: 0 }, 60, { snap: false });
    expect(outcome.arrived).toBe(true);
  });

  it('refuses a gap the body cannot pass', () => {
    const grid = createWorldNavGrid(wallWithGap(0.3));
    expect(planRoute(grid, from, [to])).toBeNull();
  });

  it('walks next to an unreachable point only when snapping is allowed', () => {
    const grid = createWorldNavGrid(wallWithGap(0.3));
    const route = planRoute(grid, from, [to], { snap: true });
    expect(route?.exact).toBe(false);
    expect(route!.goal.x).toBeLessThan(0);
  });
});

describe('seated players and dead ends', () => {
  const geometry = room([]);
  const grid = createWorldNavGrid(geometry);
  const from = { x: -3, z: 0 };
  const to = { x: 3, z: 0 };

  it('routes around a seated player', () => {
    const blockers = [{ x: 0, z: 0, radius: 0.28 }];
    const outcome = simulateFollower(grid, from, Math.PI / 2, to, 60, { blockers, snap: false });
    expect(outcome.arrived).toBe(true);
  });

  it('gives up after a bounded number of re-plans when it cannot move', () => {
    const walker = new RouteWalker(grid, [to]);
    let state = walker.next(from, 1 / 60);
    let seconds = 0;
    while (state.kind === 'walking' && seconds < 30) {
      seconds += 1 / 60;
      // The caller never applies the step: the walker is pinned in place.
      state = walker.next(from, 1 / 60);
    }
    expect(state.kind).toBe('failed');
    expect(walker.retries).toBe(MAX_REPLANS);
    expect(seconds).toBeLessThan(5.5);
    expect(walker.next(from, 1 / 60).kind).toBe('failed');
  });
});
