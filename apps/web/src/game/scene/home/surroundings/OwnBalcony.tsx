import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import type * as THREE from 'three';
import { useGameStore } from '../../../../state/useGameStore';
import type { DetailLevel } from '../../../settings/GraphicsConfig';
import { PartBuilder, seededRandom, type MallSlot } from '../../mall/geometryKit';
import type { MallMaterials } from '../../mall/mallMaterials';
import { useFlatMaterial } from '../../propMaterials';
import { FACADE_COLOURS, addBalcony, type BuildingSlot } from '../apartmentBuilding';
import { facadeView } from '../facadeView';
import { ANY_ADDRESS, HALF_DEPTH } from './surroundingsPlan';

/**
 * The terrace of the player's flat, the same one the street shows (TASK-078). Its awning is over the
 * wall, and goes with it while the terrace is used (TASK-086).
 */
export function OwnBalcony({
  materials,
  detail,
}: {
  materials: MallMaterials;
  detail: DetailLevel;
}) {
  const unit = useGameStore((state) => state.home?.unit) ?? ANY_ADDRESS.unit;
  const awning = useFlatMaterial(FACADE_COLOURS.awning, { roughness: 0.9 });
  const terracotta = useFlatMaterial(FACADE_COLOURS.terracotta, { roughness: 0.95 });
  const geometries = useMemo(() => {
    const builder = new PartBuilder<BuildingSlot>(detail);
    addBalcony(builder, 'own', seededRandom(unit));
    return builder.build();
  }, [detail, unit]);
  useEffect(
    () => () => {
      for (const geometry of Object.values(geometries)) geometry.dispose();
    },
    [geometries],
  );
  const shade = useRef<THREE.Mesh>(null);
  useFrame(() => {
    if (shade.current) shade.current.visible = !facadeView.isDown;
  });
  const own: Partial<Record<string, typeof awning>> = { awning, terracotta };
  return (
    <group position-x={-HALF_DEPTH} rotation-y={-Math.PI / 2}>
      {Object.entries(geometries).map(([slot, geometry]) => (
        <mesh
          key={slot}
          ref={slot === 'awning' ? shade : undefined}
          geometry={geometry}
          material={own[slot] ?? materials.slots[slot as MallSlot]}
          receiveShadow
        />
      ))}
    </group>
  );
}
