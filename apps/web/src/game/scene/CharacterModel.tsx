import type { AvatarAppearance } from '@the-simsis/game-types';
import { useFrame } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef, type MutableRefObject } from 'react';
import * as THREE from 'three';
import { AssetBoundary } from '../loaders/AssetErrorBoundary';
import { CHARACTER_MODEL_ASSETS, type CharacterModelAssets } from '../loaders/assetManifest';
import { cloneAssetScene, computeModelFit, useAssetGLTF } from '../loaders/useAssetGLTF';
import { AvatarModel, type MotionState } from './Avatar';
import {
  CHARACTER_CROSSFADE_SECONDS,
  availableCharacterClips,
  collectCharacterBoneNames,
  getPreparedCharacterClips,
  resolveAvailableClip,
  selectCharacterClip,
  type CharacterClipDecision,
  type CharacterClipRole,
} from './characterAnimation';
import {
  applyCharacterTint,
  captureOriginalMaterials,
  configureCharacterMeshes,
  disposeCharacterMaterials,
  resolveCharacterTint,
  type OriginalMaterials,
} from './characterTint';

export type CharacterLod = 'full' | 'low' | 'hidden';

export interface CharacterModelProps {
  appearance: AvatarAppearance;
  motion?: MutableRefObject<MotionState>;
  scale?: number;
  lod?: CharacterLod;
}

/** Every preset is fitted to the same world height regardless of source units. */
const CHARACTER_TARGET_HEIGHT = 1.75;

interface CharacterModelContentProps {
  appearance: AvatarAppearance;
  motion?: MutableRefObject<MotionState>;
  scale: number;
  active: boolean;
  paths: CharacterModelAssets;
}

function CharacterModelContent({
  appearance,
  motion,
  scale,
  active,
  paths,
}: CharacterModelContentProps) {
  const characterGltf = useAssetGLTF(paths.character);
  const idleGltf = useAssetGLTF(paths.idle);
  const walkGltf = useAssetGLTF(paths.walk);
  const runGltf = useAssetGLTF(paths.run);
  const clipCacheKey = [paths.character, paths.idle, paths.walk, paths.run].join('|');

  const scene = useMemo(() => cloneAssetScene(characterGltf.scene), [characterGltf.scene]);
  const originals = useMemo<OriginalMaterials>(() => captureOriginalMaterials(scene), [scene]);
  const fit = useMemo(() => computeModelFit(scene, CHARACTER_TARGET_HEIGHT), [scene]);
  const boneNames = useMemo(() => collectCharacterBoneNames(scene), [scene]);

  const clips = useMemo(
    () =>
      getPreparedCharacterClips(
        clipCacheKey,
        {
          idle: idleGltf.animations,
          walk: walkGltf.animations,
          run: runGltf.animations,
        },
        boneNames,
      ),
    [boneNames, clipCacheKey, idleGltf.animations, runGltf.animations, walkGltf.animations],
  );

  const mixer = useMemo(() => new THREE.AnimationMixer(scene), [scene]);
  const actions = useMemo(() => {
    const map: Partial<Record<CharacterClipRole, THREE.AnimationAction>> = {};
    for (const role of ['Idle', 'Walk', 'Run'] as const) {
      const clip = clips[role];
      if (clip) map[role] = mixer.clipAction(clip);
    }
    return map;
  }, [clips, mixer]);
  const available = useMemo(() => availableCharacterClips(clips), [clips]);

  const ownedMaterials = useRef<THREE.Material[]>([]);
  const idleMotion = useRef<MotionState>({ moving: false, speed: 0 });
  const activeMotion = motion ?? idleMotion;
  const decision = useRef<CharacterClipDecision>({ clip: 'Idle', runHold: 0 });
  const currentClip = useRef<CharacterClipRole>('Idle');

  useLayoutEffect(() => {
    disposeCharacterMaterials(ownedMaterials.current);
    ownedMaterials.current = applyCharacterTint(scene, appearance, originals);
    configureCharacterMeshes(scene);

    return () => {
      disposeCharacterMaterials(ownedMaterials.current);
      ownedMaterials.current = [];
    };
  }, [appearance, originals, scene]);

  useEffect(() => {
    const idle = actions.Idle;
    idle?.reset().play();
    currentClip.current = 'Idle';
    decision.current = { clip: 'Idle', runHold: 0 };

    return () => {
      // Do not uncache the root here. React StrictMode runs this cleanup and
      // re-runs the effect with the same memoized actions; uncaching removes
      // their bindings while the action objects survive, so the second
      // `idle.play()` trips AnimationMixer._lendBinding. Stopping is enough,
      // and the mixer is garbage-collected with the unmounted component.
      mixer.stopAllAction();
    };
  }, [actions, mixer]);

  useFrame((_, delta) => {
    if (!active) return;

    const safeDelta = Math.min(delta, 0.05);
    decision.current = selectCharacterClip(activeMotion.current, decision.current, safeDelta);
    const requested = resolveAvailableClip(decision.current.clip, available);
    const nextAction = actions[requested];
    const currentAction = actions[currentClip.current];

    if (nextAction && nextAction !== currentAction) {
      nextAction.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).play();
      if (currentAction) {
        nextAction.crossFadeFrom(currentAction, CHARACTER_CROSSFADE_SECONDS, false);
      }
      currentClip.current = requested;
    }

    mixer.update(safeDelta);
  });

  return (
    <group scale={scale}>
      <group position={[0, fit.offsetY, 0]}>
        <group scale={fit.scale}>
          <primitive object={scene} />
        </group>
      </group>
    </group>
  );
}

