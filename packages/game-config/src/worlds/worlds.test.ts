import { describe, expect, it } from 'vitest';
import { PLAYER_RADIUS, isBodyWalkable, isWalkable } from '../world';
import { findPath, findPathWithTarget, snapToNearestReachable } from '../pathfinding';
import { createWorldNavGrid } from '../navigation';
import { MAP_IDS, houseRoomId, houseRoomOwner, mapIdForRoom, roomIdForMap } from '../maps';
import { SHOP_IDS } from '../shop';
import { translate } from '../i18n';
import { WORLDS, getWorldEntry, getWorldTargetAt, resolveShopExit, worldForRoom } from './index';

// `process` is not typed in this platform-neutral package, so read CI defensively.
const onCi = Boolean(
  (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env?.CI,
);
const P95_BUDGET_MS = onCi ? 20 : 5;
import { MALL_WORLD } from './mall';
import { PLAZA_WORLD } from './plaza';

describe('map ids', () => {
  it('derives the world from the room prefix', () => {
    expect(mapIdForRoom('plaza:001')).toBe('plaza');
    expect(mapIdForRoom('mall:001')).toBe('mall');
    expect(mapIdForRoom('cafe:002')).toBe('plaza');
    expect(mapIdForRoom('house:7d1b')).toBe('house');
    expect(roomIdForMap('street', 12)).toBe('street:012');
    expect(mapIdForRoom('nonsense')).toBe('plaza');
    expect(roomIdForMap('mall')).toBe('mall:001');
    expect(worldForRoom('mall:003')).toBe(MALL_WORLD);
    expect(worldForRoom('plaza:001')).toBe(PLAZA_WORLD);
  });

  it('names the owner of a house room and of no other', () => {
    expect(houseRoomOwner(houseRoomId('7d1b'))).toBe('7d1b');
    expect(houseRoomOwner('street:001')).toBeNull();
    expect(houseRoomOwner('house:')).toBeNull();
  });

  it('has a world for every map id', () => {
    for (const id of MAP_IDS) expect(WORLDS[id].id).toBe(id);
  });
});

describe.each(MAP_IDS)('%s world catalog', (mapId) => {
  const world = WORLDS[mapId];

  it('keeps every entry and portal approach on walkable ground', () => {
    expect(world.entries.some((entry) => entry.id === world.defaultEntry)).toBe(true);
    for (const entry of world.entries) {
      expect(isBodyWalkable(entry.position, entry.rotation, PLAYER_RADIUS, world.geometry)).toBe(
        true,
      );
    }
    for (const portal of world.portals) {
      expect(isWalkable(portal.approach, PLAYER_RADIUS, world.geometry), portal.id).toBe(true);
    }
  });

  it('points every portal at an existing entry of the other map', () => {
    for (const portal of world.portals) {
      const target = WORLDS[portal.target.map];
      expect(
        target.entries.some((entry) => entry.id === portal.target.entry),
        portal.id,
      ).toBe(true);
      expect(portal.target.map).not.toBe(mapId);
    }
  });

  it('links portals both ways', () => {
    for (const portal of world.portals) {
      const back = WORLDS[portal.target.map].portals.find(
        (candidate) => candidate.target.map === mapId,
      );
      expect(back, `${mapId} -> ${portal.target.map}`).toBeDefined();
    }
  });
});

describe('mall layout', () => {
  const world = MALL_WORLD;
  const grid = createWorldNavGrid(world.geometry);

  it('has four clothing shops and one barber, each once', () => {
    expect(world.shops.map((shop) => shop.id).sort()).toEqual([...SHOP_IDS].sort());
    expect(world.shops.filter((shop) => shop.id === 'barber')).toHaveLength(1);
    expect(world.shops.filter((shop) => shop.id !== 'barber')).toHaveLength(4);
  });

  it('keeps counters solid and approach/exit anchors walkable', () => {
    for (const shop of world.shops) {
      expect(isWalkable(shop.counter, PLAYER_RADIUS, world.geometry), shop.id).toBe(false);
      expect(isWalkable(shop.approach, PLAYER_RADIUS, world.geometry), shop.id).toBe(true);
      expect(isWalkable(shop.exit.position, PLAYER_RADIUS, world.geometry), shop.id).toBe(true);
      expect(
        Math.hypot(shop.approach.x - shop.counter.x, shop.approach.z - shop.counter.z),
      ).toBeLessThanOrEqual(shop.interactionRadius);
      // The exit anchor is outside the counter's reach.
      expect(
        Math.hypot(shop.exit.position.x - shop.counter.x, shop.exit.position.z - shop.counter.z),
      ).toBeGreaterThan(shop.interactionRadius);
    }
  });

  it('routes from the arrival gate to every counter approach and exit', () => {
    const start = getWorldEntry(world, 'plaza-gate').position;
    for (const shop of world.shops) {
      expect(findPathWithTarget(start, shop.approach, undefined, grid), shop.id).not.toBeNull();
      expect(findPath(shop.approach, shop.exit.position, undefined, grid), shop.id).not.toBeNull();
    }
    const portal = world.portals[0]!;
    expect(findPathWithTarget(shop0(), portal.approach, undefined, grid)).not.toBeNull();
  });

  it('snaps a click on a shelf to a reachable cell', () => {
    expect(snapToNearestReachable({ x: -24.5, z: -16 }, 5, grid)).not.toBeNull();
  });

  it('keeps pathfinding p95 under 5 ms on the 60x40 grid', () => {
    const from = { x: 0, z: 17 };
    const targets = [
      ...world.shops.map((shop) => shop.approach),
      { x: -27, z: 8 },
      { x: 27, z: 8 },
      { x: -27, z: 17 },
      { x: 27, z: -10 },
    ];
    // Warm the JIT first so cold-start cost is not counted as path time.
    for (const target of targets) findPathWithTarget(from, target, undefined, grid);
    const samples: number[] = [];
    for (let round = 0; round < 12; round += 1) {
      for (const target of targets) {
        const startedAt = performance.now();
        findPathWithTarget(from, target, undefined, grid);
        samples.push(performance.now() - startedAt);
      }
    }
    samples.sort((a, b) => a - b);
    const median = samples[Math.floor(samples.length * 0.5)]!;
    const p95 = samples[Math.floor(samples.length * 0.95)]!;
    // Same policy as pathfinding.test.ts: strict locally, a documented jitter
    // envelope on shared CI runners (they measured 5.4 to 11 ms for a ~0.5 ms
    // local path), and the median keeps the algorithm honest in both places.
    expect(median).toBeLessThan(onCi ? 10 : 5);
    expect(p95).toBeLessThan(P95_BUDGET_MS);
  });

  function shop0() {
    return world.shops[0]!.approach;
  }
});

describe('world click targets', () => {
  it('finds a shop counter and a portal, nothing in empty space', () => {
    const shop = MALL_WORLD.shops[2]!;
    const hit = getWorldTargetAt(MALL_WORLD, shop.counter.x + 0.5, shop.counter.z);
    expect(hit?.kind).toBe('shop');
    const gate = getWorldTargetAt(PLAZA_WORLD, 0.8, -12.8);
    expect(gate?.kind).toBe('portal');
    expect(getWorldTargetAt(MALL_WORLD, 0, 8)).toBeNull();
    expect(getWorldTargetAt(PLAZA_WORLD, 0, 0)).toBeNull();
  });
});

describe('shop-exit rule', () => {
  const shop = MALL_WORLD.shops[0]!;

  it('teleports to the shop exit anchor when the player is at the counter', () => {
    const result = resolveShopExit(MALL_WORLD, shop.id, shop.approach);
    expect(result).toEqual({
      ok: true,
      position: shop.exit.position,
      rotation: shop.exit.rotation,
    });
  });

  it('rejects an exit from far away and from the wrong shop', () => {
    expect(resolveShopExit(MALL_WORLD, shop.id, { x: 25, z: 15 })).toEqual({
      ok: false,
      code: 'too-far',
    });
    const other = MALL_WORLD.shops[3]!;
    expect(resolveShopExit(MALL_WORLD, other.id, shop.approach)).toEqual({
      ok: false,
      code: 'too-far',
    });
  });

  it('rejects unknown shops and any shop in the plaza', () => {
    expect(resolveShopExit(MALL_WORLD, 'nope', shop.approach)).toEqual({
      ok: false,
      code: 'invalid-shop',
    });
    expect(resolveShopExit(PLAZA_WORLD, shop.id, shop.approach)).toEqual({
      ok: false,
      code: 'invalid-shop',
    });
  });
});

describe('mall copy', () => {
  it('translates every shop greeting in both languages', () => {
    for (const id of SHOP_IDS) {
      const key = `shop.dialog.greeting.${id}` as const;
      expect(translate('es', key).length).toBeGreaterThan(5);
      expect(translate('en', key)).not.toBe(translate('es', key));
    }
  });
});

describe('entry spawn circle', () => {
  it('keeps all eight server spawn offsets walkable for every entry', () => {
    for (const mapId of MAP_IDS) {
      const world = WORLDS[mapId];
      for (const entry of world.entries) {
        for (let index = 0; index < 8; index += 1) {
          const angle = (index / 8) * Math.PI * 2;
          const spawn = {
            x: entry.position.x + Math.cos(angle) * 0.8,
            z: entry.position.z + Math.sin(angle) * 0.8,
          };
          expect(
            isBodyWalkable(spawn, entry.rotation, PLAYER_RADIUS, world.geometry),
            `${mapId}/${entry.id}/${index}`,
          ).toBe(true);
        }
      }
    }
  });
});
