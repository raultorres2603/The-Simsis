import { isWashing, parkedTops } from '@the-simsis/game-config';
import type { HomeItem } from '@the-simsis/game-types';
import { useEffect, useMemo } from 'react';
import type * as THREE from 'three';
import { useWorldStore } from '../../../state/useWorldStore';
import type { DetailLevel } from '../../settings/GraphicsConfig';
import type { BathroomViews } from '../../world/bathroom';
import { bedsInUse } from '../bedding/bedsInUse';
import { NO_SHADOW } from '../mall/MallFurnishing';
import type { MallSlot } from '../mall/geometryKit';
import type { MallMaterials } from '../mall/mallMaterials';
import { useGameStore } from '../../../state/useGameStore';
import { isUnbuilt } from './assembly/boxes';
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

const toiletsInUse = (all: BathroomViews): string =>
  Object.values(all)
    .filter(({ startedAt, act }) => startedAt !== null && !isWashing(act))
    .map(({ itemId }) => itemId)
    .join(' ');

/** Every piece that stands in the home: the draft while it is edited, without what is in the air. */
export function HomeFurniture({
  items,
  library,
  palette,
}: HomeKit & { items: readonly HomeItem[] }) {
  const inAir = useWorldStore((state) => state.homeEditor?.carry?.ids) ?? NOTHING;
  // The editor shows the home as it will be; out of it, only what is delivered and put together.
  const isEditing = useWorldStore((state) => state.homeEditor !== null);
  const missing = useWorldStore((state) => state.delivery?.missing);
  // What somebody is using is drawn apart, because it opens (TASK-087).
  const inUse = useWorldStore((state) => state.activity?.usedIds);
  // Only the toilets: nothing of a shower or a bathtub moves. As one text, to draw again when it changes.
  const toilets = useWorldStore((state) => toiletsInUse(state.bathrooms));
  const beds = useWorldStore((state) => bedsInUse(state.beds));
  const structure = useGameStore((state) => state.home?.structure);
  const geometries = useMemo(() => {
    if (isEditing) {
      const still = items.filter((item) => !inAir.includes(item.id));
      return library.merge(still, items);
    }
    const isWaiting = (item: HomeItem) => isUnbuilt(item, missing);
    const ready = items.filter(
      (item) =>
        !missing?.has(item.id) &&
        !isWaiting(item) &&
        !inUse?.has(item.id) &&
        !`${toilets} ${beds}`.split(' ').includes(item.id),
    );
    const parked = structure ? parkedTops({ items, structure }, isWaiting) : undefined;
    return library.merge(ready, items, parked);
  }, [library, items, inAir, missing, inUse, toilets, beds, isEditing, structure]);
  useEffect(() => () => disposeHomeGeometries(geometries), [geometries]);
  return <HomeMeshes geometries={geometries} palette={palette} />;
}
