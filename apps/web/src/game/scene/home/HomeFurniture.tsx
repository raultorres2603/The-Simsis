import { STARTER_HOME_ITEMS } from '@the-simsis/game-config';
import type { HomeItem } from '@the-simsis/game-types';
import { useEffect, useMemo } from 'react';
import type * as THREE from 'three';
import { useGameStore } from '../../../state/useGameStore';
import { useWorldStore } from '../../../state/useWorldStore';
import type { DetailLevel } from '../../settings/GraphicsConfig';
import { NO_SHADOW } from '../mall/MallFurnishing';
import type { MallSlot } from '../mall/geometryKit';
import type { MallMaterials } from '../mall/mallMaterials';
import {
  PieceLibrary,
  disposeHomeGeometries,
  type HomeGeometries,
  type HomeSlot,
} from './homeGeometry';

/** Colours of single pieces as copies of the shared materials, made when first asked for. */
export class HomePalette {
  private readonly tinted = new Map<HomeSlot, THREE.Material>();

  constructor(private readonly materials: MallMaterials) {}

  get(slot: HomeSlot): THREE.Material {
    const [base, colour] = slot.split('#') as [MallSlot, string | undefined];
    if (colour === undefined) return this.materials.slots[base];
    let material = this.tinted.get(slot);
    if (!material) {
      material = this.materials.slots[base].clone();
      if ('color' in material) (material.color as THREE.Color).set(`#${colour}`);
      this.tinted.set(slot, material);
    }
    return material;
  }

  dispose(): void {
    for (const material of this.tinted.values()) material.dispose();
    this.tinted.clear();
  }
}

/** Geometry and colours of the home, alive as long as the scene that shows it. */
export function useHomeKit(materials: MallMaterials, detail: DetailLevel) {
  const library = useMemo(() => new PieceLibrary(detail), [detail]);
  useEffect(() => () => library.dispose(), [library]);
  const palette = useMemo(() => new HomePalette(materials), [materials]);
  useEffect(() => () => palette.dispose(), [palette]);
  return useMemo(() => ({ library, palette }), [library, palette]);
}

export type HomeKit = ReturnType<typeof useHomeKit>;

export function HomeMeshes({
  geometries,
  palette,
}: {
  geometries: HomeGeometries;
  palette: HomePalette;
}) {
  return (
    <>
      {Object.entries(geometries).map(([key, geometry]) => {
        const slot = key as HomeSlot;
        const base = slot.split('#')[0] as MallSlot;
        return (
          <mesh
            key={slot}
            geometry={geometry}
            material={palette.get(slot)}
            castShadow={!NO_SHADOW.has(base)}
            receiveShadow={base !== 'glass' && base !== 'light'}
          />
        );
      })}
    </>
  );
}

const NOTHING: readonly string[] = [];

/** Every piece that stands in the home: the draft while it is edited, without what is in the air. */
export function HomeFurniture({ library, palette }: HomeKit) {
  const saved = useGameStore((state) => state.home?.items) ?? STARTER_HOME_ITEMS;
  const draft = useWorldStore((state) => state.homeEditor?.draft);
  const inAir = useWorldStore((state) => state.homeEditor?.carry?.ids) ?? NOTHING;
  const items: readonly HomeItem[] = draft ?? saved;
  const geometries = useMemo(
    () =>
      library.merge(
        items.filter((item) => !inAir.includes(item.id)),
        items,
      ),
    [library, items, inAir],
  );
  useEffect(() => () => disposeHomeGeometries(geometries), [geometries]);
  return <HomeMeshes geometries={geometries} palette={palette} />;
}
