import { describe, expect, it } from 'vitest';
import {
  CONTACT_STEP_MAX,
  getInteractableById,
  getInteractablesForMap,
  getMealSpot,
  getSeatPose,
  getSeatStaging,
  validateInteractableCatalog,
} from '../interactables';
import { createWorldNavGrid, planRoute } from '../navigation';
import { isWalkable } from '../world';
import { STARTER_STRUCTURE, homePlan } from '../homeStructure';
import { WORLDS, getWorldEntry, getWorldTargetAt } from './index';

describe.each(['street', 'house'] as const)('%s', (mapId) => {
  const world = WORLDS[mapId];
  const objects = getInteractablesForMap(mapId);
  const grid = createWorldNavGrid(world.geometry);

  it('has a valid catalog', () => {
    expect(validateInteractableCatalog(objects)).toEqual([]);
  });

  it('lets a player walk to every seat and door from every entry', () => {
    for (const entry of world.entries) {
      for (const portal of world.portals) {
        const route = planRoute(grid, entry.position, [portal.approach]);
        expect(route?.exact, `${entry.id} -> ${portal.id}`).toBe(true);
      }
      for (const object of objects) {
        for (const seat of object.seats) {
          const name = `${entry.id} -> ${object.id}:${seat.index}`;
          const staging = getSeatStaging(object, seat.index);
          const contact = getSeatPose(object, seat.index)!.approach;
          expect(staging.length, name).toBeGreaterThan(0);
          for (const point of staging) {
            expect(Math.hypot(point.x - contact.x, point.z - contact.z)).toBeLessThanOrEqual(
              CONTACT_STEP_MAX,
            );
          }
          expect(planRoute(grid, entry.position, staging)?.exact, name).toBe(true);
        }
      }
    }
  });

  it('opens each door from its own spot', () => {
    for (const portal of world.portals) {
      const hit = getWorldTargetAt(world, portal.position.x, portal.position.z);
      expect(hit?.kind === 'portal' && hit.portal.id).toBe(portal.id);
    }
  });
});

describe('the starter flat', () => {
  const world = WORLDS.house;

  it('has a bed, a sofa and a table to eat at', () => {
    const actions = new Set(getInteractablesForMap('house').flatMap((object) => object.actions));
    expect([...actions].sort()).toEqual(['dine', 'sit', 'sleep']);
    expect(getMealSpot(getInteractableById('house-chair-n'), 0)).not.toBeNull();
    expect(getMealSpot(getInteractableById('house-chair-s'), 0)).not.toBeNull();
  });

  it('has a doorway in each gap between two inner walls, free to walk through', () => {
    const { doorways, walls } = homePlan(STARTER_STRUCTURE);
    expect(doorways).toHaveLength(2);
    for (const door of doorways) {
      for (const z of [door.min, door.max]) {
        const touching = walls.filter(
          (wall) =>
            wall.minX <= door.across &&
            wall.maxX >= door.across &&
            Math.min(Math.abs(wall.minZ - z), Math.abs(wall.maxZ - z)) < 1e-9,
        );
        expect(touching, `${door.id} at ${z}`).toHaveLength(1);
      }
      expect(
        isWalkable({ x: door.across, z: (door.min + door.max) / 2 }, 0.22, world.geometry),
      ).toBe(true);
    }
  });

  it('has a kitchen and a bathroom a player can stand in', () => {
    const grid = createWorldNavGrid(world.geometry);
    const start = getWorldEntry(world, undefined).position;
    for (const point of [
      { x: -0.4, z: -2.3 },
      { x: -3.6, z: -1.9 },
      { x: -2.4, z: 0.6 },
    ]) {
      expect(planRoute(grid, start, [point])?.exact, `${point.x},${point.z}`).toBe(true);
    }
  });
});
