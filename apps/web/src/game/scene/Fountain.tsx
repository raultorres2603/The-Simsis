import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useGameStore } from '../../state/useGameStore';
import { ParkedPBRMaterial } from '../loaders/ParkedPBRMaterial';
import { ASSET_ENTRIES, resolutionForTextureScale } from '../loaders/assetManifest';
import { getGraphicsConfig } from '../settings/GraphicsConfig';
import { useEffectiveGraphicsConfig } from '../settings/useEffectiveGraphicsConfig';
import { createWaterTexture } from '../textures';
import { createFountainArcGeometry } from './plazaDetailGeometry';
import { propMaterialOptions, useFlatMaterial, useStagedTint } from './propMaterials';
import {
  applyPlanarReflection,
  createPlanarReflectionUniforms,
  type PlanarSurfaceOptions,
} from './reflections/planarReflection';
import { usePlanarReflection } from './reflections/usePlanarReflection';
import {
  createWaterClock,
  createWaterMaterial,
  waterSurfaceLevel,
  type WaterPoolSpec,
} from './waterSurface';

const RINGS = [0, 1, 2];
const DROPLETS = Array.from({ length: 9 }, (_, index) => index);

// Water falls from the upper basins onto the pool below; ripples spread outward
// from the basin rim (lower pool), the middle lip (middle pool), and the jet.
const LOWER_POOL: WaterPoolSpec = {
  radius: 3.02,
  rippleOrigin: 2.1,
  rippleStrength: 0.34,
  depth: 0.42,
};
const MIDDLE_POOL: WaterPoolSpec = {
  radius: 1.86,
  rippleOrigin: 1.0,
  rippleStrength: 0.3,
  depth: 0.24,
};
const TOP_POOL: WaterPoolSpec = {
  radius: 0.93,
  rippleOrigin: 0.08,
  rippleStrength: 0.26,
  depth: 0.14,
};

// TASK-058: only the lower pool gets the planar reflection (High and Ultra).
// The upper basins are small and mostly see the sky, which the HDRI covers.
const LOWER_POOL_HEIGHT = 0.5;
const LOWER_POOL_BOUNDS = new THREE.Box3(
  new THREE.Vector3(-LOWER_POOL.radius, LOWER_POOL_HEIGHT, -LOWER_POOL.radius),
  new THREE.Vector3(LOWER_POOL.radius, LOWER_POOL_HEIGHT, LOWER_POOL.radius),
);
const LOWER_POOL_REFLECTION: PlanarSurfaceOptions = {
  strength: 0.9,
  distortion: 0.12,
  mirror: 0.35,
};

