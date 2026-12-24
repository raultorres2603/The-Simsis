import { describe, expect, it } from 'vitest';
import {
  ALL_INTERACTABLES,
  CONTACT_STEP_MAX,
  findSeatAtPosition,
  geometryForObject,
  getInteractableAt,
  getInteractableById,
  getInteractablesForMap,
  getMealSpot,
  getSeatPose,
  isInsideInteractableFootprint,
  validateInteractableCatalog,
} from '../interactables';
import { findPathWithTarget } from '../pathfinding';
import { createWorldNavGrid } from '../navigation';
import { PLAYER_RADIUS, isBodyWalkable, isWalkable } from '../world';
import { CAFE_IDS } from '../cafe';
import { WORLDS, getWorldEntry, getWorldTargetAt } from './index';
import { CAFE_TABLE_TOP_Y } from './fixtures';
import { SEATING_DEFINITIONS, seatingCollider } from './seating';

const MALL_MAPS = ['mall', 'mall1'] as const;

describe.each(MALL_MAPS)('%s seating', (mapId) => {
  const world = WORLDS[mapId];
  const objects = getInteractablesForMap(mapId);
  const grid = createWorldNavGrid(world.geometry);

  it('offers places to sit: lounge sofas, café chairs, garden benches', () => {
    const kinds = new Set(objects.map((object) => object.type));
    for (const kind of ['sofa', 'armchair', 'chair', 'gardenBench'] as const) {
      expect(kinds.has(kind), kind).toBe(true);
    }
    const seats = objects.reduce((sum, object) => sum + object.seats.length, 0);
    expect(seats).toBeGreaterThanOrEqual(30);
  });

  it('registers every seating spec as an interactable of this map', () => {
    expect(objects).toHaveLength(world.seating.length);
    for (const spec of world.seating) {
      const object = getInteractableById(spec.id);
      expect(object?.map, spec.id).toBe(mapId);
      expect(object?.seats.length).toBe(SEATING_DEFINITIONS[spec.kind].seatOffsets.length);
    }
  });

  it('has unique ids across maps and passes the catalog validation', () => {
    expect(new Set(ALL_INTERACTABLES.map((object) => object.id)).size).toBe(
      ALL_INTERACTABLES.length,
    );
    expect(validateInteractableCatalog(objects)).toEqual([]);
  });

  it('keeps every seat solid and every contact point walkable on this map', () => {
    for (const object of objects) {
      const geometry = geometryForObject(object);
      expect(geometry).toBe(world.geometry);
      for (const seat of object.seats) {
        const pose = getSeatPose(object, seat.index);
        expect(pose, `${object.id}:${seat.index}`).not.toBeNull();
        if (!pose) continue;
        expect(isWalkable(pose.position, PLAYER_RADIUS, geometry), `${object.id} seat`).toBe(false);
        expect(isWalkable(pose.approach, PLAYER_RADIUS, geometry), `${object.id} contact`).toBe(
          true,
        );
        expect(isInsideInteractableFootprint(object, pose.position)).toBe(true);
        expect(findSeatAtPosition(pose.position, undefined, objects)).toEqual({
          objectId: object.id,
          seatIndex: seat.index,
        });
      }
    }
  });

  it('lets a standing body reach the contact of every seat from the arrival point', () => {
    const start = getWorldEntry(world, world.defaultEntry).position;
    for (const object of objects) {
      for (const seat of object.seats) {
        const pose = getSeatPose(object, seat.index);
        if (!pose) continue;
        const path = findPathWithTarget(start, pose.approach, undefined, grid);
        expect(path, `${object.id}:${seat.index}`).not.toBeNull();
        if (!path) continue;
        const last = path[path.length - 1]!;
        // The follower ends on the nav grid; the scripted contact step covers the rest.
        expect(
          Math.hypot(last.x - pose.approach.x, last.z - pose.approach.z),
          `${object.id}:${seat.index}`,
        ).toBeLessThanOrEqual(CONTACT_STEP_MAX);
      }
    }
  });

  it('resolves clicks on furniture of this map only', () => {
    const first = objects[0]!;
    expect(getInteractableAt(first.position.x, first.position.z, mapId)?.map).toBe(mapId);
    const other = MALL_MAPS.find((candidate) => candidate !== mapId)!;
    const hitOnOther = getInteractableAt(first.position.x, first.position.z, other);
    expect(hitOnOther?.id).not.toBe(first.id);
  });

  it('keeps furniture from overlapping each other or the walls', () => {
    const boxes = world.geometry.colliders;
    for (const spec of world.seating) {
      const mine = seatingCollider(spec);
      expect(mine.minX).toBeGreaterThanOrEqual(world.geometry.bounds.minX);
      expect(mine.maxX).toBeLessThanOrEqual(world.geometry.bounds.maxX);
      for (const box of boxes) {
        if (box.label === spec.id) continue;
        const overlaps =
          mine.minX < box.maxX - 1e-6 &&
          mine.maxX > box.minX + 1e-6 &&
          mine.minZ < box.maxZ - 1e-6 &&
          mine.maxZ > box.minZ + 1e-6;
        expect(overlaps, `${spec.id} overlaps ${box.label}`).toBe(false);
      }
    }
  });

  it('keeps the arrival entries and every portal approach reachable', () => {
    for (const entry of world.entries) {
      expect(isBodyWalkable(entry.position, entry.rotation, PLAYER_RADIUS, world.geometry)).toBe(
        true,
      );
      for (const portal of world.portals) {
        expect(
          findPathWithTarget(entry.position, portal.approach, undefined, grid),
          `${entry.id} -> ${portal.id}`,
        ).not.toBeNull();
      }
    }
  });
});

