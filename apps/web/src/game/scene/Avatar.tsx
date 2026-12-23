import {
  BOTTOM_COLORS,
  HAIR_COLORS,
  SHOE_COLORS,
  SKIN_TONES,
  TOP_COLORS,
  paletteColor,
} from '@the-simsis/game-config';
import type { ActionId, AvatarAppearance } from '@the-simsis/game-types';
import { Html, RoundedBox } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type MutableRefObject, type ReactNode } from 'react';
import * as THREE from 'three';
import { useWorldStore } from '../../state/useWorldStore';
import { ActionIndicator } from '../../ui/hud/ActionIndicator';

export interface MotionState {
  moving: boolean;
  /** Horizontal speed in world units per second; absent means the player speed. */
  speed?: number;
}

interface AvatarMaterials {
  skin: THREE.MeshStandardMaterial;
  hair: THREE.MeshStandardMaterial;
  top: THREE.MeshStandardMaterial;
  bottom: THREE.MeshStandardMaterial;
  shoe: THREE.MeshStandardMaterial;
  dark: THREE.MeshStandardMaterial;
  mouth: THREE.MeshStandardMaterial;
  blush: THREE.MeshBasicMaterial;
  cream: THREE.MeshStandardMaterial;
}

interface AvatarModelProps {
  appearance: AvatarAppearance;
  motion?: MutableRefObject<MotionState>;
  scale?: number;
}