export function Fountain() {
  const rings = useRef<Array<THREE.Mesh | null>>([]);
  const droplets = useRef<Array<THREE.Mesh | null>>([]);
  const graphics = useGameStore((state) => state.graphics);
  const config = getGraphicsConfig(graphics);
  const resolution = resolutionForTextureScale(config.textureScale);
  const [masonry, setMasonry] = useState<THREE.MeshStandardMaterial | null>(null);

  const stoneFallback = useFlatMaterial('#d9cdbb', {
    roughness: 0.9,
    envMapIntensity: 0.55,
  });
  const stoneDarkFallback = useFlatMaterial('#c3b39d', {
    roughness: 0.9,
    envMapIntensity: 0.45,
  });
  const stoneMaterial = useStagedTint(masonry, stoneFallback, '#d9cdbb');
  const stoneDarkMaterial = useStagedTint(masonry, stoneDarkFallback, '#c3b39d');

  const waterNormal = useMemo(() => createWaterTexture(256, 4), []);
  useEffect(() => () => waterNormal.dispose(), [waterNormal]);
  const fountainArcs = useMemo(
    () => createFountainArcGeometry(getGraphicsConfig(graphics).detail),
    [graphics],
  );
  useEffect(() => () => fountainArcs?.dispose(), [fountainArcs]);

  // One shared time uniform drives every pool; useFrame writes it once a frame.
  const waterTime = useMemo(() => createWaterClock(), []);
  const waterLevel = waterSurfaceLevel(graphics);
  // The preset decides whether the pool compiles the planar sample; the
  // effective (adaptive) size only switches the reflector on and off.
  const planarPool = config.planarReflectionSize > 0;
  const effective = useEffectiveGraphicsConfig();
  const [poolReflection] = useState(createPlanarReflectionUniforms);
  const [lowerWater, middleWater, topWater] = useMemo(() => {
    const created = [LOWER_POOL, MIDDLE_POOL, TOP_POOL].map((pool) =>
      createWaterMaterial({ level: waterLevel, normalMap: waterNormal, time: waterTime, pool }),
    ) as [THREE.MeshStandardMaterial, THREE.MeshStandardMaterial, THREE.MeshStandardMaterial];
    if (planarPool) applyPlanarReflection(created[0], poolReflection, LOWER_POOL_REFLECTION);
    return created;
  }, [waterLevel, waterNormal, waterTime, planarPool, poolReflection]);
  useEffect(
    () => () => [lowerWater, middleWater, topWater].forEach((material) => material.dispose()),
    [lowerWater, middleWater, topWater],
  );

  // Jet and droplets are small and unlit by the pool shading: one plain translucent material.
  const sprayMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#e6f7ff',
        emissive: '#7fc4de',
        emissiveIntensity: 0.12,
        roughness: 0.1,
        metalness: 0,
        envMapIntensity: waterLevel === 0 ? 0 : 1,
        transparent: true,
        opacity: 0.7,
      }),
    [waterLevel],
  );
  useEffect(() => () => sprayMaterial.dispose(), [sprayMaterial]);

  // One ripple material per ring: each ring animates its own opacity, and each
  // shares the existing water normal map without a second texture.
  const rippleMaterials = useMemo(
    () =>
      RINGS.map(
        () =>
          new THREE.MeshStandardMaterial({
            color: '#e9fbff',
            transparent: true,
            opacity: 0.32,
            roughness: 0.08,
            metalness: 0.1,
            envMapIntensity: 1.1,
            normalMap: waterNormal,
            normalScale: new THREE.Vector2(0.1, 0.1),
          }),
      ),
    [waterNormal],
  );
  useEffect(
    () => () => rippleMaterials.forEach((material) => material.dispose()),
    [rippleMaterials],
  );

  // The pool and the ripple rings on it are left out of their own reflection.
  const poolSurfaces = useMemo(
    () => [lowerWater, ...rippleMaterials],
    [lowerWater, rippleMaterials],
  );
  usePlanarReflection({
    uniforms: poolReflection,
    height: LOWER_POOL_HEIGHT,
    bounds: LOWER_POOL_BOUNDS,
    size: planarPool ? effective.planarReflectionSize : 0,
    interval: effective.planarReflectionInterval,
    hidden: poolSurfaces,
  });

  useFrame(({ clock }) => {
    const time = clock.getElapsedTime();
    waterTime.set(time);

    rings.current.forEach((ring, index) => {
      if (!ring) return;
      const progress = (time * 0.28 + index / rings.current.length) % 1;
      ring.scale.setScalar(0.75 + progress * 2.4);
      const material = ring.material as THREE.MeshStandardMaterial;
      material.opacity = 0.34 * (1 - progress);
    });

    droplets.current.forEach((droplet, index) => {
      if (!droplet) return;
      const phase = (time * 0.65 + index / DROPLETS.length) % 1;
      const angle = (index / DROPLETS.length) * Math.PI * 2 + time * 0.12;
      const radius = 0.2 + phase * 1.55;
      droplet.position.set(
        Math.cos(angle) * radius,
        2.72 - phase * 1.55 + Math.sin(phase * Math.PI) * 0.35,
        Math.sin(angle) * radius,
      );
      droplet.scale.setScalar(0.7 + Math.sin(phase * Math.PI) * 0.5);
    });
  });

  return (
    <group position={[0, 0, 0]}>
      <ParkedPBRMaterial
        asset={ASSET_ENTRIES.masonry}
        options={propMaterialOptions('masonry.mineral', {
          resolution,
          anisotropy: config.anisotropy,
          color: '#d9cdbb',
        })}
        onMaterial={setMasonry}
      />

      <mesh castShadow receiveShadow position={[0, 0.24, 0]} material={stoneMaterial}>
        <cylinderGeometry args={[3.5, 3.62, 0.48, 48]} />
      </mesh>
      <mesh
        receiveShadow
        rotation-x={-Math.PI / 2}
        position={[0, 0.49, 0]}
        material={stoneDarkMaterial}
      >
        <ringGeometry args={[3.0, 3.45, 48]} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.5, 0]} material={lowerWater}>
        <circleGeometry args={[3.02, 48]} />
      </mesh>

      <mesh
        castShadow
        receiveShadow
        rotation-x={-Math.PI / 2}
        position={[0, 0.5, 0]}
        material={stoneDarkMaterial}
      >
        <torusGeometry args={[3.22, 0.055, 8, 48]} />
      </mesh>

      {RINGS.map((index) => (
        <mesh
          key={index}
          ref={(mesh) => {
            rings.current[index] = mesh;
          }}
          rotation-x={-Math.PI / 2}
          position={[0, 0.515, 0]}
          material={rippleMaterials[index]!}
        >
          <torusGeometry args={[1, 0.018, 6, 36]} />
        </mesh>
      ))}

      <mesh castShadow position={[0, 0.74, 0]} material={stoneDarkMaterial}>
        <cylinderGeometry args={[1.05, 1.25, 0.5, 24]} />
      </mesh>
      <mesh castShadow receiveShadow position={[0, 1.02, 0]} material={stoneMaterial}>
        <cylinderGeometry args={[2.05, 1.55, 0.2, 36]} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, 1.13, 0]} material={middleWater}>
        <circleGeometry args={[1.86, 36]} />
      </mesh>

      <mesh castShadow position={[0, 1.62, 0]} material={stoneMaterial}>
        <cylinderGeometry args={[0.32, 0.44, 1.0, 18]} />
      </mesh>
      <mesh castShadow position={[0, 2.18, 0]} material={stoneMaterial}>
        <cylinderGeometry args={[1.08, 0.72, 0.18, 28]} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, 2.28, 0]} material={topWater}>
        <circleGeometry args={[0.93, 28]} />
      </mesh>

      <mesh castShadow position={[0, 2.62, 0]} material={stoneDarkMaterial}>
        <cylinderGeometry args={[0.14, 0.2, 0.62, 14]} />
      </mesh>
      <mesh castShadow position={[0, 2.98, 0]} material={stoneMaterial}>
        <sphereGeometry args={[0.2, 16, 12]} />
      </mesh>

      <mesh position={[0, 2.82, 0]} material={sprayMaterial}>
        <cylinderGeometry args={[0.035, 0.06, 0.9, 8]} />
      </mesh>
      {fountainArcs ? <mesh geometry={fountainArcs} material={sprayMaterial} /> : null}

      {DROPLETS.map((index) => (
        <mesh
          key={index}
          ref={(mesh) => {
            droplets.current[index] = mesh;
          }}
          position={[0, 2.7, 0]}
          material={sprayMaterial}
        >
          <sphereGeometry args={[0.055, 8, 8]} />
        </mesh>
      ))}
    </group>
  );
}
