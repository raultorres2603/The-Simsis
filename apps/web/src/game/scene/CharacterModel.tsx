import { BENCH_SEAT_HEIGHT, SEATED_HIP_CLEARANCE } from '@the-simsis/game-config';
import type { AvatarAppearance, CharacterEmoteTrigger } from '@the-simsis/game-types';
import { useFrame } from '@react-three/fiber';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  type MutableRefObject,
} from 'react';
import * as THREE from 'three';
import { AssetBoundary } from '../loaders/AssetErrorBoundary';
import { CHARACTER_MODEL_ASSETS, type CharacterModelAssets } from '../loaders/assetManifest';
import {
  cloneAssetScene,
  computeModelFit,
  useAssetGLTF,
  type ModelFit,
} from '../loaders/useAssetGLTF';
import { AvatarModel, type MotionState } from './Avatar';
import { CharacterActionOverlay, type CharacterActionFrame } from './CharacterActionOverlay';
import {
  CHARACTER_CROSSFADE_SECONDS,
  advanceWavePlayback,
  availableCharacterClips,
  collectCharacterBoneNames,
  decideWaveRevision,
  getPreparedCharacterClips,
  prepareCharacterClip,
  resolveAvailableClip,
  selectCharacterClip,
  type ActionOverlayPlayback,
  type CharacterActionTrigger,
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
  action?: CharacterActionTrigger | null;
  seated?: boolean;
  /** Receives eased transition positions/rotation and the seated visual offset. */
  onActionFrame?: (frame: CharacterActionFrame) => void;
  /** Exposes dev-only wave/action hooks for the committed browser probe. */
  debugLocal?: boolean;
}

/** Every preset is fitted to the same world height regardless of source units. */
const CHARACTER_TARGET_HEIGHT = 1.75;

/**
 * The animation clips are rotation-only, so the source Hip translation never
 * lowers the pelvis. Compute the world-Y offset that puts the character's hip
 * joint at the rendered bench seat height while seated.
 */
function computeSeatedOffsetY(scene: THREE.Object3D, fit: ModelFit, scale: number): number {
  const hips: THREE.Object3D[] = [];
  scene.traverse((object) => {
    if (/hips/i.test(object.name)) hips.push(object);
  });
  const hip = hips[0];
  if (!hip) return 0;

  scene.updateMatrixWorld(true);
  const position = new THREE.Vector3();
  hip.getWorldPosition(position);
  const hipWorldY = scale * (fit.offsetY + position.y * fit.scale);
  const targetHipY = BENCH_SEAT_HEIGHT + SEATED_HIP_CLEARANCE;
  return Math.min(0, targetHipY - hipWorldY);
}

interface CharacterModelContentProps {
  appearance: AvatarAppearance;
  motion?: MutableRefObject<MotionState>;
  scale: number;
  active: boolean;
  paths: CharacterModelAssets;
  emote?: CharacterEmoteTrigger | null;
  action?: CharacterActionTrigger | null;
  seated: boolean;
  onActionFrame?: (frame: CharacterActionFrame) => void;
  debugLocal: boolean;
}

function CharacterModelContent({
  appearance,
  motion,
  scale,
  active,
  paths,
  emote,
  action,
  seated,
  onActionFrame,
  debugLocal,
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
  const seatedOffsetY = useMemo(() => computeSeatedOffsetY(scene, fit, scale), [fit, scale, scene]);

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
  const actionPlayback = useRef<ActionOverlayPlayback>({ active: false });
  const lastEmoteRevision = useRef<number>(emote?.revision ?? 0);
  const emoteCapable = emote !== undefined;
  const actionCapable = action !== undefined;

  /**
   * Stops an in-flight Wave when the sit/stand/talk overlay takes over. The
   * locomotion action is reset so the action overlay has a clean base to
   * crossfade from; the already-consumed emote revision is not replayed.
   */
  const cancelWaveForAction = useCallback(() => {
    if (!wavePlayback.current.active) return;

    const role = resolveAvailableClip(decision.current.clip, available);
    const base = actions[role] ?? actions.Idle;
    if (base) {
      base.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).play();
      currentClip.current = role;
    }

    waveActionRef.current?.stop();
    wavePlayback.current = { active: false, elapsed: 0 };
  }, [actions, available]);

  useEffect(() => {
    if (!import.meta.env.DEV || !debugLocal) return;
    const debug = {
      isActive: () => wavePlayback.current.active,
      actionRunning: () => waveActionRef.current?.isRunning() ?? false,
    };
    (window as unknown as { __simsisWaveDebug?: typeof debug }).__simsisWaveDebug = debug;
    return () => {
      delete (window as unknown as { __simsisWaveDebug?: typeof debug }).__simsisWaveDebug;
    };
  }, [debugLocal]);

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
        // Keep the action ref so a later wave revision can reset and replay
        // it; only the WaveOverlay lifecycle owns clearing the ref.
        waveAction?.stop();
      }
    }

    // Locomotion transitions (only when no overlay owns the body)
    if (!wavePlayback.current.active && !actionPlayback.current.active) {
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
            overlayActiveRef={actionPlayback}
            actions={actions}
            currentClip={currentClip}
            active={active}
          />
        </AssetBoundary>
      ) : null}
      {actionCapable ? (
        <CharacterActionOverlay
          paths={paths}
          boneNames={boneNames}
          mixer={mixer}
          action={action ?? null}
          seated={seated}
          active={active}
          onActionStart={cancelWaveForAction}
          motionRef={activeMotion}
          decisionRef={decision}
          available={available}
          actions={actions}
          currentClipRef={currentClip}
          playbackRef={actionPlayback}
          onActionFrame={onActionFrame}
          seatedOffsetY={seatedOffsetY}
          debugLocal={debugLocal}
        />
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
  overlayActiveRef: React.MutableRefObject<ActionOverlayPlayback>;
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
  overlayActiveRef,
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

  // Trigger wave on new revision. A revision is consumed even when the action
  // overlay owns the body, so it cannot replay after a sit/talk transition.
  useEffect(() => {
    if (!active || !emote) return;
    const action = waveActionRef.current;
    if (!action) return;

    const decision = decideWaveRevision(
      lastRevisionRef.current,
      emote.revision,
      overlayActiveRef.current.active,
    );
    if (decision.lastRevision === lastRevisionRef.current) return;
    lastRevisionRef.current = decision.lastRevision;
    if (!decision.start) return;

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
  }, [
    emote,
    active,
    actions,
    currentClip,
    lastRevisionRef,
    wavePlaybackRef,
    overlayActiveRef,
    waveActionLocal,
  ]);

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
  action,
  seated = false,
  onActionFrame,
  debugLocal = false,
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
            action={action}
            seated={seated}
            onActionFrame={onActionFrame}
            debugLocal={debugLocal}
          />
        </AssetBoundary>
      </group>
      {lod === 'low' ? <CharacterSilhouette appearance={appearance} scale={scale} /> : null}
    </>
  );
}
