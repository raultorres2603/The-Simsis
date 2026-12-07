import { describe, expect, it } from 'vitest';
import { PLAYER_START } from './gameplay';
import { findPath } from './pathfinding';
import { BENCH_TRANSFORMS, PLAYER_RADIUS, isWalkable } from './world';
import {
  INTERACTABLES,
  SEAT_APPROACH_DISTANCE,
  chooseFreeSeat,
  findNearestInteractable,
  findSeatAtPosition,
  getInteractableAt,
  getInteractableById,
  getSeatPose,
  localToWorld,
  seatKey,
  type InteractableObject,
} from './interactables';

describe('interactable catalog', () => {
  it('registers the three plaza benches with the sit action', () => {
    expect(INTERACTABLES).toHaveLength(3);
    for (const object of INTERACTABLES) {
      expect(object.type).toBe('bench');
      expect(object.actions).toEqual(['sit']);
      expect(object.seats).toHaveLength(3);
      expect(object.interactionRadius).toBeGreaterThan(0);
    }
  });

  it('resolves bench-0 seat positions and rotations', () => {
    const bench = getInteractableById('bench-0');
    expect(bench).not.toBeNull();
    if (!bench) return;

    const seat = getSeatPose(bench, 0);
    expect(seat).not.toBeNull();
    if (!seat) return;

    expect(seat.position.x).toBeCloseTo(0.6, 6);
    expect(seat.position.z).toBeCloseTo(7.7, 6);
    expect(seat.rotation).toBeCloseTo(Math.PI, 6);
    expect(seat.approach.x).toBeCloseTo(0.75, 6);
    expect(seat.approach.z).toBeCloseTo(6.75, 6);
    expect(isWalkable(seat.approach)).toBe(true);
  });

  it('keeps every seat approach walkable and outside the seated point', () => {
    for (const object of INTERACTABLES) {
      for (const seat of object.seats) {
        const pose = getSeatPose(object, seat.index);
        expect(pose, `${object.id} seat ${seat.index}`).not.toBeNull();
        if (!pose) continue;

        expect(isWalkable(pose.position), `${object.id} seat ${seat.index} is a seat`).toBe(false);
        expect(isWalkable(pose.approach), `${object.id} seat ${seat.index} approach`).toBe(true);
        expect(
          Math.hypot(pose.position.x - pose.approach.x, pose.position.z - pose.approach.z),
        ).toBeGreaterThan(SEAT_APPROACH_DISTANCE - 1e-9);
        expect(Number.isFinite(pose.approachRotation)).toBe(true);
      }
    }
  });

  it('reaches every seat approach from the player start on the nav grid', () => {
    for (const object of INTERACTABLES) {
      for (const seat of object.seats) {
        const pose = getSeatPose(object, seat.index);
        expect(pose).not.toBeNull();
        if (!pose) continue;

        const path = findPath(PLAYER_START, pose.approach);
        expect(path, `${object.id} seat ${seat.index} path`).not.toBeNull();
        if (!path) continue;
        const last = path.at(-1);
        expect(last).toBeDefined();
        if (!last) continue;
        expect(
          Math.hypot(last.x - pose.approach.x, last.z - pose.approach.z),
          `${object.id} seat ${seat.index} final waypoint`,
        ).toBeLessThanOrEqual(0.05);
      }
    }
  });

  it('moves the rotated bench approach clear of the flower bed', () => {
    const bench = getInteractableById('bench-2');
    expect(bench).not.toBeNull();
    if (!bench) return;

    for (const seat of bench.seats) {
      const pose = getSeatPose(bench, seat.index);
      expect(pose).not.toBeNull();
      if (!pose) continue;
      expect(isWalkable(pose.approach, PLAYER_RADIUS)).toBe(true);
      // The ideal front point falls inside the flower-bed margin, so the
      // catalog must have searched outward instead of returning that point.
      const ideal = localToWorld(bench, seat.offset[0], seat.offset[1] + bench.approachDistance);
      expect(ideal).not.toEqual(pose.approach);
    }
  });
});

