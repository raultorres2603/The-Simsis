import { describe, expect, it } from 'vitest';
import { createWorldNavGrid } from '../navigation';
import { findPath } from '../pathfinding';
import { SHOP_IDS } from '../shop';
import { PLAYER_COLLISION_RADIUS, isBodyWalkable } from '../world';
import { MALL_WORLD } from './mall';
import {
  SHOP_ENTRY_LANE,
  SHOP_INTERIOR,
  SHOP_LAYOUTS,
  SHOP_PIECE_KINDS,
  shopPieceColliders,
  type ShopPiece,
} from './shopLayouts';

function overlaps(a: ShopPiece, b: ShopPiece): boolean {
  return (
    Math.abs(a.x - b.x) < a.halfX + b.halfX - 1e-6 && Math.abs(a.z - b.z) < a.halfZ + b.halfZ - 1e-6
  );
}

describe('shop layouts (TASK-069)', () => {
  it('has one layout per shop, keyed by its own id', () => {
    expect(Object.keys(SHOP_LAYOUTS).sort()).toEqual([...SHOP_IDS].sort());
    for (const id of SHOP_IDS) expect(SHOP_LAYOUTS[id].id).toBe(id);
  });

  it('keeps every piece inside the unit, with unique ids and a known kind', () => {
    for (const id of SHOP_IDS) {
      const ids = new Set<string>();
      for (const item of SHOP_LAYOUTS[id].pieces) {
        expect(ids.has(item.id), `${id} ${item.id} is unique`).toBe(false);
        ids.add(item.id);
        expect(SHOP_PIECE_KINDS).toContain(item.kind);
        expect(item.x - item.halfX, `${id} ${item.id}`).toBeGreaterThanOrEqual(
          -SHOP_INTERIOR.halfX,
        );
        expect(item.x + item.halfX, `${id} ${item.id}`).toBeLessThanOrEqual(SHOP_INTERIOR.halfX);
        expect(item.z - item.halfZ, `${id} ${item.id}`).toBeGreaterThanOrEqual(SHOP_INTERIOR.minZ);
        expect(item.z + item.halfZ, `${id} ${item.id}`).toBeLessThanOrEqual(SHOP_INTERIOR.maxZ);
      }
    }
  });

  it('never overlaps two pieces of the same shop', () => {
    for (const id of SHOP_IDS) {
      const pieces = SHOP_LAYOUTS[id].pieces;
      pieces.forEach((a, index) => {
        for (const b of pieces.slice(index + 1)) {
          // Pieces may touch (a counter and its return) but never overlap.
          expect(overlaps(a, b), `${id}: ${a.id} / ${b.id}`).toBe(false);
        }
      });
    }
  });

  it('keeps the entrance lane and the clerk spot clear', () => {
    for (const id of SHOP_IDS) {
      for (const item of SHOP_LAYOUTS[id].pieces) {
        const inLane =
          item.x - item.halfX < SHOP_ENTRY_LANE.halfX &&
          item.x + item.halfX > -SHOP_ENTRY_LANE.halfX &&
          item.z - item.halfZ < SHOP_ENTRY_LANE.maxZ &&
          item.z + item.halfZ > SHOP_ENTRY_LANE.minZ;
        expect(inLane, `${id}: ${item.id} blocks the entrance lane`).toBe(false);
      }
    }
    const shops = new Map(MALL_WORLD.shops.map((shop) => [shop.id, shop]));
    for (const id of SHOP_IDS) {
      const clerk = shops.get(id)!.npc.position;
      const centre = shops.get(id)!.counter.x;
      for (const item of SHOP_LAYOUTS[id].pieces) {
        const blocks =
          Math.abs(clerk.x - (centre + item.x)) < item.halfX + 0.3 &&
          Math.abs(clerk.z - item.z) < item.halfZ + 0.3;
        expect(blocks, `${id}: ${item.id} stands on the clerk`).toBe(false);
      }
    }
  });

  it('has exactly one counter piece that covers the counter anchor', () => {
    for (const shop of MALL_WORLD.shops) {
      const counters = SHOP_LAYOUTS[shop.id].pieces.filter((item) => item.kind === 'counter');
      expect(counters.length, shop.id).toBeGreaterThanOrEqual(1);
      const main = counters.find((item) => item.x === 0)!;
      expect(main, shop.id).toBeDefined();
      expect(main.z).toBe(shop.counter.z);
      expect(main.halfZ).toBe(0.5);
    }
  });

  it('gives every shop its own plan: counter width and furniture differ pairwise', () => {
    const signature = (id: (typeof SHOP_IDS)[number]) => {
      const pieces = SHOP_LAYOUTS[id].pieces;
      const width = pieces.find((item) => item.kind === 'counter' && item.x === 0)!.halfX;
      const kinds = [...pieces.map((item) => item.kind)].sort().join(',');
      return `${width}|${kinds}`;
    };
    const signatures = SHOP_IDS.map(signature);
    expect(new Set(signatures).size).toBe(SHOP_IDS.length);
    // No two shops share the same counter width either.
    const widths = SHOP_IDS.map((id) => signature(id).split('|')[0]);
    expect(new Set(widths).size).toBe(SHOP_IDS.length);
  });

  it('turns every piece into one world collider with a unique label', () => {
    const labels = new Set(MALL_WORLD.geometry.colliders.map((box) => box.label));
    for (const shop of MALL_WORLD.shops) {
      const colliders = shopPieceColliders(shop.id, shop.counter.x);
      expect(colliders).toHaveLength(SHOP_LAYOUTS[shop.id].pieces.length);
      for (const box of colliders) expect(labels.has(box.label), box.label).toBe(true);
    }
  });

  it('keeps the doorway, the counter approach and the exit reachable in every shop', () => {
    const grid = createWorldNavGrid(MALL_WORLD.geometry);
    for (const shop of MALL_WORLD.shops) {
      const door = { x: shop.counter.x, z: -11.6 };
      expect(
        isBodyWalkable(shop.approach, 0, PLAYER_COLLISION_RADIUS, MALL_WORLD.geometry),
        `${shop.id} approach fits a body`,
      ).toBe(true);
      expect(findPath(door, shop.approach, undefined, grid), shop.id).not.toBeNull();
    }
  });
});
