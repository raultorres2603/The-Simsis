import { useEffect, useMemo } from 'react';
import { createGrassTexture, createPavementTexture } from '../textures';

export function Ground() {
  const grass = useMemo(() => createGrassTexture(), []);
  const pavement = useMemo(() => createPavementTexture(), []);

  useEffect(
    () => () => {
      grass.dispose();
      pavement.dispose();
    },
    [grass, pavement],
  );

  return (
    <group>
      <mesh receiveShadow rotation-x={-Math.PI / 2} position={[0, -0.09, 0]}>
        <planeGeometry args={[96, 96]} />
        <meshStandardMaterial map={grass} color="#ffffff" roughness={1} />
      </mesh>

      <mesh receiveShadow rotation-x={-Math.PI / 2} position={[0, -0.015, 0]}>
        <circleGeometry args={[13.4, 96]} />
        <meshStandardMaterial map={pavement} color="#ffffff" roughness={0.9} />
      </mesh>

      <mesh receiveShadow rotation-x={-Math.PI / 2} position={[0, 0, 0]}>
        <ringGeometry args={[13.4, 13.9, 96]} />
        <meshStandardMaterial color="#cbb99f" roughness={0.95} />
      </mesh>

      <mesh receiveShadow rotation-x={-Math.PI / 2} position={[0, -0.02, 0]}>
        <ringGeometry args={[13.9, 14.8, 96]} />
        <meshStandardMaterial color="#ded8cb" roughness={1} />
      </mesh>

      {[4.45, 7.2, 10.4].map((radius) => (
        <mesh key={radius} receiveShadow rotation-x={-Math.PI / 2} position={[0, 0.005, 0]}>
          <ringGeometry args={[radius, radius + 0.055, 96]} />
          <meshStandardMaterial color="#bfae95" roughness={0.95} />
        </mesh>
      ))}

      <mesh receiveShadow rotation-x={-Math.PI / 2} position={[0, -0.005, 14.6]}>
        <planeGeometry args={[3.4, 4.6]} />
        <meshStandardMaterial color="#d5c2a7" roughness={0.95} />
      </mesh>
      <mesh receiveShadow rotation-x={-Math.PI / 2} position={[14.6, -0.005, 0]}>
        <planeGeometry args={[4.6, 3.4]} />
        <meshStandardMaterial color="#d5c2a7" roughness={0.95} />
      </mesh>

      <mesh receiveShadow rotation-x={-Math.PI / 2} position={[0, 0.012, 3.7]}>
        <ringGeometry args={[0.55, 0.62, 32]} />
        <meshStandardMaterial color="#f4e6ce" roughness={0.8} />
      </mesh>
    </group>
  );
}
