import { translate } from '@the-simsis/game-config';
import { RoundedBox } from '@react-three/drei';
import { useEffect, useMemo } from 'react';
import type * as THREE from 'three';
import { useGameStore } from '../../state/useGameStore';
import { useFlatMaterial } from './propMaterials';
import { createSignTexture } from './world/SignTexture';

const STRIPES = 8;
const AWNING_WIDTH = 2.2;

/** One green and cream striped shop awning, sloping away from the wall. */
function ShopAwning({
  x,
  green,
  cream,
}: {
  readonly x: number;
  readonly green: THREE.Material;
  readonly cream: THREE.Material;
}) {
  const stripe = AWNING_WIDTH / STRIPES;
  return (
    <group position={[x, 2.45, 3.0]} rotation-x={0.42}>
      {Array.from({ length: STRIPES }, (_, index) => (
        <mesh
          key={index}
          castShadow
          position={[-AWNING_WIDTH / 2 + stripe * (index + 0.5), 0, 0.55]}
          material={index % 2 === 0 ? green : cream}
        >
          <boxGeometry args={[stripe, 0.05, 1.1]} />
        </mesh>
      ))}
      <mesh castShadow position={[0, -0.04, 1.1]} material={green}>
        <boxGeometry args={[AWNING_WIDTH, 0.14, 0.04]} />
      </mesh>
    </group>
  );
}

function ProduceCrate({
  position,
  wood,
  fruit,
}: {
  readonly position: readonly [number, number, number];
  readonly wood: THREE.Material;
  readonly fruit: THREE.Material;
}) {
  return (
    <group position={position}>
      <mesh castShadow receiveShadow position={[0, 0.2, 0]} material={wood}>
        <boxGeometry args={[0.8, 0.4, 0.56]} />
      </mesh>
      {[-0.22, 0, 0.22].map((px) =>
        [-0.14, 0.14].map((pz) => (
          <mesh key={`${px}-${pz}`} castShadow position={[px, 0.46, pz]} material={fruit}>
            <sphereGeometry args={[0.12, 8, 8]} />
          </mesh>
        )),
      )}
    </group>
  );
}

/**
 * Ground-floor market shopfront for the residence block: lit green fascia sign,
 * two striped awnings, produce crates and a chalk board. Everything sits inside
 * the residence collider, so it never changes where players can walk. The sign
 * reads from the locale (MERCADO / MARKET); no people are drawn.
 */
export function MarketFront() {
  const locale = useGameStore((state) => state.locale);
  const texture = useMemo(
    () =>
      createSignTexture(
        translate(locale, 'plaza.sign.market'),
        { background: '#1f6b43', foreground: '#f7f1e2', accent: '#e9c46a' },
        { width: 512, height: 128 },
      ),
    [locale],
  );
  useEffect(() => () => texture.dispose(), [texture]);

  const green = useFlatMaterial('#2f8a55', { roughness: 0.8, envMapIntensity: 0.3 });
  const cream = useFlatMaterial('#f6eedb', { roughness: 0.85, envMapIntensity: 0.3 });
  const frame = useFlatMaterial('#17503a', { roughness: 0.6, envMapIntensity: 0.4 });
  const wood = useFlatMaterial('#a9825a', { roughness: 0.85, envMapIntensity: 0.25 });
  const apple = useFlatMaterial('#cf3b2e', { roughness: 0.55, envMapIntensity: 0.3 });
  const lemon = useFlatMaterial('#efc43a', { roughness: 0.55, envMapIntensity: 0.3 });
  const lime = useFlatMaterial('#7dbb3a', { roughness: 0.55, envMapIntensity: 0.3 });
  const orange = useFlatMaterial('#e8892b', { roughness: 0.55, envMapIntensity: 0.3 });
  const chalk = useFlatMaterial('#2c3a36', { roughness: 0.9, envMapIntensity: 0.15 });

  return (
    <group>
      <RoundedBox
        args={[5.5, 0.72, 0.16]}
        radius={0.06}
        smoothness={3}
        castShadow
        position={[0, 2.82, 2.98]}
        material={frame}
      />
      <mesh position={[0, 2.82, 3.07]}>
        <planeGeometry args={[5.3, 0.62]} />
        <meshBasicMaterial map={texture} toneMapped={false} />
      </mesh>

      <ShopAwning x={-1.9} green={green} cream={cream} />
      <ShopAwning x={1.9} green={green} cream={cream} />

      <ProduceCrate position={[-2.45, 0, 3.75]} wood={wood} fruit={apple} />
      <ProduceCrate position={[-1.55, 0, 3.75]} wood={wood} fruit={lemon} />
      <ProduceCrate position={[1.6, 0, 3.75]} wood={wood} fruit={lime} />
      <ProduceCrate position={[2.5, 0, 3.75]} wood={wood} fruit={orange} />

      <group position={[0, 0, 3.55]} rotation-y={-0.2}>
        <mesh castShadow position={[0, 0.45, 0]} material={chalk}>
          <boxGeometry args={[0.52, 0.8, 0.06]} />
        </mesh>
      </group>
    </group>
  );
}