describe('coffee counters', () => {
  it('has one café per floor, each with a solid counter and a reachable approach', () => {
    const ids = MALL_MAPS.flatMap((map) => WORLDS[map].cafes.map((cafe) => cafe.id));
    expect(ids.sort()).toEqual([...CAFE_IDS].sort());
    for (const map of MALL_MAPS) {
      const world = WORLDS[map];
      const grid = createWorldNavGrid(world.geometry);
      const start = getWorldEntry(world, world.defaultEntry).position;
      for (const cafe of world.cafes) {
        expect(isWalkable(cafe.counter, PLAYER_RADIUS, world.geometry), cafe.id).toBe(false);
        expect(isWalkable(cafe.approach, PLAYER_RADIUS, world.geometry), cafe.id).toBe(true);
        expect(
          Math.hypot(cafe.approach.x - cafe.counter.x, cafe.approach.z - cafe.counter.z),
        ).toBeLessThanOrEqual(cafe.interactionRadius);
        expect(findPathWithTarget(start, cafe.approach, undefined, grid), cafe.id).not.toBeNull();
        expect(getWorldTargetAt(world, cafe.counter.x, cafe.counter.z)).toEqual({
          kind: 'cafe',
          cafe,
        });
      }
    }
  });

  it('connects the two floors with an escalator in both directions', () => {
    const up = WORLDS.mall.portals.find((portal) => portal.target.map === 'mall1');
    const down = WORLDS.mall1.portals.find((portal) => portal.target.map === 'mall');
    expect(up?.target.entry).toBe('escalator-up');
    expect(down?.target.entry).toBe('escalator-down');
  });
});

describe('mall1 furniture showroom (TASK-055)', () => {
  const world = WORLDS.mall1;
  const beds = getInteractablesForMap('mall1').filter((object) => object.type === 'bed');

  it('offers three single-occupancy beds that only advertise sleep', () => {
    expect(beds).toHaveLength(3);
    for (const bed of beds) {
      expect(bed.actions).toEqual(['sleep']);
      expect(bed.seats).toHaveLength(1);
      expect(bed.seats[0]?.lyingInset).toBeGreaterThan(0);
    }
  });

  it('offers dining only at chairs that face a café table, with the plate on it (TASK-070)', () => {
    for (const map of ['mall', 'mall1'] as const) {
      const tables = WORLDS[map].fixtures.filter((item) => item.kind === 'cafeTable');
      const diners = getInteractablesForMap(map).filter((object) =>
        object.actions.includes('dine'),
      );
      expect(diners.length).toBe(tables.length * 2);
      for (const object of diners) {
        expect(object.type).toBe('chair');
        expect(object.actions[0]).toBe('sit');
        const spot = getMealSpot(object, 0)!;
        expect(spot.y).toBe(CAFE_TABLE_TOP_Y);
        const inside = tables.some(
          (table) =>
            Math.hypot(spot.x - table.position.x, spot.z - table.position.z) + 0.115 <= table.halfX,
        );
        expect(inside, object.id).toBe(true);
      }
    }
    expect(getMealSpot(getInteractableById('bench-0'), 0)).toBeNull();
    expect(getMealSpot(null, 0)).toBeNull();
  });

  it('keeps chairs and sofas sit-only so sleep never appears without a bed', () => {
    for (const map of ['plaza', 'mall', 'mall1'] as const) {
      for (const object of getInteractablesForMap(map)) {
        if (object.type === 'bed') continue;
        expect(object.actions, object.id).not.toContain('sleep');
      }
    }
  });

  it('puts every bed inside the showroom with a reachable, walkable approach', () => {
    const grid = createWorldNavGrid(world.geometry);
    const start = getWorldEntry(world, world.defaultEntry).position;
    const showroom = world.fixtures.find((fixture) => fixture.kind === 'showroom');
    expect(showroom).toBeDefined();
    for (const bed of beds) {
      const pose = getSeatPose(bed, 0);
      expect(pose, bed.id).not.toBeNull();
      if (!pose) continue;
      expect(pose.lyingInset).toBeGreaterThan(0);
      expect(isWalkable(pose.approach, PLAYER_RADIUS, world.geometry), bed.id).toBe(true);
      expect(findPathWithTarget(start, pose.approach, undefined, grid), bed.id).not.toBeNull();
      expect(Math.abs(bed.position.x - (showroom?.position.x ?? 0))).toBeLessThan(
        (showroom?.halfX ?? 0) - 1,
      );
    }
  });

  it('blocks walking through the showroom walls', () => {
    const colliders = world.geometry.colliders.filter(
      (collider) => collider.label === 'mall1-showroom',
    );
    expect(colliders.length).toBeGreaterThanOrEqual(4);
    for (const bed of beds) {
      // The bed itself is solid: nobody walks over the mattress.
      expect(isWalkable(bed.position, PLAYER_RADIUS, world.geometry), bed.id).toBe(false);
    }
  });
});
