import { SHOP_IDS, SHOP_LAYOUTS, MALL_WORLD } from '@the-simsis/game-config';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import type { DetailLevel } from '../../settings/GraphicsConfig';
import { disposeSlots, triangleCount, type MallSlot } from './geometryKit';
import { createMallMaterials } from './mallMaterials';
import { buildShopGeometry } from './shopGeometry';
import { createShopSurfaces } from './shopMaterials';
import { SHOP_PALETTES } from './shopPalette';

const LEVELS: DetailLevel[] = ['low', 'medium', 'high', 'ultra'];

/** The slots a shop re-tints; every other slot is shared with the rest of the mall. */
const TINTED: readonly MallSlot[] = [
  'plaster',
  'taupe',
  'metal',
  'neon',
  'fabric',
  'cloth1',
  'cloth2',
  'cloth3',
  'cloth4',
];

describe('shop palettes (TASK-069)', () => {
  it('defines one palette per shop with its own colours and floor treatment', () => {
    expect(Object.keys(SHOP_PALETTES).sort()).toEqual([...SHOP_IDS].sort());
    const walls = SHOP_IDS.map((id) => SHOP_PALETTES[id].wall);
    const accents = SHOP_IDS.map((id) => SHOP_PALETTES[id].accent);
    const floors = SHOP_IDS.map((id) => SHOP_PALETTES[id].floor);
    const themes = SHOP_IDS.map((id) => SHOP_PALETTES[id].theme);
    for (const list of [walls, accents, floors, themes]) {
      expect(new Set(list).size).toBe(SHOP_IDS.length);
    }
    for (const id of SHOP_IDS) {
      for (const colour of [
        ...SHOP_PALETTES[id].cloth,
        SHOP_PALETTES[id].wall,
        SHOP_PALETTES[id].accent,
        SHOP_PALETTES[id].signBackground,
      ]) {
        expect(colour).toMatch(/^#[0-9a-f]{6}$/);
      }
    }
  });
});

describe('shop fit-out geometry (TASK-069)', () => {
  it('builds a different fit-out for each shop at every detail level', () => {
    for (const level of LEVELS) {
      const counts = SHOP_IDS.map((id) => {
        const slots = buildShopGeometry(id, level);
        const count = triangleCount(slots);
        const slotNames = Object.keys(slots).sort().join(',');
        disposeSlots(slots);
        return `${count}|${slotNames}`;
      });
      expect(new Set(counts).size, level).toBe(SHOP_IDS.length);
    }
  });

  it('draws every kind of piece the floor plans use', () => {
    // Every plan piece kind has a builder: a plan with it gains triangles over the empty room.
    const kinds = new Set(SHOP_IDS.flatMap((id) => SHOP_LAYOUTS[id].pieces.map((p) => p.kind)));
    expect(kinds.size).toBeGreaterThanOrEqual(10);
    for (const id of SHOP_IDS) {
      const slots = buildShopGeometry(id, 'high');
      expect(triangleCount(slots), id).toBeGreaterThan(1500);
      disposeSlots(slots);
    }
  });

  it('is deterministic for the same shop and level', () => {
    const first = buildShopGeometry('olaStreet', 'high');
    const second = buildShopGeometry('olaStreet', 'high');
    expect(triangleCount(first)).toBe(triangleCount(second));
    expect(first.cloth1?.getAttribute('position').array).toEqual(
      second.cloth1?.getAttribute('position').array,
    );
    disposeSlots(first);
    disposeSlots(second);
  });

  it('draws a counter top at least as wide as the counter collider', () => {
    for (const shop of MALL_WORLD.shops) {
      const slots = buildShopGeometry(shop.id, 'high');
      const box = new THREE.Box3();
      const main = SHOP_LAYOUTS[shop.id].pieces.find((p) => p.kind === 'counter' && p.x === 0)!;
      slots.wood?.computeBoundingBox();
      box.copy(slots.wood!.boundingBox!);
      expect(box.min.x, shop.id).toBeLessThanOrEqual(-main.halfX);
      expect(box.max.x, shop.id).toBeGreaterThanOrEqual(main.halfX);
      disposeSlots(slots);
    }
  });
});

describe('shop surfaces (TASK-069)', () => {
  for (const quality of ['basic', 'standard', 'physical'] as const) {
    it(`re-tints only the palette slots and frees only its own copies (${quality})`, () => {
      const mall = createMallMaterials({ anisotropy: 1, quality });
      for (const id of SHOP_IDS) {
        const palette = SHOP_PALETTES[id];
        const surfaces = createShopSurfaces(mall, palette);
        for (const slot of TINTED) {
          expect(surfaces.slots[slot], `${id} ${slot}`).not.toBe(mall.slots[slot]);
        }
        expect(surfaces.slots.wood).toBe(mall.slots.wood);
        expect(surfaces.slots.glass).toBe(mall.slots.glass);
        const wall = surfaces.slots.plaster as THREE.MeshLambertMaterial;
        expect(wall.color.getHexString()).toBe(new THREE.Color(palette.wall).getHexString());
        // The shared material is never touched.
        expect((mall.slots.plaster as THREE.MeshLambertMaterial).color.getHexString()).not.toBe(
          new THREE.Color(palette.wall).getHexString(),
        );
        expect(surfaces.floor === null).toBe(palette.floor === 'oak');
        let disposed = 0;
        const shared = mall.slots.plaster;
        shared.addEventListener('dispose', () => (disposed += 1));
        surfaces.dispose();
        expect(disposed).toBe(0);
      }
      mall.dispose();
    });
  }

  it('gives the floor overlays a flat colour: no mall grain or mineral map smeared over 10 m', () => {
    const mall = createMallMaterials({ anisotropy: 1, quality: 'physical' });
    for (const id of SHOP_IDS) {
      const surfaces = createShopSurfaces(mall, SHOP_PALETTES[id]);
      const floor = surfaces.floor as THREE.MeshStandardMaterial | null;
      if (floor) {
        expect(floor.map, id).toBeNull();
        expect(floor.normalMap, id).toBeNull();
      }
      surfaces.dispose();
    }
    mall.dispose();
  });
});
