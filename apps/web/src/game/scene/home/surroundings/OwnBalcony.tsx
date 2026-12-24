import { UNITS_PER_BUILDING } from '@the-simsis/game-config';
import { useEffect, useMemo } from 'react';
import { useGameStore } from '../../../../state/useGameStore';
import type { DetailLevel } from '../../../settings/GraphicsConfig';
import { PartBuilder, seededRandom, type MallSlot } from '../../mall/geometryKit';
import type { MallMaterials } from '../../mall/mallMaterials';
import { useFlatMaterial } from '../../propMaterials';
import { FACADE_COLOURS, addBalcony, balconyWidth, type BuildingSlot } from '../apartmentBuilding';
import { HALF_DEPTH } from './surroundingsPlan';

/**
 * The balcony of the player's flat, the same one the street shows (TASK-078): its railing and plants
 * are seen through the window, and its awning over the wall.
 */
export function OwnBalcony({
  materials,
  detail,
}: {
  materials: MallMaterials;
  detail: DetailLevel;
}) {
  const unit = useGameStore((state) => state.home?.unit) ?? UNITS_PER_BUILDING;
  const awning = useFlatMaterial(FACADE_COLOURS.awning, { roughness: 0.9 });
  const terracotta = useFlatMaterial(FACADE_COLOURS.terracotta, { roughness: 0.95 });
  const geometries = useMemo(() => {
    const builder = new PartBuilder<BuildingSlot>(detail);
    addBalcony(builder, balconyWidth(unit), 'own', seededRandom(unit));
    return builder.build();
  }, [detail, unit]);
  useEffect(
    () => () => {
      for (const geometry of Object.values(geometries)) geometry.dispose();
    },
    [geometries],
  );
  const own: Partial<Record<string, typeof awning>> = { awning, terracotta };
  return (
    <group position-x={-HALF_DEPTH} rotation-y={-Math.PI / 2}>
      {Object.entries(geometries).map(([slot, geometry]) => (
        <mesh
          key={slot}
          geometry={geometry}
          material={own[slot] ?? materials.slots[slot as MallSlot]}
          receiveShadow
        />
      ))}
    </group>
  );
}
