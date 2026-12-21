import * as THREE from 'three';
import type { MallSlot } from './geometryKit';
import type { MallMaterials } from './mallMaterials';
import type { ShopFloor, ShopPalette } from './shopPalette';

/**
 * Surfaces of one shop: the mall's material slots with a handful of them re-tinted to the shop's
 * palette (back wall paint, trim, frames, upholstery, accent light and the four cloth colours),
 * plus the unit's floor overlay. Tinted copies share the original textures and programs, so a shop
 * costs a few small materials and no extra shader compile. The copies are owned here and freed by
 * `dispose`; the shared textures belong to the mall materials and are never disposed.
 */
export interface ShopSurfaces {
  readonly slots: Record<MallSlot, THREE.Material>;
  /** Floor overlay drawn above the oak planks; null keeps the planks themselves. */
  readonly floor: THREE.Material | null;
  readonly dispose: () => void;
}

type Coloured = THREE.Material & { color: THREE.Color };

function hasColour(material: THREE.Material): material is Coloured {
  return 'color' in material && (material as Coloured).color instanceof THREE.Color;
}

/** A copy of `base` in a new colour. */
function tinted(base: THREE.Material, colour: string): THREE.Material {
  const copy = base.clone();
  if (hasColour(copy)) copy.color.set(colour);
  return copy;
}

/** Slot each floor treatment is derived from, and how rough it reads. */
const FLOOR_BASE: Record<Exclude<ShopFloor, 'oak'>, { slot: MallSlot; roughness: number }> = {
  rubber: { slot: 'dark', roughness: 0.86 },
  resin: { slot: 'stone', roughness: 0.2 },
  concrete: { slot: 'plaster', roughness: 0.94 },
  chequer: { slot: 'stone', roughness: 0.18 },
};

function floorMaterial(
  floor: ShopFloor,
  colour: string,
  slots: Record<MallSlot, THREE.Material>,
): THREE.Material | null {
  if (floor === 'oak') return null;
  const { slot, roughness } = FLOOR_BASE[floor];
  const copy = tinted(slots[slot], colour);
  // Flat colour: the mall's grain and mineral maps are drawn for box UVs and would smear across a
  // 10 by 8 m plane.
  const surface = copy as THREE.MeshStandardMaterial;
  if ('map' in surface) surface.map = null;
  if ('normalMap' in surface) surface.normalMap = null;
  if ('roughness' in surface) surface.roughness = roughness;
  return copy;
}

export function createShopSurfaces(
  materials: Pick<MallMaterials, 'slots'>,
  palette: ShopPalette,
): ShopSurfaces {
  const base = materials.slots;
  const owned: THREE.Material[] = [];
  const own = (material: THREE.Material): THREE.Material => {
    owned.push(material);
    return material;
  };
  const tint = (slot: MallSlot, colour: string): THREE.Material => own(tinted(base[slot], colour));

  const slots: Record<MallSlot, THREE.Material> = {
    ...base,
    plaster: tint('plaster', palette.wall),
    taupe: tint('taupe', palette.trim),
    metal: tint('metal', palette.frame),
    neon: tint('neon', palette.accent),
    fabric: tint('fabric', palette.fabric),
    cloth1: tint('cloth1', palette.cloth[0]),
    cloth2: tint('cloth2', palette.cloth[1]),
    cloth3: tint('cloth3', palette.cloth[2]),
    cloth4: tint('cloth4', palette.cloth[3]),
  };
  const floor = floorMaterial(palette.floor, palette.floorColour, base);
  if (floor) own(floor);

  return {
    slots,
    floor,
    dispose: () => {
      for (const material of owned) material.dispose();
      owned.length = 0;
    },
  };
}
