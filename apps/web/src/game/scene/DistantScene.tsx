import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import type * as THREE from 'three';

const ROAD_X = 19.2;
const ROAD_Z = 19.2;
const ROAD_WIDTH = 4.6;

interface DistantHouseProps {
  position: [number, number];
  color: string;
  rotation?: number;
}

function DistantHouse({ position, color, rotation = 0 }: DistantHouseProps) {
  return (
    <group position={[position[0], 0, position[1]]} rotation-y={rotation}>
      <mesh castShadow receiveShadow position={[0, 1.5, 0]}>
        <boxGeometry args={[3.2, 3.0, 3.4]} />
        <meshStandardMaterial color={color} roughness={0.92} />
      </mesh>
      <mesh castShadow position={[0, 3.65, 0]} rotation-y={Math.PI / 4} scale={[1.05, 1, 1.1]}>
        <coneGeometry args={[2.7, 1.35, 4]} />
        <meshStandardMaterial color="#745650" roughness={0.92} flatShading />
      </mesh>
      <mesh position={[0, 1.65, 1.71]}>
        <boxGeometry args={[0.8, 0.9, 0.06]} />
        <meshStandardMaterial color="#8fcfe2" emissive="#ffd79a" emissiveIntensity={0.2} />
      </mesh>
      <mesh position={[-0.95, 1.65, 1.71]}>
        <boxGeometry args={[0.65, 0.9, 0.06]} />
        <meshStandardMaterial color="#8fcfe2" emissive="#ffd79a" emissiveIntensity={0.2} />
      </mesh>
      <mesh castShadow position={[0, 0.4, 1.9]}>
        <boxGeometry args={[0.9, 0.8, 0.4]} />
        <meshStandardMaterial color="#d5b89b" roughness={0.95} />
      </mesh>
    </group>
  );
}

const HOUSES: readonly DistantHouseProps[] = [
  { position: [-24, 25], color: '#eed9cb' },
  { position: [-18.4, 25.5], color: '#dce9dc', rotation: 0.08 },
  { position: [-12.8, 25], color: '#f0dfc4' },
  { position: [-7.2, 25.6], color: '#e3d8e9', rotation: -0.05 },
  { position: [-1.6, 25], color: '#f2d9d2' },
  { position: [25.5, 12.8], color: '#e7ddc5', rotation: Math.PI / 2 },
  { position: [25.8, 6.5], color: '#e1d8ee', rotation: Math.PI / 2 },
  { position: [25.3, 0.2], color: '#e9d9c9', rotation: Math.PI / 2 },
  { position: [25.6, -6.1], color: '#d9e8dd', rotation: Math.PI / 2 },
  { position: [-25.2, 13.2], color: '#ebdfcd', rotation: -Math.PI / 2 },
  { position: [-25.4, 6.7], color: '#e7d7dd', rotation: -Math.PI / 2 },
  { position: [-25.2, 0.2], color: '#dce4d7', rotation: -Math.PI / 2 },
];

interface CarProps {
  lane: number;
  color: string;
  axis: 'x' | 'z';
  direction: 1 | -1;
  speed: number;
  offset: number;
}