function CharacterSilhouette({
  appearance,
  scale = 1,
}: {
  appearance: AvatarAppearance;
  scale?: number;
}) {
  const colors = useMemo(() => resolveCharacterTint(appearance), [appearance]);

  return (
    <group scale={scale}>
      <mesh castShadow position={[0, 0.45, 0]}>
        <capsuleGeometry args={[0.22, 0.46, 3, 8]} />
        <meshStandardMaterial color={colors.bottom} roughness={0.9} metalness={0} />
      </mesh>
      <mesh castShadow position={[0, 1.08, 0]}>
        <capsuleGeometry args={[0.26, 0.5, 3, 8]} />
        <meshStandardMaterial color={colors.top} roughness={0.9} metalness={0} />
      </mesh>
      <mesh castShadow position={[0, 1.55, 0]}>
        <sphereGeometry args={[0.2, 10, 8]} />
        <meshStandardMaterial color={colors.skin} roughness={0.9} metalness={0} />
      </mesh>
      <mesh position={[0, 1.56, -0.015]}>
        <sphereGeometry args={[0.2, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color={colors.hair} roughness={0.9} metalness={0} />
      </mesh>
    </group>
  );
}

/**
 * Rigged Remy/Kate runtime with a procedural fallback at every level.
 *
 * The full GLB subtree stays mounted while the character is low or hidden so
 * returning does not reload it. At low LOD it is invisible in favor of a cheap
 * palette silhouette; at hidden LOD both are invisible (the caller also hides
 * tags and bubbles). The local player always passes `lod="full"`.
 */
export function CharacterModel({
  appearance,
  motion,
  scale = 1,
  lod = 'full',
}: CharacterModelProps) {
  const paths = CHARACTER_MODEL_ASSETS[appearance.characterModel];
  const resetKey = `${paths.character}|${paths.idle}|${paths.walk}|${paths.run}`;

  return (
    <>
      <group visible={lod === 'full'}>
        <AssetBoundary
          resetKey={resetKey}
          loadingFallback={<AvatarModel appearance={appearance} motion={motion} scale={scale} />}
          errorFallback={<AvatarModel appearance={appearance} motion={motion} scale={scale} />}
        >
          <CharacterModelContent
            appearance={appearance}
            motion={motion}
            scale={scale}
            active={lod === 'full'}
            paths={paths}
          />
        </AssetBoundary>
      </group>
      {lod === 'low' ? <CharacterSilhouette appearance={appearance} scale={scale} /> : null}
    </>
  );
}
