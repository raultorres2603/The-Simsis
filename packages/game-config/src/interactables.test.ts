import { describe, expect, it } from 'vitest';
import {
  ACTIONS,
  MAX_SETTLE_DISTANCE,
  SIT_ENTER_PHASE,
  STAND_EXIT_PHASE,
  isAnchoredAction,
} from './actions';
import { PLAYER_START } from './gameplay';
import { findPathWithTarget } from './pathfinding';
import { BENCH_TRANSFORMS, PLAYER_RADIUS, isWalkable } from './world';
import {
  INTERACTABLES,
  SEAT_APPROACH_DISTANCE,
  chooseFreeSeat,
  findNearestInteractable,
  findSeatAtPosition,
  getInteractableActionProfile,
  getInteractableAt,
  getInteractableById,
  getSeatPose,
  localToWorld,
  seatKey,
  validateInteractableCatalog,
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
    expect(seat.approach.x).toBeCloseTo(0.6, 6);
    expect(seat.approach.z).toBeCloseTo(7.36, 6);
    expect(isWalkable(seat.approach)).toBe(true);
  });

  it('keeps every sittable seat contact walkable and outside the seated point', () => {
    for (const object of INTERACTABLES) {
      for (const seat of object.seats) {
        if (seat.sittable === false) continue;
        const pose = getSeatPose(object, seat.index);
        expect(pose, `${object.id} seat ${seat.index}`).not.toBeNull();
        if (!pose) continue;

        expect(isWalkable(pose.position), `${object.id} seat ${seat.index} is a seat`).toBe(false);
        expect(isWalkable(pose.approach), `${object.id} seat ${seat.index} contact`).toBe(true);
        expect(
          Math.hypot(pose.position.x - pose.approach.x, pose.position.z - pose.approach.z),
        ).toBeLessThanOrEqual(SEAT_APPROACH_DISTANCE + 0.02);
        expect(Number.isFinite(pose.approachRotation)).toBe(true);
      }
    }
  });

  it('reaches every sittable contact from the player start on the nav grid', () => {
    for (const object of INTERACTABLES) {
      for (const seat of object.seats) {
        if (seat.sittable === false) continue;
        const pose = getSeatPose(object, seat.index);
        expect(pose).not.toBeNull();
        if (!pose) continue;

        const path = findPathWithTarget(PLAYER_START, pose.approach);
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

  it('fails the blocked bench-2 seat instead of searching a distant ring', () => {
    const bench = getInteractableById('bench-2');
    expect(bench).not.toBeNull();
    if (!bench) return;

    for (const seat of bench.seats) {
      const pose = getSeatPose(bench, seat.index);
      if (seat.sittable === false) {
        expect(pose, `bench-2 seat ${seat.index} must fail`).toBeNull();
        continue;
      }
      expect(pose).not.toBeNull();
      if (!pose) continue;
      expect(isWalkable(pose.approach, PLAYER_RADIUS)).toBe(true);
      // The contact is the direct front point, not a 1.8-unit fallback.
      const ideal = localToWorld(
        bench,
        seat.offset[0],
        seat.offset[1] + getInteractableActionProfile(bench, 'sit').approachDistance,
      );
      expect(pose.approach).toEqual(ideal);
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
      map: 'plaza',
      type: 'bench',
      position,
      rotation: 0,
      actions: ['sit'],
      seats: [],
      interactionRadius: 2,
      actionProfiles: {
        sit: {
          approachRule: 'seat-front-walkable',
          approachDistance: SEAT_APPROACH_DISTANCE,
          maxSettleDistance: MAX_SETTLE_DISTANCE,
        },
      },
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

/**
 * Test-only fixture proving the checklist: a brand new object id reuses the
 * existing `sit` action, clips, phase profile, and localized label with no
 * component or room special case. It is never added to the live plaza.
 */
function syntheticChair(overrides: Partial<InteractableObject> = {}): InteractableObject {
  return {
    id: 'synthetic-chair',
    map: 'plaza',
    type: 'bench',
    position: { x: 2.5, z: 8.5 },
    rotation: 0,
    actions: ['sit'],
    seats: [{ index: 0, offset: [0, 0], rotation: 0, surfaceHeight: 0.5, hipClearance: 0.05 }],
    interactionRadius: 1.2,
    actionProfiles: {
      sit: {
        approachRule: 'seat-front-walkable',
        approachDistance: SEAT_APPROACH_DISTANCE,
        maxSettleDistance: MAX_SETTLE_DISTANCE,
      },
    },
    ...overrides,
  };
}

describe('synthetic interactable checklist', () => {
  it('resolves a new chair through the existing sit action without special cases', () => {
    const chair = syntheticChair();
    expect(chair.id).not.toBe('bench-0');
    expect(isAnchoredAction('sit')).toBe(true);
    expect(ACTIONS.sit.label).toBe('actions.sit');

    const pose = getSeatPose(chair, 0, 'sit');
    expect(pose).not.toBeNull();
    if (!pose) return;
    expect(pose.actionId).toBe('sit');
    expect(pose.objectId).toBe('synthetic-chair');
    expect(pose.surfaceHeight).toBe(0.5);
    expect(pose.hipClearance).toBe(0.05);
    expect(pose.collisionExemption).toBe('scripted-anchor-segment');
    expect(isWalkable(pose.approach)).toBe(true);
    expect(
      Math.hypot(pose.position.x - pose.approach.x, pose.position.z - pose.approach.z),
    ).toBeLessThanOrEqual(MAX_SETTLE_DISTANCE);
  });

  it('validates the live and synthetic catalogs', () => {
    expect(validateInteractableCatalog(INTERACTABLES)).toEqual([]);
    expect(validateInteractableCatalog([...INTERACTABLES, syntheticChair()])).toEqual([]);
  });

  it('rejects duplicate ids and seat indices', () => {
    const errors = validateInteractableCatalog([syntheticChair(), syntheticChair()]);
    expect(errors.some((error) => error.includes('duplicate interactable id'))).toBe(true);

    const duplicateSeat = syntheticChair({
      seats: [
        { index: 0, offset: [0, 0], rotation: 0, surfaceHeight: 0.5, hipClearance: 0.05 },
        { index: 0, offset: [0.4, 0], rotation: 0, surfaceHeight: 0.5, hipClearance: 0.05 },
      ],
    });
    expect(validateInteractableCatalog([duplicateSeat])).toEqual(
      expect.arrayContaining([expect.stringContaining('duplicate seat index')]),
    );
  });

  it('rejects missing profiles, missing releases, and negative geometry', () => {
    const missingProfile = syntheticChair({ actionProfiles: {} });
    expect(validateInteractableCatalog([missingProfile])).toEqual(
      expect.arrayContaining([expect.stringContaining('missing action profile')]),
    );

    const noRelease = {
      ...ACTIONS,
      stand: {
        ...ACTIONS.stand,
        execution: { ...ACTIONS.stand.execution, mode: 'overlay' as const },
      },
    } as typeof ACTIONS;
    expect(validateInteractableCatalog([syntheticChair()], noRelease)).toEqual(
      expect.arrayContaining([expect.stringContaining('no release definition')]),
    );

    const negatives = syntheticChair({
      seats: [{ index: 0, offset: [0, 0], rotation: 0, surfaceHeight: -1, hipClearance: -0.1 }],
    });
    const negativeErrors = validateInteractableCatalog([negatives]);
    expect(negativeErrors).toEqual(
      expect.arrayContaining([
        expect.stringContaining('negative surface height'),
        expect.stringContaining('negative hip clearance'),
      ]),
    );
  });

  it('rejects reversed windows, visible ends beyond the clip, and unwalkable approaches', () => {
    const reversedPhase = {
      ...SIT_ENTER_PHASE,
      settleWindowSourceSeconds: [2.9, 1.8] as const,
    };
    const reversedActions = {
      ...ACTIONS,
      sit: {
        ...ACTIONS.sit,
        execution: {
          ...(ACTIONS.sit.execution as Extract<typeof ACTIONS.sit.execution, { mode: 'anchored' }>),
          enterPhase: reversedPhase,
        },
      },
    } as typeof ACTIONS;
    expect(validateInteractableCatalog([syntheticChair()], reversedActions)).toEqual(
      expect.arrayContaining([expect.stringContaining('invalid settle window')]),
    );

    const longEndActions = {
      ...ACTIONS,
      sit: {
        ...ACTIONS.sit,
        execution: {
          ...(ACTIONS.sit.execution as Extract<typeof ACTIONS.sit.execution, { mode: 'anchored' }>),
          enterPhase: { ...SIT_ENTER_PHASE, visibleEndSourceSeconds: 10 },
        },
      },
    } as typeof ACTIONS;
    expect(validateInteractableCatalog([syntheticChair()], longEndActions)).toEqual(
      expect.arrayContaining([expect.stringContaining('visible end exceeds')]),
    );

    // A non-finite origin cannot resolve a contact, so validation rejects it.
    const blocked = syntheticChair({ position: { x: Number.NaN, z: 0 } });
    expect(validateInteractableCatalog([blocked])).toEqual(
      expect.arrayContaining([expect.stringContaining('could not resolve pose')]),
    );
  });

  it('rejects over-distance and over-speed settles', () => {
    const tooFar = syntheticChair({
      actionProfiles: {
        sit: {
          approachRule: 'seat-front-walkable',
          approachDistance: SEAT_APPROACH_DISTANCE,
          maxSettleDistance: 0.2,
        },
      },
    });
    const farErrors = validateInteractableCatalog([tooFar]);
    expect(farErrors).toEqual(expect.arrayContaining([expect.stringContaining('settle distance')]));

    const fastActions = {
      ...ACTIONS,
      sit: {
        ...ACTIONS.sit,
        execution: {
          ...(ACTIONS.sit.execution as Extract<typeof ACTIONS.sit.execution, { mode: 'anchored' }>),
          enterPhase: {
            ...SIT_ENTER_PHASE,
            settleWindowSourceSeconds: [1.0, 1.05] as const,
            verticalWindowSourceSeconds: [1.0, 1.05] as const,
          },
        },
      },
    } as typeof ACTIONS;
    expect(validateInteractableCatalog([syntheticChair()], fastActions)).toEqual(
      expect.arrayContaining([expect.stringContaining('peak settle speed')]),
    );

    // The shipped exit profile remains valid for the same distance.
    expect(STAND_EXIT_PHASE.settleWindowSourceSeconds).toEqual([1.2, 2.4]);
  });
});
