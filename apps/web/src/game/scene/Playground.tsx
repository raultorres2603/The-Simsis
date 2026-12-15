import { useFrame } from '@react-three/fiber';
import { useCallback, useRef, useState } from 'react';
import type * as THREE from 'three';
import { useGameStore } from '../../state/useGameStore';
import { ParkedPBRMaterial } from '../loaders/ParkedPBRMaterial';
import { ASSET_ENTRIES, resolutionForTextureScale } from '../loaders/assetManifest';
import { getGraphicsConfig } from '../settings/GraphicsConfig';
import { GLBSeesaw, GLBSwingSet } from './GLBProps';
import { propMaterialOptions, useFlatMaterial, useStagedTint } from './propMaterials';

interface SwingMaterials {
  readonly rope: THREE.Material;
  readonly seat: THREE.Material;
  readonly bolt: THREE.Material;
}

interface SwingProps extends SwingMaterials {
  x: number;
  phase: number;
}

function Swing({ x, phase, rope, seat, bolt }: SwingProps) {
  const pivot = useRef<THREE.Group>(null);

  useFrame(({ clock }) => {
    if (!pivot.current) return;
    pivot.current.rotation.x = Math.sin(clock.getElapsedTime() * 1.25 + phase) * 0.3;
  });

  return (
    <group ref={pivot} position={[x, 2.45, 0]}>
      {[-0.26, 0.26].map((ropeX) => (
        <group key={ropeX} position={[ropeX, 0, 0]}>
          <mesh position={[0, -0.72, 0]} material={rope}>
            <cylinderGeometry args={[0.018, 0.018, 1.44, 5]} />
          </mesh>
          <mesh position={[0, -0.02, 0]} material={bolt}>
            <sphereGeometry args={[0.035, 8, 8]} />
          </mesh>
        </group>
      ))}
      <mesh castShadow position={[0, -1.44, 0]} material={seat}>
        <boxGeometry args={[0.78, 0.09, 0.32]} />
      </mesh>
      {[-0.3, 0.3].map((boltX) => (
        <mesh key={boltX} position={[boltX, -1.44, 0.17]} material={bolt}>
          <cylinderGeometry args={[0.025, 0.025, 0.02, 8]} />
        </mesh>
      ))}
    </group>
  );
}

interface SwingSetProps extends SwingMaterials {
  frame: THREE.Material;
  cap: THREE.Material;
  joint: THREE.Material;
}

function SwingSet({ frame, cap, joint, rope, seat, bolt }: SwingSetProps) {
  const posts = [
    [-1.7, 0.7],
    [-1.7, -0.7],
    [1.7, 0.7],
    [1.7, -0.7],
  ] as const;

  return (
    <group>
      {posts.map(([x, z], index) => (
        <group key={index}>
          <mesh
            castShadow
            position={[x, 1.25, z]}
            rotation-x={z > 0 ? -0.28 : 0.28}
            material={frame}
          >
            <cylinderGeometry args={[0.07, 0.08, 2.6, 8]} />
          </mesh>
          <mesh castShadow position={[x, 2.56, z]} material={cap}>
            <sphereGeometry args={[0.085, 8, 6]} />
          </mesh>
        </group>
      ))}
      <mesh castShadow position={[0, 2.48, 0]} rotation-z={Math.PI / 2} material={frame}>
        <cylinderGeometry args={[0.07, 0.07, 3.7, 8]} />
      </mesh>
      {[-1.55, 1.55].map((x) => (
        <mesh key={x} castShadow position={[x, 2.48, 0]} material={joint}>
          <boxGeometry args={[0.16, 0.14, 0.16]} />
        </mesh>
      ))}
      <Swing x={-0.8} phase={0} rope={rope} seat={seat} bolt={bolt} />
      <Swing x={0.8} phase={1.6} rope={rope} seat={seat} bolt={bolt} />
    </group>
  );
}

interface SeesawProps {
  plank: THREE.Material;
  fulcrum: THREE.Material;
  pivot: THREE.Material;
  handle: THREE.Material;
  grip: THREE.Material;
  footrest: THREE.Material;
  strip: THREE.Material;
}

