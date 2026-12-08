import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useGameStore } from '../../state/useGameStore';
import { ParkedPBRMaterial } from '../loaders/ParkedPBRMaterial';
import { ASSET_ENTRIES, resolutionForTextureScale } from '../loaders/assetManifest';
import { getGraphicsConfig } from '../settings/GraphicsConfig';
import { createWaterNormalTexture } from '../textures';
import { propMaterialOptions, useFlatMaterial, useStagedTint } from './propMaterials';

const RINGS = [0, 1, 2];
const DROPLETS = Array.from({ length: 9 }, (_, index) => index);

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

  const waterNormal = useMemo(() => createWaterNormalTexture(256, 4), []);
  useEffect(() => () => waterNormal.dispose(), [waterNormal]);

  const waterMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#66c4e6',
        emissive: '#2a7f9e',
        emissiveIntensity: 0.1,
        roughness: 0.08,
        metalness: 0.12,
        normalMap: waterNormal,
        normalScale: new THREE.Vector2(0.22, 0.22),
        envMapIntensity: 1.15,
        transparent: true,
        opacity: 0.74,
      }),
    [waterNormal],
  );
  useEffect(() => () => waterMaterial.dispose(), [waterMaterial]);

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

  useFrame(({ clock }) => {
    const time = clock.getElapsedTime();
    waterNormal.offset.set(time * 0.014, time * 0.009);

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
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.5, 0]} material={waterMaterial}>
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
      <mesh rotation-x={-Math.PI / 2} position={[0, 1.13, 0]} material={waterMaterial}>
        <circleGeometry args={[1.86, 36]} />
      </mesh>

      <mesh castShadow position={[0, 1.62, 0]} material={stoneMaterial}>
        <cylinderGeometry args={[0.32, 0.44, 1.0, 18]} />
      </mesh>
      <mesh castShadow position={[0, 2.18, 0]} material={stoneMaterial}>
        <cylinderGeometry args={[1.08, 0.72, 0.18, 28]} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, 2.27, 0]} material={waterMaterial}>
        <circleGeometry args={[0.93, 28]} />
      </mesh>

      <mesh castShadow position={[0, 2.62, 0]} material={stoneDarkMaterial}>
        <cylinderGeometry args={[0.14, 0.2, 0.62, 14]} />
      </mesh>
      <mesh castShadow position={[0, 2.98, 0]} material={stoneMaterial}>
        <sphereGeometry args={[0.2, 16, 12]} />
      </mesh>

      <mesh position={[0, 2.82, 0]} material={waterMaterial}>
        <cylinderGeometry args={[0.035, 0.06, 0.9, 8]} />
      </mesh>

      {DROPLETS.map((index) => (
        <mesh
          key={index}
          ref={(mesh) => {
            droplets.current[index] = mesh;
          }}
          position={[0, 2.7, 0]}
          material={waterMaterial}
        >
          <sphereGeometry args={[0.055, 8, 8]} />
        </mesh>
      ))}
    </group>
  );
}
