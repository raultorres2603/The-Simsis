import type { AvatarAppearance, CharacterEmoteTrigger } from '@the-simsis/game-types';
import { useFrame } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef, type MutableRefObject } from 'react';
import * as THREE from 'three';
import { AssetBoundary } from '../loaders/AssetErrorBoundary';
import { CHARACTER_MODEL_ASSETS, type CharacterModelAssets } from '../loaders/assetManifest';
import { cloneAssetScene, computeModelFit, useAssetGLTF } from '../loaders/useAssetGLTF';
import { AvatarModel, type MotionState } from './Avatar';
import {
  CHARACTER_CROSSFADE_SECONDS,
  advanceWavePlayback,
  availableCharacterClips,
  collectCharacterBoneNames,
  getPreparedCharacterClips,
  prepareCharacterClip,
  resolveAvailableClip,
  selectCharacterClip,
  type CharacterClipDecision,
  type CharacterClipRole,
  type WavePlaybackState,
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
  emote?: CharacterEmoteTrigger | null;
}

/** Every preset is fitted to the same world height regardless of source units. */
const CHARACTER_TARGET_HEIGHT = 1.75;

interface CharacterModelContentProps {
  appearance: AvatarAppearance;
  motion?: MutableRefObject<MotionState>;
  scale: number;
  active: boolean;
  paths: CharacterModelAssets;
  emote?: CharacterEmoteTrigger | null;
}

function CharacterModelContent({
  appearance,
  motion,
  scale,
  active,
  paths,
  emote,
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
  const wavePlayback = useRef<WavePlaybackState>({ active: false, elapsed: 0 });
  const waveActionRef = useRef<THREE.AnimationAction | null>(null);
  const lastEmoteRevision = useRef<number>(emote?.revision ?? 0);
  const emoteCapable = emote !== undefined;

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
      mixer.stopAllAction();
    };
  }, [actions, mixer]);

  useFrame((_, delta) => {
    if (!active) return;

    const safeDelta = Math.min(delta, 0.05);
    const moving = activeMotion.current.moving;
    decision.current = selectCharacterClip(activeMotion.current, decision.current, safeDelta);

    // Handle Wave playback advancement
    if (wavePlayback.current.active) {
      const waveAction = waveActionRef.current;
      const waveClip = waveAction?.getClip();
      const duration = waveClip?.duration ?? 0;
      const previous = wavePlayback.current;
      wavePlayback.current = advanceWavePlayback(previous, moving, safeDelta, duration);

      if (!wavePlayback.current.active) {
        // Wave finished or canceled — crossfade back to locomotion
        const locomotion = resolveAvailableClip(decision.current.clip, available);
        const locomotionAction = actions[locomotion];
        if (locomotionAction && waveAction) {
          locomotionAction.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).play();
          locomotionAction.crossFadeFrom(waveAction, CHARACTER_CROSSFADE_SECONDS, false);
        }
        currentClip.current = locomotion;
        waveAction?.stop();
        waveActionRef.current = null;
      }
    }

    // Locomotion transitions (only when not waving)
    if (!wavePlayback.current.active) {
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
    }

    // Movement cancels an active wave immediately
    if (moving && wavePlayback.current.active) {
      wavePlayback.current = { active: false, elapsed: 0 };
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
      {emoteCapable ? (
        <AssetBoundary
          resetKey={`${paths.character}|${paths.wave}`}
          loadingFallback={null}
          errorFallback={null}
        >
          <WaveOverlay
            paths={paths}
            boneNames={boneNames}
            mixer={mixer}
            emote={emote}
            lastRevisionRef={lastEmoteRevision}
            waveActionRef={waveActionRef}
            wavePlaybackRef={wavePlayback}
            actions={actions}
            currentClip={currentClip}
            active={active}
          />
        </AssetBoundary>
      ) : null}
    </group>
  );
}

interface WaveOverlayProps {
  paths: CharacterModelAssets;
  boneNames: ReadonlySet<string>;
  mixer: THREE.AnimationMixer;
  emote: CharacterEmoteTrigger | null;
  lastRevisionRef: React.MutableRefObject<number>;
  waveActionRef: React.MutableRefObject<THREE.AnimationAction | null>;
  wavePlaybackRef: React.MutableRefObject<WavePlaybackState>;
  actions: Partial<Record<CharacterClipRole, THREE.AnimationAction>>;
  currentClip: React.MutableRefObject<CharacterClipRole>;
  active: boolean;
}

/**
 * Loads wave.glb in a nested boundary and prepares the Wave clip. Only mounts
 * for emote-capable characters (local/remote, not NPCs). A missing or corrupt
 * wave.glb disables only the Wave action without affecting base rendering.
 */
function WaveOverlay({
  paths,
  boneNames,
  mixer,
  emote,
  lastRevisionRef,
  waveActionRef,
  wavePlaybackRef,
  actions,
  currentClip,
  active,
}: WaveOverlayProps) {
  const waveGltf = useAssetGLTF(paths.wave);

  // Prepare the Wave clip directly. The full clip set requires a usable Idle
  // source, which an animation-only wave GLB cannot provide.
  const waveClip = useMemo(() => {
    const source = waveGltf.animations.find(
      (c) => c.name.toLowerCase() === 'wave' || c.name.toLowerCase() === 'mixamo.com',
    );
    if (!source) return null;
    return prepareCharacterClip(source, 'Wave', boneNames);
  }, [waveGltf.animations, boneNames]);

  // Create the Wave action once when the clip is ready, fully configured.
  // Set in useLayoutEffect (after render) so the action ref is populated
  // before the frame loop runs, without triggering setState-in-effect rules.
  const waveActionLocal = useMemo(() => {
    if (!waveClip) return null;
    const action = mixer.clipAction(waveClip);
    action.setLoop(THREE.LoopOnce, 1);
    action.clampWhenFinished = true;
    return action;
  }, [waveClip, mixer]);

  useLayoutEffect(() => {
    waveActionRef.current = waveActionLocal;
    return () => {
      waveActionRef.current = null;
    };
  }, [waveActionLocal, waveActionRef]);

  // Trigger wave on new revision
  useEffect(() => {
    if (!active || !emote) return;
    const action = waveActionRef.current;
    if (!action) return;
    if (emote.revision <= lastRevisionRef.current) return;
    lastRevisionRef.current = emote.revision;

    // Start the wave one-shot
    action.reset();
    action.setEffectiveTimeScale(1);
    action.setEffectiveWeight(1);
    action.play();

    // Crossfade from the current locomotion action
    const currentAction = actions[currentClip.current];
    if (currentAction) {
      action.crossFadeFrom(currentAction, CHARACTER_CROSSFADE_SECONDS, false);
    }

    wavePlaybackRef.current = { active: true, elapsed: 0 };
    // waveActionRef is a stable ref — read for the action, not a dep trigger
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [emote, active, actions, currentClip, lastRevisionRef, wavePlaybackRef, waveActionLocal]);

  return null;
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
  emote,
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
            emote={emote}
          />
        </AssetBoundary>
      </group>
      {lod === 'low' ? <CharacterSilhouette appearance={appearance} scale={scale} /> : null}
    </>
  );
}