function Hair({ style, materials }: { style: number; materials: AvatarMaterials }) {
  const cap = (
    <mesh castShadow position={[0, 0.1, 0]}>
      <sphereGeometry args={[0.322, 22, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
      <primitive object={materials.hair} attach="material" />
    </mesh>
  );

  const back = (
    <mesh castShadow position={[0, 0.04, -0.13]} scale={[0.98, 0.85, 0.62]}>
      <sphereGeometry args={[0.3, 18, 12]} />
      <primitive object={materials.hair} attach="material" />
    </mesh>
  );

  switch (style) {
    case 1:
      return (
        <group>
          {cap}
          {back}
          {[
            [-0.22, 0.28, 0.16],
            [0.18, 0.32, 0.12],
            [0.28, 0.2, -0.08],
            [-0.28, 0.18, -0.1],
            [0.02, 0.35, -0.16],
            [0.0, 0.3, 0.22],
            [0.22, 0.06, -0.24],
            [-0.2, 0.08, -0.25],
          ].map(([x, y, z], index) => (
            <mesh key={index} castShadow position={[x as number, y as number, z as number]}>
              <sphereGeometry args={[0.11, 10, 8]} />
              <primitive object={materials.hair} attach="material" />
            </mesh>
          ))}
        </group>
      );
    case 2:
      return (
        <group>
          {cap}
          {back}
          <mesh castShadow position={[0, 0.02, -0.34]} scale={[0.9, 1.25, 0.9]}>
            <sphereGeometry args={[0.16, 14, 10]} />
            <primitive object={materials.hair} attach="material" />
          </mesh>
          <mesh position={[0, 0.14, -0.28]} rotation-x={Math.PI / 2}>
            <torusGeometry args={[0.11, 0.026, 6, 16]} />
            <primitive object={materials.cream} attach="material" />
          </mesh>
        </group>
      );
    case 3:
      return (
        <group>
          {cap}
          {back}
          <mesh castShadow position={[0, 0.4, -0.03]}>
            <sphereGeometry args={[0.14, 14, 10]} />
            <primitive object={materials.hair} attach="material" />
          </mesh>
          <mesh position={[0, 0.27, -0.03]} rotation-x={Math.PI / 2}>
            <torusGeometry args={[0.1, 0.022, 6, 16]} />
            <primitive object={materials.cream} attach="material" />
          </mesh>
        </group>
      );
    case 4:
      return (
        <group>
          {cap}
          {back}
          <RoundedBox
            args={[0.5, 0.48, 0.18]}
            radius={0.08}
            smoothness={3}
            castShadow
            position={[0, -0.08, -0.2]}
          >
            <primitive object={materials.hair} attach="material" />
          </RoundedBox>
          {[-0.27, 0.27].map((x) => (
            <mesh key={x} castShadow position={[x, 0.02, 0.06]}>
              <boxGeometry args={[0.08, 0.34, 0.12]} />
              <primitive object={materials.hair} attach="material" />
            </mesh>
          ))}
        </group>
      );
    default:
      return (
        <group>
          {cap}
          {back}
          <RoundedBox
            args={[0.32, 0.09, 0.1]}
            radius={0.035}
            smoothness={3}
            castShadow
            position={[0, 0.27, 0.24]}
          >
            <primitive object={materials.hair} attach="material" />
          </RoundedBox>
          {[-0.29, 0.29].map((x) => (
            <mesh key={x} castShadow position={[x, 0.0, 0.1]}>
              <boxGeometry args={[0.055, 0.19, 0.08]} />
              <primitive object={materials.hair} attach="material" />
            </mesh>
          ))}
        </group>
      );
  }
}

export function AvatarModel({ appearance, motion, scale = 1 }: AvatarModelProps) {
  const idleMotion = useRef<MotionState>({ moving: false });
  const activeMotion = motion ?? idleMotion;
  const upperBody = useRef<THREE.Group>(null);
  const head = useRef<THREE.Group>(null);
  const leftArm = useRef<THREE.Group>(null);
  const rightArm = useRef<THREE.Group>(null);
  const leftLeg = useRef<THREE.Group>(null);
  const rightLeg = useRef<THREE.Group>(null);

  const colors = useMemo(
    () => ({
      skin: paletteColor(SKIN_TONES, appearance.skinTone),
      hair: paletteColor(HAIR_COLORS, appearance.hairColor),
      top: paletteColor(TOP_COLORS, appearance.topColor),
      bottom: paletteColor(BOTTOM_COLORS, appearance.bottomColor),
      shoe: paletteColor(SHOE_COLORS, appearance.shoeColor),
    }),
    [appearance],
  );

  const materials = useMemo<AvatarMaterials>(
    () => ({
      skin: new THREE.MeshStandardMaterial({ color: colors.skin, roughness: 0.76 }),
      hair: new THREE.MeshStandardMaterial({ color: colors.hair, roughness: 0.72 }),
      top: new THREE.MeshStandardMaterial({ color: colors.top, roughness: 0.86 }),
      bottom: new THREE.MeshStandardMaterial({ color: colors.bottom, roughness: 0.88 }),
      shoe: new THREE.MeshStandardMaterial({ color: colors.shoe, roughness: 0.72 }),
      dark: new THREE.MeshStandardMaterial({ color: '#2a201d', roughness: 0.5 }),
      mouth: new THREE.MeshStandardMaterial({ color: '#7a3e3e', roughness: 0.6 }),
      blush: new THREE.MeshBasicMaterial({ color: '#e9909c', transparent: true, opacity: 0.32 }),
      cream: new THREE.MeshStandardMaterial({ color: '#f6eddc', roughness: 0.8 }),
    }),
    [colors],
  );

  useEffect(
    () => () => {
      Object.values(materials).forEach((material) => material.dispose());
    },
    [materials],
  );

  useFrame(({ clock }) => {
    const time = clock.getElapsedTime();
    const moving = activeMotion.current.moving;
    const gait = moving ? Math.sin(time * 10.5) : 0;

    if (leftLeg.current) leftLeg.current.rotation.x = gait * 0.58;
    if (rightLeg.current) rightLeg.current.rotation.x = -gait * 0.58;
    if (leftArm.current) leftArm.current.rotation.x = -gait * 0.5;
    if (rightArm.current) rightArm.current.rotation.x = gait * 0.5;
    if (upperBody.current) {
      upperBody.current.position.y = moving
        ? Math.abs(Math.cos(time * 10.5)) * 0.035
        : Math.sin(time * 1.8) * 0.012;
      upperBody.current.rotation.z = moving ? Math.sin(time * 10.5) * 0.018 : 0;
    }
    if (head.current) {
      head.current.rotation.y = moving ? 0 : Math.sin(time * 0.9) * 0.06;
      head.current.rotation.z = moving ? Math.sin(time * 10.5) * 0.018 : 0;
    }
  });

  return (
    <group scale={scale}>
      <group ref={leftLeg} position={[-0.16, 0.7, 0]}>
        <mesh castShadow position={[0, -0.28, 0]}>
          <capsuleGeometry args={[0.115, 0.4, 6, 12]} />
          <primitive object={materials.bottom} attach="material" />
        </mesh>
        <RoundedBox
          args={[0.23, 0.14, 0.34]}
          radius={0.05}
          smoothness={3}
          castShadow
          position={[0, -0.55, 0.055]}
        >
          <primitive object={materials.shoe} attach="material" />
        </RoundedBox>
      </group>
      <group ref={rightLeg} position={[0.16, 0.7, 0]}>
        <mesh castShadow position={[0, -0.28, 0]}>
          <capsuleGeometry args={[0.115, 0.4, 6, 12]} />
          <primitive object={materials.bottom} attach="material" />
        </mesh>
        <RoundedBox
          args={[0.23, 0.14, 0.34]}
          radius={0.05}
          smoothness={3}
          castShadow
          position={[0, -0.55, 0.055]}
        >
          <primitive object={materials.shoe} attach="material" />
        </RoundedBox>
      </group>

      <RoundedBox
        args={[0.5, 0.23, 0.36]}
        radius={0.08}
        smoothness={3}
        castShadow
        position={[0, 0.73, 0]}
      >
        <primitive object={materials.bottom} attach="material" />
      </RoundedBox>

      <group ref={upperBody}>
        <mesh castShadow position={[0, 1.12, 0]}>
          <capsuleGeometry args={[0.29, 0.38, 8, 18]} />
          <primitive object={materials.top} attach="material" />
        </mesh>
        <mesh castShadow position={[0, 1.48, -0.18]} scale={[0.98, 0.55, 0.72]}>
          <sphereGeometry args={[0.33, 16, 10]} />
          <primitive object={materials.top} attach="material" />
        </mesh>
        <RoundedBox
          args={[0.36, 0.18, 0.06]}
          radius={0.04}
          smoothness={3}
          castShadow
          position={[0, 1.0, 0.275]}
        >
          <primitive object={materials.top} attach="material" />
        </RoundedBox>
        {[-0.075, 0.075].map((x) => (
          <group key={x} position={[x, 1.29, 0.282]}>
            <mesh castShadow>
              <cylinderGeometry args={[0.009, 0.009, 0.2, 5]} />
              <primitive object={materials.cream} attach="material" />
            </mesh>
            <mesh position={[0, -0.11, 0]}>
              <sphereGeometry args={[0.018, 6, 6]} />
              <primitive object={materials.cream} attach="material" />
            </mesh>
          </group>
        ))}

        <group ref={leftArm} position={[-0.35, 1.38, 0]} rotation-z={-0.1}>
          <mesh castShadow position={[0, -0.27, 0]}>
            <capsuleGeometry args={[0.085, 0.34, 6, 10]} />
            <primitive object={materials.top} attach="material" />
          </mesh>
          <mesh castShadow position={[0, -0.56, 0]}>
            <sphereGeometry args={[0.09, 12, 10]} />
            <primitive object={materials.skin} attach="material" />
          </mesh>
        </group>
        <group ref={rightArm} position={[0.35, 1.38, 0]} rotation-z={0.1}>
          <mesh castShadow position={[0, -0.27, 0]}>
            <capsuleGeometry args={[0.085, 0.34, 6, 10]} />
            <primitive object={materials.top} attach="material" />
          </mesh>
          <mesh castShadow position={[0, -0.56, 0]}>
            <sphereGeometry args={[0.09, 12, 10]} />
            <primitive object={materials.skin} attach="material" />
          </mesh>
        </group>

        <mesh castShadow position={[0, 1.535, 0]}>
          <cylinderGeometry args={[0.095, 0.105, 0.14, 12]} />
          <primitive object={materials.skin} attach="material" />
        </mesh>

        <group ref={head} position={[0, 1.62, 0]}>
          <mesh castShadow position={[0, 0.1, 0]}>
            <sphereGeometry args={[0.3, 24, 18]} />
            <primitive object={materials.skin} attach="material" />
          </mesh>
          {[-0.295, 0.295].map((x) => (
            <mesh key={x} castShadow position={[x, 0.08, 0]}>
              <sphereGeometry args={[0.06, 10, 8]} />
              <primitive object={materials.skin} attach="material" />
            </mesh>
          ))}

          <Hair style={appearance.hairStyle} materials={materials} />

          {[-0.105, 0.105].map((x) => (
            <group key={x}>
              <mesh position={[x, 0.12, 0.279]}>
                <sphereGeometry args={[0.037, 10, 8]} />
                <primitive object={materials.dark} attach="material" />
              </mesh>
              <mesh position={[x + 0.012, 0.135, 0.305]}>
                <sphereGeometry args={[0.011, 6, 6]} />
                <primitive object={materials.cream} attach="material" />
              </mesh>
              <mesh position={[x, 0.21, 0.292]} rotation-z={x > 0 ? -0.08 : 0.08}>
                <boxGeometry args={[0.1, 0.017, 0.014]} />
                <primitive object={materials.dark} attach="material" />
              </mesh>
            </group>
          ))}

          <mesh position={[0, 0.06, 0.306]}>
            <sphereGeometry args={[0.035, 8, 8]} />
            <primitive object={materials.skin} attach="material" />
          </mesh>
          <mesh position={[0, -0.015, 0.301]} rotation-z={Math.PI}>
            <torusGeometry args={[0.057, 0.012, 6, 14, Math.PI]} />
            <primitive object={materials.mouth} attach="material" />
          </mesh>
          {[-0.19, 0.19].map((x) => (
            <mesh key={x} position={[x, 0.015, 0.284]}>
              <circleGeometry args={[0.046, 12]} />
              <primitive object={materials.blush} attach="material" />
            </mesh>
          ))}
        </group>
      </group>
    </group>
  );
}

/** Labels are HTML over the canvas: hiding the character in the home editor does not hide them. */
function useLabelsHidden(): boolean {
  return useWorldStore((state) => state.homeEditor !== null);
}

export function NameTag({
  name,
  isSelf = false,
  action,
}: {
  name: string;
  isSelf?: boolean;
  action?: ActionId;
}): ReactNode {
  if (useLabelsHidden()) return null;
  return (
    <Html position={[0, 2.32, 0]} center zIndexRange={[60, 0]} style={{ pointerEvents: 'none' }}>
      <div className={`avatar-tag${isSelf ? ' is-self' : ''}`}>
        {isSelf && <span className="avatar-tag__you" aria-hidden="true" />}
        <span>{name}</span>
        {action ? <ActionIndicator actionId={action} /> : null}
      </div>
    </Html>
  );
}

export function SpeechBubble({ children }: { children: ReactNode }): ReactNode {
  if (useLabelsHidden()) return null;
  return (
    <Html position={[0, 2.52, 0]} center zIndexRange={[55, 0]} style={{ pointerEvents: 'none' }}>
      <div className="avatar-bubble">{children}</div>
    </Html>
  );
}
