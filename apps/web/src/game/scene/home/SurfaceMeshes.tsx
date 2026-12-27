import { useEffect } from 'react';
import type { FinishMaterials, FinishSlot } from './finishMaterials';
import { disposeSurfaces, type SurfaceGeometries } from './homeSurfaces';

/** One mesh for each finish of a surface. */
export function SurfaceMeshes({
  surfaces,
  finishes,
}: {
  surfaces: SurfaceGeometries;
  finishes: FinishMaterials;
}) {
  useEffect(() => () => disposeSurfaces(surfaces), [surfaces]);
  return (
    <>
      {Object.entries(surfaces).map(([key, geometry]) => (
        <mesh
          key={key}
          geometry={geometry}
          material={finishes.get(key as FinishSlot)}
          receiveShadow
        />
      ))}
    </>
  );
}