describe('click hit testing', () => {
  it('returns the object inside its interaction radius', () => {
    const bench = getInteractableById('bench-0');
    expect(bench).not.toBeNull();
    if (!bench) return;
    expect(getInteractableAt(bench.position.x, bench.position.z)?.id).toBe('bench-0');
    expect(getInteractableAt(bench.position.x + 1.2, bench.position.z)?.id).toBe('bench-0');
  });

  it('returns null outside every interaction radius', () => {
    expect(getInteractableAt(-10, -10)).toBeNull();
    expect(getInteractableAt(0, 0)).toBeNull();
  });

  it('returns the nearest object when interaction radii overlap', () => {
    const makeObject = (id: string, position: { x: number; z: number }): InteractableObject => ({
      id,
      type: 'bench',
      position,
      rotation: 0,
      actions: ['sit'],
      seats: [],
      interactionRadius: 2,
      approachDistance: 0.8,
    });
    const first = makeObject('first', { x: 0, z: 0 });
    const second = makeObject('second', { x: 1, z: 0 });

    expect(findNearestInteractable([first, second], 0.2, 0)?.id).toBe('first');
    expect(findNearestInteractable([first, second], 0.6, 0)?.id).toBe('second');
    expect(findNearestInteractable([first, second], 5, 0)).toBeNull();
  });

  it('resolves a single catalog object at its click-radius boundary', () => {
    const bench = getInteractableById('bench-1');
    expect(bench).not.toBeNull();
    if (!bench) return;
    expect(
      getInteractableAt(bench.position.x + bench.interactionRadius - 0.01, bench.position.z),
    ).toBe(bench);
    expect(
      getInteractableAt(bench.position.x + bench.interactionRadius + 0.01, bench.position.z),
    ).toBeNull();
  });
});

describe('rendered bench transforms', () => {
  it('mirrors the interactable bench positions and rotations', () => {
    const benches = INTERACTABLES.filter((object) => object.type === 'bench');
    expect(BENCH_TRANSFORMS).toHaveLength(benches.length);
    for (const transform of BENCH_TRANSFORMS) {
      const object = benches.find((bench) => bench.id === transform.id);
      expect(object?.position).toEqual(transform.position);
      expect(object?.rotation).toBe(transform.rotation);
    }
  });
});

describe('seat occupancy helpers', () => {
  it('recognises a server position on a seat', () => {
    const bench = getInteractableById('bench-0');
    expect(bench).not.toBeNull();
    if (!bench) return;
    const seat = getSeatPose(bench, 1);
    expect(seat).not.toBeNull();
    if (!seat) return;
    expect(findSeatAtPosition(seat.position)).toEqual({ objectId: 'bench-0', seatIndex: 1 });
    expect(findSeatAtPosition({ x: seat.position.x, z: seat.position.z + 0.5 })).toBeNull();
  });

  it('chooses the nearest free seat and skips occupied keys', () => {
    const bench = getInteractableById('bench-0');
    expect(bench).not.toBeNull();
    if (!bench) return;

    const nearest = chooseFreeSeat(bench, { x: 0.6, z: 6.9 }, new Set());
    expect(nearest?.index).toBe(0);

    const occupied = new Set([seatKey('bench-0', 0)]);
    const next = chooseFreeSeat(bench, { x: 0.6, z: 6.9 }, occupied);
    expect(next?.index).toBe(1);
  });

  it('returns null when every seat is occupied', () => {
    const bench = getInteractableById('bench-0');
    expect(bench).not.toBeNull();
    if (!bench) return;
    const occupied = new Set(bench.seats.map((seat) => seatKey(bench.id, seat.index)));
    expect(chooseFreeSeat(bench, { x: 0, z: 0 }, occupied)).toBeNull();
  });

  it('builds unambiguous seat keys', () => {
    expect(seatKey('bench-0', 2)).toBe('bench-0:2');
  });
});