function Car({ lane, color, axis, direction, speed, offset }: CarProps) {
  const group = useRef<THREE.Group>(null);

  useFrame(({ clock }) => {
    if (!group.current) return;
    const progress = ((clock.getElapsedTime() * speed + offset) % 74) - 37;
    if (axis === 'x') {
      group.current.position.set(progress * direction, 0, lane);
      group.current.rotation.y = direction > 0 ? 0 : Math.PI;
    } else {
      group.current.position.set(lane, 0, progress * direction);
      group.current.rotation.y = direction > 0 ? -Math.PI / 2 : Math.PI / 2;
    }
  });

  return (
    <group ref={group}>
      <mesh castShadow position={[0, 0.45, 0]}>
        <boxGeometry args={[2.3, 0.5, 1.05]} />
        <meshStandardMaterial color={color} roughness={0.55} metalness={0.18} />
      </mesh>
      <mesh castShadow position={[-0.1, 0.82, 0]}>
        <boxGeometry args={[1.25, 0.48, 0.92]} />
        <meshStandardMaterial color="#b7d6e2" roughness={0.3} metalness={0.1} />
      </mesh>
      {[
        [0.72, 0.53],
        [0.72, -0.53],
        [-0.72, 0.53],
        [-0.72, -0.53],
      ].map(([x, z], index) => (
        <mesh key={index} position={[x as number, 0.28, z as number]} rotation-x={Math.PI / 2}>
          <cylinderGeometry args={[0.22, 0.22, 0.16, 10]} />
          <meshStandardMaterial color="#2f3338" roughness={0.8} />
        </mesh>
      ))}
      <mesh position={[1.16, 0.48, 0.32]}>
        <sphereGeometry args={[0.07, 8, 8]} />
        <meshStandardMaterial color="#ffe2a1" emissive="#ffc76a" emissiveIntensity={1.4} />
      </mesh>
      <mesh position={[1.16, 0.48, -0.32]}>
        <sphereGeometry args={[0.07, 8, 8]} />
        <meshStandardMaterial color="#ffe2a1" emissive="#ffc76a" emissiveIntensity={1.4} />
      </mesh>
    </group>
  );
}

export function DistantScene() {
  return (
    <group>
      <mesh receiveShadow rotation-x={-Math.PI / 2} position={[0, -0.035, ROAD_Z]}>
        <planeGeometry args={[96, ROAD_WIDTH]} />
        <meshStandardMaterial color="#6f757c" roughness={0.95} />
      </mesh>
      <mesh receiveShadow rotation-x={-Math.PI / 2} position={[ROAD_X, -0.03, 0]}>
        <planeGeometry args={[ROAD_WIDTH, 96]} />
        <meshStandardMaterial color="#6f757c" roughness={0.95} />
      </mesh>

      {[-2.9, 2.9].map((offset) => (
        <mesh
          key={`sidewalk-z-${offset}`}
          receiveShadow
          rotation-x={-Math.PI / 2}
          position={[0, -0.02, ROAD_Z + offset]}
        >
          <planeGeometry args={[96, 1.25]} />
          <meshStandardMaterial color="#ded8cb" roughness={1} />
        </mesh>
      ))}
      {[-2.9, 2.9].map((offset) => (
        <mesh
          key={`sidewalk-x-${offset}`}
          receiveShadow
          rotation-x={-Math.PI / 2}
          position={[ROAD_X + offset, -0.02, 0]}
        >
          <planeGeometry args={[1.25, 96]} />
          <meshStandardMaterial color="#ded8cb" roughness={1} />
        </mesh>
      ))}

      {Array.from({ length: 22 }, (_, index) => {
        const offset = -44 + index * 4.2;
        return (
          <group key={index}>
            <mesh rotation-x={-Math.PI / 2} position={[offset, -0.012, ROAD_Z]}>
              <planeGeometry args={[1.8, 0.13]} />
              <meshStandardMaterial color="#f4e8ce" roughness={0.8} />
            </mesh>
            <mesh rotation-x={-Math.PI / 2} position={[ROAD_X, -0.012, offset]}>
              <planeGeometry args={[0.13, 1.8]} />
              <meshStandardMaterial color="#f4e8ce" roughness={0.8} />
            </mesh>
          </group>
        );
      })}

      {HOUSES.map((house, index) => (
        <DistantHouse key={index} {...house} />
      ))}

      <Car lane={17.6} color="#5e8fb7" axis="x" direction={1} speed={3.6} offset={14} />
      <Car lane={20.8} color="#c96f5b" axis="x" direction={-1} speed={2.9} offset={42} />
      <Car lane={17.6} color="#d6b45e" axis="z" direction={1} speed={3.2} offset={30} />
      <Car lane={20.8} color="#7a9e7e" axis="z" direction={-1} speed={3.4} offset={5} />
    </group>
  );
}
