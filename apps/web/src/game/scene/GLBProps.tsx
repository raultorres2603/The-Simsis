import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { ASSET_PATHS } from '../loaders/assetManifest';
import { StagedGLB } from '../loaders/StagedGLB';
import { useClonedAssetScene, computeModelFit } from '../loaders/useAssetGLTF';
import {
  LAMP_POSITIONS,
  PLACEMENT_CAPACITY,
  PROP_FITS,
  SOURCE_BOUNDS,
  SWING_SEAT_PHASES,
  SWING_SEAT_PIVOTS,
  SWING_SINE_AMPLITUDE,
  SWING_SINE_FACTOR,
  computeFit,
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

interface SwingCloneProps {
  readonly scene: THREE.Object3D;
}

function SwingClone({ scene }: SwingCloneProps) {
  const clone = useClonedAssetScene(scene);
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
  const clone = useClonedAssetScene(scene);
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
