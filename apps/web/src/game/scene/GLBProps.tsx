import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { ASSET_PATHS } from '../loaders/assetManifest';
import { StagedGLB } from '../loaders/StagedGLB';
import { cloneAssetScene, computeModelFit } from '../loaders/useAssetGLTF';
import {
  FLOWER_BED_POSITIONS,
  LAMP_POSITIONS,
  PLACEMENT_CAPACITY,
  PROP_FITS,
  SEESAW_BEAM_PIVOT,
  SOURCE_BOUNDS,
  SWING_SEAT_PHASES,
  SWING_SEAT_PIVOTS,
  SWING_SINE_AMPLITUDE,
  SWING_SINE_FACTOR,
  computeFit,
  computeFlowerBedFit,
  lampFacingRotation,
  placementMatrix,
} from './glbModels';
import { InstancedGLB, type GLBPlacement } from './InstancedGLB';

interface PropStageProps {
  readonly onReady?: () => void;
  readonly onError?: (error: Error) => void;
}

const LAMP_PLACEMENTS: readonly GLBPlacement[] = LAMP_POSITIONS.map((position, index) => {
  const fit = computeFit(SOURCE_BOUNDS.parkLampPost, PROP_FITS.parkLampPost.targetHeight);
  return {
    key: `lamp-${index}`,
    matrix: placementMatrix(fit, position, lampFacingRotation(position)).elements,
    variant: 'green',
    active: true,
  };
});

const FLOWER_BED_PLACEMENTS: readonly GLBPlacement[] = FLOWER_BED_POSITIONS.map(
  (position, index) => {
    const fit = computeFlowerBedFit(
      SOURCE_BOUNDS.circularFlowerBed,
      PROP_FITS.circularFlowerBed.footprint,
    );
    return {
      key: `flower-bed-${index}`,
      matrix: placementMatrix(fit, position, 0).elements,
      variant: 'green',
      active: true,
    };
  },
);

/** Four shared-instanced lamp posts; the point lights stay in the caller. */
export function GLBLamps({ onReady, onError }: PropStageProps) {
  return (
    <StagedGLB path={ASSET_PATHS.parkLampPost} onReady={onReady} onError={onError}>
      {(gltf) => (
        <InstancedGLB
          model="parkLampPost"
          scene={gltf.scene}
          authoredCapacity={PLACEMENT_CAPACITY.parkLampPost}
          placements={LAMP_PLACEMENTS}
        />
      )}
    </StagedGLB>
  );
}

/** Four shared-instanced circular beds; replaces pots, soil, leaves, flowers. */
export function GLBFlowerBeds({ onReady, onError }: PropStageProps) {
  return (
    <StagedGLB path={ASSET_PATHS.circularFlowerBed} onReady={onReady} onError={onError}>
      {(gltf) => (
        <InstancedGLB
          model="circularFlowerBed"
          scene={gltf.scene}
          authoredCapacity={PLACEMENT_CAPACITY.circularFlowerBed}
          placements={FLOWER_BED_PLACEMENTS}
        />
      )}
    </StagedGLB>
  );
}

interface SwingCloneProps {
  readonly scene: THREE.Object3D;
}

function SwingClone({ scene }: SwingCloneProps) {
  const clone = useMemo(() => cloneAssetScene(scene), [scene]);
  const fit = useMemo(() => computeModelFit(clone, PROP_FITS.parkSwingSet.targetHeight), [clone]);
  const leftPivot = useRef<THREE.Object3D | null>(null);
  const rightPivot = useRef<THREE.Object3D | null>(null);

  useLayoutEffect(() => {
    clone.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        object.castShadow = true;
        object.receiveShadow = true;
      }
      if (object.name === SWING_SEAT_PIVOTS[0]) leftPivot.current = object;
      else if (object.name === SWING_SEAT_PIVOTS[1]) rightPivot.current = object;
    });
  }, [clone]);

  useFrame(({ clock }) => {
    const elapsed = clock.getElapsedTime();
    if (leftPivot.current) {
      leftPivot.current.rotation.x =
        Math.sin(elapsed * SWING_SINE_FACTOR + SWING_SEAT_PHASES[0]) * SWING_SINE_AMPLITUDE;
    }
    if (rightPivot.current) {
      rightPivot.current.rotation.x =
        Math.sin(elapsed * SWING_SINE_FACTOR + SWING_SEAT_PHASES[1]) * SWING_SINE_AMPLITUDE;
    }
  });

  return (
    <group
      position={PROP_FITS.parkSwingSet.localPosition}
      rotation-y={PROP_FITS.parkSwingSet.rotation}
      scale={fit.scale}
    >
      <group position={[0, fit.offsetY, 0]}>
        <primitive object={clone} />
      </group>
    </group>
  );
}

export function GLBSwingSet({ onReady, onError }: PropStageProps) {
  return (
    <StagedGLB path={ASSET_PATHS.parkSwingSet} onReady={onReady} onError={onError}>
      {(gltf) => <SwingClone scene={gltf.scene} />}
    </StagedGLB>
  );
}

function SeesawClone({ scene }: SwingCloneProps) {
  const clone = useMemo(() => cloneAssetScene(scene), [scene]);
  const fit = useMemo(() => computeModelFit(clone, PROP_FITS.parkSeesaw.targetHeight), [clone]);

  useLayoutEffect(() => {
    clone.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        object.castShadow = true;
        object.receiveShadow = true;
      }
    });
  }, [clone]);

  return (
    <group
      position={PROP_FITS.parkSeesaw.localPosition}
      rotation-y={PROP_FITS.parkSeesaw.rotation}
      scale={fit.scale}
    >
      <group position={[0, fit.offsetY, 0]}>
        <primitive object={clone} />
      </group>
    </group>
  );
}

/** Static neutral pose; the `beam` node is retained but the `tilt` clip sleeps. */
export function GLBSeesaw({ onReady, onError }: PropStageProps) {
  return (
    <StagedGLB path={ASSET_PATHS.parkSeesaw} onReady={onReady} onError={onError}>
      {(gltf) => <SeesawClone scene={gltf.scene} />}
    </StagedGLB>
  );
}

/** Optional probe helper: reports the named pivots without mutating them. */
export function swingPivotNames(scene: THREE.Object3D): readonly string[] {
  const names: string[] = [];
  scene.traverse((object) => {
    if (SWING_SEAT_PIVOTS.includes(object.name as (typeof SWING_SEAT_PIVOTS)[number])) {
      names.push(object.name);
    }
  });
  return names;
}

/** Optional probe helper: reports the seesaw beam pivot without mutating it. */
export function hasSeesawBeam(scene: THREE.Object3D): boolean {
  let found = false;
  scene.traverse((object) => {
    if (object.name === SEESAW_BEAM_PIVOT) found = true;
  });
  return found;
}