/** Climbing tower with a red slide, TASK-043: the reference playground has one next to the swings. */
function SlideTower({
  frame,
  deck,
  post,
  slide,
}: {
  frame: THREE.Material;
  deck: THREE.Material;
  post: THREE.Material;
  slide: THREE.Material;
}) {
  const run = 2.15;
  const rise = 1.1;
  const length = Math.hypot(run, rise);
  return (
    <group position={[-1.9, 0, 1.45]}>
      {([-0.45, 0.45] as const).flatMap((x) =>
        ([-0.45, 0.45] as const).map((z) => (
          <mesh key={`${x}-${z}`} castShadow position={[x, 0.65, z]} material={post}>
            <boxGeometry args={[0.1, 1.3, 0.1]} />
          </mesh>
        )),
      )}
      <mesh castShadow receiveShadow position={[0, 1.22, 0]} material={deck}>
        <boxGeometry args={[1.05, 0.08, 1.05]} />
      </mesh>
      <mesh castShadow position={[0, 2.05, 0]} rotation-y={Math.PI / 4} material={frame}>
        <coneGeometry args={[0.85, 0.5, 4]} />
      </mesh>
      {([-0.45, 0.45] as const).map((x) =>
        ([-0.45, 0.45] as const).map((z) => (
          <mesh key={`r-${x}-${z}`} castShadow position={[x, 1.72, z]} material={post}>
            <boxGeometry args={[0.06, 0.9, 0.06]} />
          </mesh>
        )),
      )}
      {[0.3, 0.6, 0.9].map((y, index) => (
        <mesh key={y} castShadow position={[-0.5 - 0.02 * index, y, 0.2]} material={deck}>
          <boxGeometry args={[0.06, 0.06, 0.6]} />
        </mesh>
      ))}
      <group position={[0.5 + run / 2, 1.22 - rise / 2, 0]} rotation-z={-Math.atan2(rise, run)}>
        <mesh castShadow receiveShadow material={slide}>
          <boxGeometry args={[length, 0.05, 0.55]} />
        </mesh>
        {([-0.29, 0.29] as const).map((z) => (
          <mesh key={z} castShadow position={[0, 0.07, z]} material={slide}>
            <boxGeometry args={[length, 0.1, 0.04]} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

function Seesaw({ plank, fulcrum, pivot, handle, grip, footrest, strip }: SeesawProps) {
  return (
    <group position={[-0.2, 0, -1.45]} rotation-y={0.25}>
      <mesh castShadow position={[0, 0.45, 0]} material={plank}>
        <boxGeometry args={[2.4, 0.1, 0.35]} />
      </mesh>
      <mesh castShadow position={[0, 0.23, 0]} material={fulcrum}>
        <boxGeometry args={[0.25, 0.46, 0.5]} />
      </mesh>
      <mesh position={[0, 0.5, 0.27]} material={pivot}>
        <cylinderGeometry args={[0.08, 0.08, 0.03, 12]} />
      </mesh>
      {[-1.0, 1.0].map((x) => (
        <group key={x}>
          <mesh castShadow position={[x, 0.55, 0]} material={handle}>
            <cylinderGeometry args={[0.04, 0.04, 0.22, 6]} />
          </mesh>
          <mesh position={[x, 0.64, 0]} rotation-z={Math.PI / 2} material={handle}>
            <cylinderGeometry args={[0.035, 0.035, 0.55, 6]} />
          </mesh>
          <mesh position={[x, 0.64, 0]} material={grip}>
            <cylinderGeometry args={[0.05, 0.05, 0.16, 8]} />
          </mesh>
          <mesh position={[x, 0.52, 0]} material={footrest}>
            <boxGeometry args={[0.22, 0.04, 0.38]} />
          </mesh>
        </group>
      ))}
      <mesh position={[0, 0.56, 0]} material={strip}>
        <boxGeometry args={[2.42, 0.02, 0.3]} />
      </mesh>
    </group>
  );
}

export function Playground() {
  const graphics = useGameStore((state) => state.graphics);
  const config = getGraphicsConfig(graphics);
  const resolution = resolutionForTextureScale(config.textureScale);
  const anisotropy = config.anisotropy;
  const useGlbProps = graphics !== 'low';
  const [swingReadyTier, setSwingReadyTier] = useState<string | null>(null);
  const [seesawReadyTier, setSeesawReadyTier] = useState<string | null>(null);
  const swingReady = useGlbProps && swingReadyTier === graphics;
  const seesawReady = useGlbProps && seesawReadyTier === graphics;

  const handleSwingReady = useCallback(() => setSwingReadyTier(graphics), [graphics]);
  const handleSwingError = useCallback(() => setSwingReadyTier(null), []);
  const handleSeesawReady = useCallback(() => setSeesawReadyTier(graphics), [graphics]);
  const handleSeesawError = useCallback(() => setSeesawReadyTier(null), []);

  const [sand, setSand] = useState<THREE.MeshStandardMaterial | null>(null);
  const [wood, setWood] = useState<THREE.MeshStandardMaterial | null>(null);
  const [metalPlayground, setMetalPlayground] = useState<THREE.MeshStandardMaterial | null>(null);
  const [metalFastener, setMetalFastener] = useState<THREE.MeshStandardMaterial | null>(null);
  const [metalRubber, setMetalRubber] = useState<THREE.MeshStandardMaterial | null>(null);

  const sandFallback = useFlatMaterial('#ecd9ad', {
    roughness: 0.95,
    envMapIntensity: 0.2,
  });
  const woodFallback = useFlatMaterial('#a77652', {
    roughness: 0.88,
    metalness: 0,
    envMapIntensity: 0.3,
  });
  const metalFallback = useFlatMaterial('#c34f47', {
    roughness: 0.65,
    metalness: 0.12,
    envMapIntensity: 0.45,
  });
  const fastenerFallback = useFlatMaterial('#5b6d7c', {
    roughness: 0.5,
    metalness: 0.35,
    envMapIntensity: 0.6,
  });
  const rubberFallback = useFlatMaterial('#2f343a', { roughness: 0.9, metalness: 0.05 });

  const sandMaterial = useStagedTint(sand, sandFallback, '#ecd9ad');
  const timber = useStagedTint(wood, woodFallback, '#a77652');
  const topBoard = useStagedTint(wood, woodFallback, '#c39a70');
  const frame = useStagedTint(metalPlayground, metalFallback, '#c34f47');
  const cap = useStagedTint(metalPlayground, metalFallback, '#d96a5f');
  const rope = useStagedTint(metalPlayground, metalFallback, '#6a7178');
  const joint = useStagedTint(metalFastener, fastenerFallback, '#5b6d7c');
  const bolt = useStagedTint(metalFastener, fastenerFallback, '#6f5a45');
  const seat = useStagedTint(metalRubber, rubberFallback, '#c95048');
  const plank = useStagedTint(wood, woodFallback, '#d9ab48');
  const fulcrum = useStagedTint(metalPlayground, metalFallback, '#526373');
  const pivot = useStagedTint(metalFastener, fastenerFallback, '#8e969e');
  const handle = useStagedTint(metalFastener, fastenerFallback, '#843c35');
  const grip = useStagedTint(metalRubber, rubberFallback, '#2f343a');
  const footrest = useStagedTint(wood, woodFallback, '#6d5a48');
  const strip = useStagedTint(wood, woodFallback, '#e6c572');

  return (
    <group position={[10.1, 0, 7.5]}>
      <ParkedPBRMaterial
        asset={ASSET_ENTRIES.sand}
        options={propMaterialOptions('sand', {
          resolution,
          anisotropy,
          color: '#ecd9ad',
        })}
        onMaterial={setSand}
      />
      <ParkedPBRMaterial
        asset={ASSET_ENTRIES.wood}
        options={propMaterialOptions('wood.playground', {
          resolution,
          anisotropy,
          color: '#a77652',
        })}
        onMaterial={setWood}
      />
      <ParkedPBRMaterial
        asset={ASSET_ENTRIES.metal}
        options={propMaterialOptions('metal.playground', {
          resolution,
          anisotropy,
          color: '#c34f47',
        })}
        onMaterial={setMetalPlayground}
      />
      <ParkedPBRMaterial
        asset={ASSET_ENTRIES.metal}
        options={propMaterialOptions('metal.fastener', {
          resolution,
          anisotropy,
          color: '#5b6d7c',
        })}
        onMaterial={setMetalFastener}
      />
      <ParkedPBRMaterial
        asset={ASSET_ENTRIES.metal}
        options={propMaterialOptions('metal.rubber', {
          resolution,
          anisotropy,
          color: '#2f343a',
        })}
        onMaterial={setMetalRubber}
      />

      <mesh receiveShadow position={[0, 0.02, 0]} material={sandMaterial}>
        <cylinderGeometry args={[2.75, 2.85, 0.1, 32]} />
      </mesh>
      <mesh
        receiveShadow
        rotation-x={-Math.PI / 2}
        position={[0, 0.075, 0]}
        material={sandMaterial}
      >
        <circleGeometry args={[2.72, 32]} />
      </mesh>

      {Array.from({ length: 18 }, (_, index) => {
        const angle = (index / 18) * Math.PI * 2;
        return (
          <group
            key={index}
            position={[Math.cos(angle) * 2.8, 0.16, Math.sin(angle) * 2.8]}
            rotation-y={-angle}
          >
            <mesh castShadow receiveShadow material={timber}>
              <boxGeometry args={[0.22, 0.28, 0.9]} />
            </mesh>
            <mesh position={[0, 0.17, 0]} material={topBoard}>
              <boxGeometry args={[0.24, 0.02, 0.92]} />
            </mesh>
            <mesh position={[0, 0.08, 0.42]} material={bolt}>
              <sphereGeometry args={[0.035, 6, 6]} />
            </mesh>
          </group>
        );
      })}

      <SlideTower frame={frame} deck={timber} post={topBoard} slide={cap} />

      {!useGlbProps || !swingReady ? (
        <SwingSet frame={frame} cap={cap} joint={joint} rope={rope} seat={seat} bolt={bolt} />
      ) : null}
      {!useGlbProps || !seesawReady ? (
        <Seesaw
          plank={plank}
          fulcrum={fulcrum}
          pivot={pivot}
          handle={handle}
          grip={grip}
          footrest={footrest}
          strip={strip}
        />
      ) : null}
      {useGlbProps ? (
        <>
          <GLBSwingSet
            key={`swing-${graphics}`}
            onReady={handleSwingReady}
            onError={handleSwingError}
          />
          <GLBSeesaw
            key={`seesaw-${graphics}`}
            onReady={handleSeesawReady}
            onError={handleSeesawError}
          />
        </>
      ) : null}
    </group>
  );
}
