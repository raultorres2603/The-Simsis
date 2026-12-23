import { ContactShadows, OrbitControls } from '@react-three/drei';
import { Canvas } from '@react-three/fiber';
import type { Equipment } from '@the-simsis/game-config';
import type { AvatarAppearance } from '@the-simsis/game-types';
import { useEffect, useState } from 'react';
import { AvatarModel } from '../../game/scene/Avatar';
import { AssetBoundary } from '../../game/loaders/AssetErrorBoundary';
import { CharacterModel } from '../../game/scene/CharacterModel';
import { CappedFrameLoop } from '../../game/settings/CappedFrameLoop';
import type { StudioStage } from './avatarStudioPreference';

export interface CharacterStudioProps {
  appearance: AvatarAppearance;
  /** Worn shop items to preview next to the creator colours. */
  equipment?: Equipment;
  stage: StudioStage;
}

function useDocumentVisible(): boolean {
  const [visible, setVisible] = useState(() =>
    typeof document === 'undefined' ? true : !document.hidden,
  );

  useEffect(() => {
    const update = () => setVisible(!document.hidden);
    document.addEventListener('visibilitychange', update);
    return () => document.removeEventListener('visibilitychange', update);
  }, []);

  return visible;
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() =>
    typeof window === 'undefined'
      ? false
      : window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );

  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  return reduced;
}

/**
 * Studio preview for the character creator. It renders the same GLB runtime and
 * palette mapping as the plaza, inside one dedicated R3F canvas that unmounts
 * with the panel. The canvas stops its loop while the document is hidden.
 */
export function CharacterStudio({ appearance, equipment, stage }: CharacterStudioProps) {
  const visible = useDocumentVisible();
  const reducedMotion = usePrefersReducedMotion();
  const dark = stage === 'dark';

  return (
    <Canvas
      className="creator-canvas"
      dpr={[1, 1.75]}
      camera={{ position: [0.9, 1.35, 3.1], fov: 33, near: 0.1, far: 20 }}
      gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
      frameloop="never"
    >
      <CappedFrameLoop paused={!visible} />
      <ambientLight intensity={dark ? 0.5 : 1.05} />
      <hemisphereLight
        intensity={dark ? 0.45 : 0.9}
        color={dark ? '#cfe6f3' : '#fff8ec'}
        groundColor={dark ? '#20293c' : '#f1e2cc'}
      />
      <directionalLight
        position={[2.6, 4.2, 3.2]}
        intensity={dark ? 1.5 : 2.2}
        color={dark ? '#dfe9ff' : '#fff3df'}
      />
      <directionalLight
        position={[-2.4, 2.6, -2.6]}
        intensity={dark ? 1.1 : 0.6}
        color={dark ? '#f0c75e' : '#cfe6f3'}
      />

      <AssetBoundary
        resetKey={`${appearance.characterModel}-studio`}
        loadingFallback={null}
        errorFallback={<AvatarModel appearance={appearance} />}
      >
        <group position={[0, 0, 0]}>
          <CharacterModel appearance={appearance} equipment={equipment} animated={!reducedMotion} />
        </group>
      </AssetBoundary>

      <ContactShadows
        key={appearance.characterModel}
        position={[0, 0.005, 0]}
        scale={3.4}
        opacity={dark ? 0.55 : 0.38}
        blur={2.6}
        far={1.6}
        resolution={256}
        color={dark ? '#05070c' : '#20293c'}
        frames={1}
      />

      <OrbitControls
        makeDefault
        enablePan={false}
        enableZoom={false}
        minPolarAngle={Math.PI / 3.4}
        maxPolarAngle={Math.PI / 2.02}
        target={[0, 0.92, 0]}
        enableDamping={!reducedMotion}
        // Applied once per frame, so it depends on the frame-rate cap.
        dampingFactor={0.15}
      />
    </Canvas>
  );
}
