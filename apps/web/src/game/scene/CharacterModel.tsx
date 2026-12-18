import {
  EMPTY_EQUIPMENT,
  PLAYER_SPEED,
  VARIANT_SETS,
  getOverlayExecution,
  type ConsumableKind,
  type Equipment,
} from '@the-simsis/game-config';
import type { AvatarAppearance, CharacterEmoteTrigger, Vec2 } from '@the-simsis/game-types';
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
import { useGameStore } from '../../state/useGameStore';
import { getGraphicsConfig } from '../settings/GraphicsConfig';
import { useAccessoryMeshes } from '../cosmetics/accessoryMeshes';
import { applyCosmetics, captureAttachmentFrames } from '../cosmetics/applyCosmetics';
import { buildHeldItem } from '../cosmetics/heldFoodMesh';
import { wornMeshPaths } from '../cosmetics/cosmeticVisuals';
import { resolveCosmeticColors } from '../cosmetics/cosmeticVisuals';
import { AssetBoundary } from '../loaders/AssetErrorBoundary';
import { CHARACTER_MODEL_ASSETS, type CharacterModelAssets } from '../loaders/assetManifest';
import {
  useClonedAssetScene,
  computeModelFit,
  useAssetGLTF,
  type ModelFit,
} from '../loaders/useAssetGLTF';
import { AvatarModel, type MotionState } from './Avatar';
import { useWarmCompile } from './warmCompile';
import { readBodyTextures } from '../makehuman/bodyTextures';
import { useAwaitingFirstLook, useCharacterLook } from '../makehuman/useCharacterLook';
import type { WornLook } from '../makehuman/wornLooks';
import { useCharacterWardrobe, useWardrobeMotion } from '../wardrobe/useCharacterWardrobe';
import {
  ActionClipLoader,
  CharacterActionOverlay,
  type ActionOverlayDebug,
  type CharacterActionFrame,
  type CharacterPoseState,
} from './CharacterActionOverlay';
import {
  applyHandToMouth,
  applyLyingTransform,
  findRightArmChain,
  handToMouthWeight,
} from './proceduralPose';
import {
  CHARACTER_CROSSFADE_SECONDS,
  IDLE_WAVE_ARBITRATION,
  advanceWavePlayback,
  arbitrateWave,
  availableCharacterClips,
  collectCharacterBoneNames,
  getPreparedCharacterClips,
  prepareCharacterClip,
  resolveAvailableClip,
  selectCharacterClip,
  type ActionOverlayPlayback,
  type CharacterActionTrigger,
  type CharacterClipDecision,
  type CharacterClipRole,
  type WaveArbitrationState,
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
import { gaitTimeScale, leanPitch, leanRoll, stepPhaseTime } from './locomotion';
import { createPoseLayer, createVariantPicker, type VariantHit } from './variantLayer';

export type CharacterLod = 'full' | 'low' | 'hidden';

export interface CharacterModelProps {
  appearance: AvatarAppearance;
  /** Worn shop items. Omitted when nothing is worn. */
  equipment?: Equipment;
  motion?: MutableRefObject<MotionState>;
  scale?: number;
  lod?: CharacterLod;
  /** When false the idle clip holds a still frame (reduced-motion previews). */
  animated?: boolean;
  emote?: CharacterEmoteTrigger | null;
  action?: CharacterActionTrigger | null;
  seated?: boolean;
  /** Anchored action that owns the current seat, when the trigger omits it. */
  seatedActionId?: CharacterActionTrigger['actionId'] | null;
  /** Receives eased transition positions/rotation and the seated visual offset. */
  onActionFrame?: (frame: CharacterActionFrame) => void;
  /** Exposes dev-only wave/action hooks for the committed browser probe. */
  debugLocal?: boolean;
  /** Keyed DEV registry entry (`local`, `remote:<id>`, `npc:<name>`). */
  debugKey?: string;
  /** Stable id every client shares (player id, NPC name); seeds the animation variants. */
  variantSeed?: string;
  /** Reads the live world position on demand for the DEV registry. */
  getPosition?: () => Vec2;
  /** A served café item the avatar holds in the right hand. */
  heldItem?: HeldItemVisual | null;
  /** Dev gallery only: fitted items to show instead of the equipped ones. */
  fitted?: readonly WornLook[];
}

/** What the hand shows: only the kind and the item, never the receipt. */
export interface HeldItemVisual {
  readonly kind: ConsumableKind;
  readonly itemId: string;
}

/** Every preset is fitted to the same world height regardless of source units. */
const CHARACTER_TARGET_HEIGHT = 1.75;

const IDLE_VARIANT_ROLES = ['IdleRelaxed', 'IdleArmsFolded', 'IdleHandOnHip', 'IdleShake'] as const;

/** Clip roles during which the seated posture offsets stay on. */
const SEATED_CLIPS: ReadonlySet<string> = new Set<CharacterClipRole>([
  'Sitting',
  'SittingTalking',
  'SittingChat',
  'SittingEat',
  'SittingDrink',
]);

/** Seconds to drop posture offsets when the pose ends. */
const POSE_RELEASE_SECONDS = 0.5;

/** DEV-only keyed snapshot exposed to the committed browser probe. */
export interface CharacterDebugSnapshot {
  readonly key: string;
  readonly lod: CharacterLod;
  readonly emoteCapable: boolean;
  readonly state: string;
  readonly clip: string | null;
  /** Locomotion or idle-variant role on the mixer when no overlay owns the body. */
  readonly baseClip: CharacterClipRole;
  /** Posture variant applied this frame (TASK-057), or null. */
  readonly posture: string | null;
  /** Secondary seated gesture applied this frame, or null. */
  readonly fidget: string | null;
  /** Current forward (+) or backward (-) lean of the body, in radians. */
  readonly leanPitch: number;
  readonly actionRunning: boolean;
  readonly actionWeight: number;
  readonly actionRevision: number;
  readonly waveRunning: boolean;
  readonly waveWeight: number;
  readonly waveReady: boolean;
  readonly wavePlaybackActive: boolean;
  readonly waveElapsed: number;
  readonly visibility: string;
  readonly waveRevision: number;
  readonly pendingWaveRevision: number;
  /** Store-observation age when the Wave actually started, in milliseconds. */
  readonly waveStartAgeMs: number | null;
  readonly transition: ActionOverlayDebug['transition'];
  readonly position: Vec2 | null;
  readonly moving: boolean;
  readonly visualOffsetY: number;
  readonly maxTransitionStep: number;
}

type CharacterDebugGetter = () => CharacterDebugSnapshot;
const characterDebugRegistry = new Map<string, CharacterDebugGetter>();

function registerCharacterDebug(key: string, getter: CharacterDebugGetter): () => void {
  characterDebugRegistry.set(key, getter);
  return () => {
    if (characterDebugRegistry.get(key) === getter) characterDebugRegistry.delete(key);
  };
}

if (import.meta.env.DEV && typeof window !== 'undefined') {
  (
    window as unknown as {
      __simsisCharacterDebug?: {
        get: (key: string) => CharacterDebugSnapshot | null;
        keys: () => string[];
        list: () => CharacterDebugSnapshot[];
      };
    }
  ).__simsisCharacterDebug = {
    get: (key) => characterDebugRegistry.get(key)?.() ?? null,
    keys: () => [...characterDebugRegistry.keys()],
    list: () => [...characterDebugRegistry.values()].map((getter) => getter()),
  };
}

/**
 * The animation clips are rotation-only, so the source Hip translation never
 * lowers the pelvis. Resolve the standing hip world height once; the overlay
 * then computes the target offset from the occupied seat profile.
 */
function computeHipWorldY(scene: THREE.Object3D, fit: ModelFit, scale: number): number | null {
  const hips: THREE.Object3D[] = [];
  scene.traverse((object) => {
    if (/hips/i.test(object.name)) hips.push(object);
  });
  const hip = hips[0];
  if (!hip) return null;

  scene.updateMatrixWorld(true);
  const position = new THREE.Vector3();
  hip.getWorldPosition(position);
  return scale * (fit.offsetY + position.y * fit.scale);
}

interface CharacterModelContentProps {
  appearance: AvatarAppearance;
  equipment: Equipment;
  motion?: MutableRefObject<MotionState>;
  scale: number;
  active: boolean;
  lod: CharacterLod;
  animated: boolean;
  paths: CharacterModelAssets;
  emote?: CharacterEmoteTrigger | null;
  action?: CharacterActionTrigger | null;
  seated: boolean;
  seatedActionId?: CharacterActionTrigger['actionId'] | null;
  onActionFrame?: (frame: CharacterActionFrame) => void;
  debugLocal: boolean;
  debugKey?: string;
  variantSeed: string;
  getPosition?: () => Vec2;
  heldItem?: HeldItemVisual | null;
  fitted?: readonly WornLook[];
}

function CharacterModelContent({
  appearance: wantedAppearance,
  equipment: wantedEquipment,
  motion,
  scale,
  active,
  lod,
  animated,
  paths,
  emote,
  action,
  seated,
  seatedActionId,
  onActionFrame,
  debugLocal,
  debugKey,
  variantSeed,
  getPosition,
  heldItem = null,
  fitted,
}: CharacterModelContentProps) {
  const characterGltf = useAssetGLTF(paths.character);
  const idleGltf = useAssetGLTF(paths.idle);
  const walkGltf = useAssetGLTF(paths.walk);
  const runGltf = useAssetGLTF(paths.run);
  const clipCacheKey = [paths.character, paths.idle, paths.walk, paths.run].join('|');

  const scene = useClonedAssetScene(characterGltf.scene);
  // TASK-062: the body file has no textures and the clothes are separate files.
  const look = useCharacterLook(wantedAppearance, wantedEquipment, fitted);
  const { appearance, equipment } = look;
  const awaitingLook = useAwaitingFirstLook(look.complete);
  const originals = useMemo<OriginalMaterials>(() => captureOriginalMaterials(scene), [scene]);
  const fit = useMemo(() => computeModelFit(scene, CHARACTER_TARGET_HEIGHT), [scene]);
  // Rest-pose bone frames for rigid accessories, captured before any animation.
  const attachmentFrames = useMemo(() => captureAttachmentFrames(scene), [scene]);
  const graphicsSetting = useGameStore((state) => state.graphics);
  const graphicsConfig = useMemo(() => getGraphicsConfig(graphicsSetting), [graphicsSetting]);
  const accessoriesCastShadow = useGameStore(
    (state) => state.graphics === 'high' || state.graphics === 'ultra',
  );
  const boneNames = useMemo(() => collectCharacterBoneNames(scene), [scene]);
  const hipWorldY = useMemo(() => computeHipWorldY(scene, fit, scale), [fit, scale, scene]);
  const bodyMetrics = useMemo(() => {
    const bounds = fit.bounds;
    const size = bounds.getSize(new THREE.Vector3());
    const s = fit.scale;
    const metrics = {
      model: appearance.characterModel,
      height: size.y * s,
      halfWidth: Math.max(Math.abs(bounds.min.x), Math.abs(bounds.max.x)) * s,
      halfDepth: Math.max(Math.abs(bounds.min.z), Math.abs(bounds.max.z)) * s,
      front: bounds.max.z * s,
      back: -bounds.min.z * s,
      bones: [] as { name: string; x: number; y: number; z: number }[],
    };
    scene.updateMatrixWorld(true);
    const point = new THREE.Vector3();
    scene.traverse((object) => {
      if (!/foot|toe|ankle|leg|shin|shoulder|clavicle|spine|neck|hips|head/i.test(object.name)) {
        return;
      }
      object.getWorldPosition(point);
      scene.worldToLocal(point);
      metrics.bones.push({
        name: object.name,
        x: point.x * s,
        y: point.y * s,
        z: point.z * s,
      });
    });
    return metrics;
  }, [appearance.characterModel, fit, scene]);
  const seatedOffsetFor = useCallback(
    (targetHipY: number) => (hipWorldY === null ? 0 : Math.min(0, targetHipY - hipWorldY)),
    [hipWorldY],
  );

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
  // Variant clips are added to the same map as they load.
  const actionsRef = useMemo(() => ({ current: actions }), [actions]);

  // TASK-057: deterministic variants, posture offsets and body lean.
  const picker = useMemo(() => createVariantPicker(variantSeed), [variantSeed]);
  const poseLayer = useMemo(() => createPoseLayer(scene), [scene]);
  const bodyGroupRef = useRef<THREE.Group>(null);
  const finishedOneShot = useRef<number | null>(null);
  const bodyMotion = useRef({ speed: 0, yaw: null as number | null, lift: 0 });
  const shownVariants = useRef({ posture: null as string | null, fidget: null as string | null });
  const playingWaveRef = useRef<THREE.AnimationAction | null>(null);

  const ownedMaterials = useRef<THREE.Material[]>([]);
  const idleMotion = useRef<MotionState>({ moving: false, speed: 0 });
  const activeMotion = motion ?? idleMotion;
  const decision = useRef<CharacterClipDecision>({ clip: 'Idle', runHold: 0 });
  const currentClip = useRef<CharacterClipRole>('Idle');
  const wavePlayback = useRef<WavePlaybackState>({ active: false, elapsed: 0 });
  const waveActionRef = useRef<THREE.AnimationAction | null>(null);
  const waveArbitration = useRef<WaveArbitrationState>(IDLE_WAVE_ARBITRATION);
  const waveStartAgeMs = useRef<number | null>(null);
  const seatedMeasureClock = useRef(0);
  const actionPlayback = useRef<ActionOverlayPlayback>({ active: false, clip: null });
  const overlayDebug = useRef<ActionOverlayDebug | null>(null);
  const emoteCapable = emote !== undefined;
  const actionCapable = action !== undefined;

  const startWave = useCallback(() => {
    const variant = picker('wave', Date.now() / 1000).variant.clip;
    const action = (variant ? actions[variant] : undefined) ?? waveActionRef.current;
    if (!action) return;
    playingWaveRef.current = action;

    const role = resolveAvailableClip(decision.current.clip, available);
    const base = actions[currentClip.current] ?? actions[role] ?? actions.Idle;
    action.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).play();
    if (base) action.crossFadeFrom(base, CHARACTER_CROSSFADE_SECONDS, false);
    wavePlayback.current = { active: true, elapsed: 0 };
  }, [actions, available, picker]);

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

    playingWaveRef.current?.stop();
    wavePlayback.current = { active: false, elapsed: 0 };
  }, [actions, available]);

  useEffect(() => {
    if (!import.meta.env.DEV || !debugLocal) return;
    const debug = {
      isActive: () => wavePlayback.current.active,
      actionRunning: () => playingWaveRef.current?.isRunning() ?? false,
    };
    (window as unknown as { __simsisWaveDebug?: typeof debug }).__simsisWaveDebug = debug;
    return () => {
      delete (window as unknown as { __simsisWaveDebug?: typeof debug }).__simsisWaveDebug;
    };
  }, [debugLocal]);

  useLayoutEffect(() => {
    disposeCharacterMaterials(ownedMaterials.current);
    ownedMaterials.current = applyCharacterTint(
      scene,
      appearance,
      originals,
      readBodyTextures(appearance),
    );
    configureCharacterMeshes(scene);

    return () => {
      disposeCharacterMaterials(ownedMaterials.current);
      ownedMaterials.current = [];
    };
    // `look` changes when its textures arrive.
  }, [appearance, look, originals, scene]);

  // Cosmetic layer on the tint. Declared after the tint effect so it runs after
  // it in the same commit; its cleanup restores the materials the tint assigned.
  const meshesVersion = useAccessoryMeshes(useMemo(() => wornMeshPaths(equipment), [equipment]));
  useLayoutEffect(() => {
    const handle = applyCosmetics(scene, equipment, {
      originals,
      frames: attachmentFrames,
      fitScale: fit.scale,
      castShadow: accessoriesCastShadow,
      appearance,
      materialQuality: graphicsConfig.materialQuality,
      detail: graphicsConfig.detail,
      wardrobe: true,
    });
    return () => handle.restore();
  }, [
    accessoriesCastShadow,
    appearance,
    attachmentFrames,
    equipment,
    graphicsConfig.detail,
    graphicsConfig.materialQuality,
    fit.scale,
    meshesVersion,
    originals,
    scene,
  ]);

  // TASK-059 garments, hair cards and secondary motion. After the tint (the
  // skin fill copies the tinted body) and before the warm compile, which
  // restarts when the wardrobe structure changes.
  const wardrobe = useCharacterWardrobe({
    scene,
    look,
    frames: attachmentFrames,
    fitScale: fit.scale,
    castShadow: accessoriesCastShadow,
  });

  // Link the body, hair and cosmetic programs off the main thread before the
  // first draw; declared after the tint and cosmetic effects so the final
  // materials are the ones compiled (TASK-049).
  useWarmCompile(scene, wardrobe.structure);

  // The cup or food in the right hand. It rides the wrist bone, so it follows walking, sitting,
  // waving and the hand-to-mouth gesture.
  const heldKind = heldItem?.kind ?? null;
  const heldId = heldItem?.itemId ?? null;
  useLayoutEffect(() => {
    const frame = attachmentFrames.hand;
    if (!heldKind || !heldId || !frame) return;
    const drink = buildHeldItem(heldKind, heldId);
    if (!drink) return;
    const anchor = new THREE.Group();
    anchor.name = 'held-drink-anchor';
    // Cancel the bone's rest rotation and scale so the cup is built in body metres.
    anchor.quaternion.copy(frame.restQuaternion).invert();
    anchor.scale.setScalar(1 / (frame.restScale * fit.scale));
    anchor.position.set(0, 0, 0);
    drink.position.set(0, -0.03, 0.06);
    anchor.add(drink);
    frame.bone.add(anchor);
    return () => {
      frame.bone.remove(anchor);
    };
  }, [attachmentFrames, fit.scale, heldId, heldKind]);

  // TASK-055 poses: the lying transform and the hand-to-mouth fallback gesture.
  const poseGroupRef = useRef<THREE.Group>(null);
  const poseState = useRef<CharacterPoseState>({ lying: 0, inset: 0, clipDriven: false });
  const armChain = useMemo(() => findRightArmChain(scene), [scene]);
  const gesture = useRef<{
    revision: number;
    startedAt: number;
    durationMs: number;
    /** Licensed clips that replace the procedural gesture while they play. */
    clips: readonly string[];
  }>({
    revision: -1,
    startedAt: 0,
    durationMs: 0,
    clips: [],
  });

  useEffect(() => {
    const idle = actions.Idle;
    idle?.reset().play();
    currentClip.current = 'Idle';
    decision.current = { clip: 'Idle', runHold: 0 };
    if (!animated) {
      // A still idle frame reads as a natural pose, unlike the bind pose.
      mixer.setTime(0.45);
    }

    return () => {
      mixer.stopAllAction();
    };
  }, [actions, animated, mixer]);

  useFrame((_, delta) => {
    if (!animated) return;
    const safeDelta = Math.min(delta, 0.05);
    const moving = activeMotion.current.moving;

    // Wave arbitration runs every frame, including while the full subtree is
    // inactive, so a stale revision is consumed and cannot replay on LOD return.
    if (emoteCapable) {
      const arbitrated = arbitrateWave(waveArbitration.current, {
        incoming: emote ? { revision: emote.revision, receivedAt: emote.receivedAt } : null,
        now: Date.now(),
        overlayActive: actionPlayback.current.active,
        actionReady: waveActionRef.current !== null,
        activeLod: active,
        moving,
      });
      waveArbitration.current = arbitrated.state;
      if (arbitrated.start) {
        waveStartAgeMs.current = emote ? Date.now() - emote.receivedAt : null;
        startWave();
      }
    }

    if (!active) return;

    decision.current = selectCharacterClip(activeMotion.current, decision.current, safeDelta);

    // The object/talk overlay always owns the body; stop any in-flight Wave.
    if (actionPlayback.current.active) cancelWaveForAction();

    // Handle Wave playback advancement
    if (wavePlayback.current.active) {
      const waveAction = playingWaveRef.current;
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
    const speed = moving ? (activeMotion.current.speed ?? PLAYER_SPEED) : 0;
    const now = Date.now() / 1000;
    if (!wavePlayback.current.active && !actionPlayback.current.active) {
      let requested = resolveAvailableClip(decision.current.clip, available);
      if (requested === 'Idle') {
        const hit = picker('idle', now);
        const { clip, oneShot } = hit.variant;
        const action = clip ? actions[clip] : undefined;
        if (clip && action && !(oneShot && finishedOneShot.current === hit.slot)) {
          requested = clip;
          if (
            oneShot &&
            currentClip.current === clip &&
            action.time >= action.getClip().duration - CHARACTER_CROSSFADE_SECONDS
          ) {
            finishedOneShot.current = hit.slot;
            requested = 'Idle';
          }
        }
      }
      const nextAction = actions[requested];
      const currentAction = actions[currentClip.current];

      if (nextAction && nextAction !== currentAction) {
        const gaitSwitch =
          (requested === 'Walk' && currentClip.current === 'Run') ||
          (requested === 'Run' && currentClip.current === 'Walk');
        nextAction.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).play();
        if (currentAction) {
          // Keep the step phase so the feet do not jump between walk and run.
          if (gaitSwitch) {
            mixer.clipAction(nextAction.getClip()).time = stepPhaseTime(
              currentAction.time,
              currentAction.getClip().duration,
              nextAction.getClip().duration,
            );
          }
          nextAction.crossFadeFrom(currentAction, CHARACTER_CROSSFADE_SECONDS, false);
        }
        currentClip.current = requested;
      }
      if (nextAction && (requested === 'Walk' || requested === 'Run')) {
        nextAction.setEffectiveTimeScale(gaitTimeScale(requested, speed));
      }
    }

    // Movement cancels an active wave immediately
    if (moving && wavePlayback.current.active) {
      wavePlayback.current = { active: false, elapsed: 0 };
    }

    // Posture offsets come off before the mixer writes the clip pose again.
    poseLayer.restore();
    mixer.update(safeDelta);

    const overlayClip = actionPlayback.current.active ? actionPlayback.current.clip : null;
    let posture: VariantHit | null = null;
    let fidget: VariantHit | null = null;
    let blend = POSE_RELEASE_SECONDS;
    if (overlayClip === 'Sleeping' && poseState.current.clipDriven) {
      posture = picker('sleeping', now);
      blend = VARIANT_SETS.sleeping.blendSeconds;
    } else if (overlayClip !== null && SEATED_CLIPS.has(overlayClip)) {
      posture = picker('sitting', now);
      blend = VARIANT_SETS.sitting.blendSeconds;
      if (overlayClip === 'Sitting') fidget = picker('sittingGesture', now);
    } else if (overlayClip === null && !moving && !wavePlayback.current.active) {
      posture = picker('idle', now);
      blend = VARIANT_SETS.idle.blendSeconds;
    }
    poseLayer.apply(posture?.variant.bones, fidget?.variant.bones, blend, safeDelta);
    shownVariants.current.posture = posture?.variant.id ?? null;
    shownVariants.current.fidget = fidget?.variant.id ?? null;

    // Lean with acceleration and into turns, and lift the thicker lying poses.
    const body = bodyGroupRef.current;
    if (body) {
      const state = bodyMotion.current;
      const acceleration = safeDelta > 0 ? (speed - state.speed) / safeDelta : 0;
      // The outer group's matrix is one frame old, which is enough for a lean.
      const world = poseGroupRef.current?.parent?.matrixWorld.elements;
      const yaw = world ? Math.atan2(world[8]!, world[10]!) : 0;
      const turn =
        state.yaw === null || safeDelta <= 0
          ? 0
          : Math.atan2(Math.sin(yaw - state.yaw), Math.cos(yaw - state.yaw)) / safeDelta;
      state.speed = speed;
      state.yaw = yaw;
      const ease = Math.min(1, safeDelta * 8);
      body.rotation.x += (leanPitch(acceleration) - body.rotation.x) * ease;
      body.rotation.z += (leanRoll(turn, speed) - body.rotation.z) * ease;
      state.lift += ((posture?.variant.lift ?? 0) - state.lift) * Math.min(1, safeDelta * 2);
      body.position.y = state.lift / (scale > 0 ? scale : 1);
    }

    // Layered after the mixer so the clip pose is the base (TASK-055).
    const poseGroup = poseGroupRef.current;
    if (poseGroup) {
      const pose = poseState.current;
      const unit = scale !== undefined && scale > 0 ? scale : 1;
      applyLyingTransform(
        poseGroup,
        pose.lying,
        (hipWorldY ?? 0) / unit,
        pose.inset / unit,
        pose.clipDriven ? 'yaw' : 'tilt',
      );
    }
    if (action && action.phase === 'overlay' && action.revision !== gesture.current.revision) {
      const overlay = getOverlayExecution(action.actionId);
      gesture.current = {
        revision: action.revision,
        startedAt: action.receivedAt,
        durationMs: overlay?.gesture === 'handToMouth' ? (overlay.durationSeconds ?? 0) * 1000 : 0,
        clips: [overlay?.idleClip, overlay?.occupiedClip].filter(
          (clip): clip is NonNullable<typeof clip> => clip !== undefined,
        ),
      };
    }
    // The procedural gesture is only the fallback: it never bends the arm over a licensed clip.
    const clipPlaying =
      actionPlayback.current.clip !== null &&
      gesture.current.clips.some((clip) => clip === actionPlayback.current.clip);
    if (
      armChain &&
      gesture.current.durationMs > 0 &&
      poseState.current.lying <= 0 &&
      !clipPlaying
    ) {
      const weight = handToMouthWeight(
        Date.now() - gesture.current.startedAt,
        gesture.current.durationMs,
      );
      if (weight > 0) applyHandToMouth(scene, armChain, weight);
      else if (Date.now() - gesture.current.startedAt >= gesture.current.durationMs) {
        gesture.current = { ...gesture.current, durationMs: 0 };
      }
    }
  });

  // Springs and cloth read the pose the animation callback above just wrote.
  const motionAnchor = useMemo(() => ({ current: scene }), [scene]);
  useWardrobeMotion(wardrobe.wardrobeRef, motionAnchor, debugLocal, active);

  // DEV-only seated leg-reach measurement. It samples the live sitting pose so
  // the evidence reports the actual hip → foot XZ reach used by the blocker.
  useFrame((_, delta) => {
    if (!import.meta.env.DEV || !seated || typeof window === 'undefined') return;
    seatedMeasureClock.current += Math.min(delta, 0.05);
    if (seatedMeasureClock.current < 0.5) return;
    seatedMeasureClock.current = 0;
    scene.updateMatrixWorld(true);
    const hips: THREE.Object3D[] = [];
    const feet: THREE.Object3D[] = [];
    scene.traverse((object) => {
      if (/Hips$/i.test(object.name)) hips.push(object);
      if (/Foot$|Toe_End$/.test(object.name)) feet.push(object);
    });
    const hip = hips[0];
    if (!hip) return;
    const hipPoint = new THREE.Vector3();
    hip.getWorldPosition(hipPoint);
    const reaches = feet.map((foot) => {
      const footPoint = new THREE.Vector3();
      foot.getWorldPosition(footPoint);
      return Math.hypot(footPoint.x - hipPoint.x, footPoint.z - hipPoint.z);
    });
    (
      window as unknown as {
        __simsisSeatedMetrics?: { reach: number; feet: number[] };
      }
    ).__simsisSeatedMetrics = {
      reach: Math.max(0, ...reaches),
      feet: reaches,
    };
  });

  // Register a keyed DEV snapshot on demand. The getter reads refs/mixers; it
  // never publishes state to React.
  useEffect(() => {
    if (!import.meta.env.DEV || !debugKey) return;
    const getter: CharacterDebugGetter = () => {
      const actionDebug = overlayDebug.current;
      return {
        key: debugKey,
        lod,
        emoteCapable,
        state: actionDebug?.state ?? 'none',
        clip: actionDebug?.clip ?? null,
        baseClip: currentClip.current,
        posture: shownVariants.current.posture,
        fidget: shownVariants.current.fidget,
        leanPitch: bodyGroupRef.current?.rotation.x ?? 0,
        actionRunning: actionDebug?.running ?? false,
        actionWeight: actionDebug?.weight ?? 0,
        actionRevision: actionDebug?.actionRevision ?? 0,
        waveRunning: playingWaveRef.current?.isRunning() ?? false,
        waveWeight: playingWaveRef.current?.getEffectiveWeight() ?? 0,
        waveReady: waveActionRef.current !== null,
        wavePlaybackActive: wavePlayback.current.active,
        waveElapsed: wavePlayback.current.elapsed,
        visibility: typeof document !== 'undefined' ? document.visibilityState : 'unknown',
        waveRevision: waveArbitration.current.lastRevision,
        pendingWaveRevision: waveArbitration.current.pendingRevision,
        waveStartAgeMs: waveStartAgeMs.current,
        transition: actionDebug?.transition ?? null,
        position: getPosition?.() ?? null,
        moving: activeMotion.current.moving,
        visualOffsetY: actionDebug?.visualOffsetY ?? 0,
        maxTransitionStep: actionDebug?.maxTransitionStep ?? 0,
      };
    };
    return registerCharacterDebug(debugKey, getter);
  }, [activeMotion, debugKey, emoteCapable, getPosition, lod]);

  // DEV-only body measurement. The collider constants in `game-config` are
  // derived from these Box3 extents; the probe records them for both presets.
  useEffect(() => {
    if (!import.meta.env.DEV || typeof window === 'undefined') return;
    const registry =
      (
        window as unknown as {
          __simsisBodyMetrics?: Record<string, typeof bodyMetrics>;
        }
      ).__simsisBodyMetrics ?? {};
    registry[appearance.characterModel] = bodyMetrics;
    (
      window as unknown as {
        __simsisBodyMetrics?: Record<string, typeof bodyMetrics>;
      }
    ).__simsisBodyMetrics = registry;
  }, [appearance.characterModel, bodyMetrics]);

  return (
    <group scale={scale}>
      {awaitingLook ? <AvatarModel appearance={appearance} motion={motion} scale={1} /> : null}
      <group ref={poseGroupRef} visible={!awaitingLook}>
        <group ref={bodyGroupRef}>
          <group position={[0, fit.offsetY, 0]}>
            <group scale={fit.scale}>
              <primitive object={scene} />
            </group>
          </group>
        </group>
      </group>
      {IDLE_VARIANT_ROLES.map((role) => (
        <VariantClip
          key={role}
          path={paths.variantClips[role]}
          role={role}
          mixer={mixer}
          boneNames={boneNames}
          registryRef={actionsRef}
          restPose={clips.Idle}
        />
      ))}
      {emoteCapable ? (
        <VariantClip
          path={paths.variantClips.WaveGreeting}
          role="WaveGreeting"
          mixer={mixer}
          boneNames={boneNames}
          registryRef={actionsRef}
          restPose={clips.Idle}
        />
      ) : null}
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
            waveActionRef={waveActionRef}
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
          seatedActionId={seatedActionId}
          active={active}
          onActionStart={cancelWaveForAction}
          motionRef={activeMotion}
          decisionRef={decision}
          available={available}
          actions={actions}
          currentClipRef={currentClip}
          playbackRef={actionPlayback}
          onActionFrame={onActionFrame}
          seatedOffsetFor={seatedOffsetFor}
          debugLocal={debugLocal}
          debugRef={overlayDebug}
          idleClip={clips.Idle}
          poseRef={poseState}
          picker={picker}
        />
      ) : null}
    </group>
  );
}

/** One variant clip behind its own boundary: a missing file only removes that variant. */
function VariantClip({
  path,
  ...props
}: Omit<Parameters<typeof ActionClipLoader>[0], 'path'> & { path: string | undefined }) {
  if (!path) return null;
  return (
    <AssetBoundary resetKey={path} loadingFallback={null} errorFallback={null}>
      <ActionClipLoader path={path} {...props} />
    </AssetBoundary>
  );
}

interface WaveOverlayProps {
  paths: CharacterModelAssets;
  boneNames: ReadonlySet<string>;
  mixer: THREE.AnimationMixer;
  waveActionRef: React.MutableRefObject<THREE.AnimationAction | null>;
}

/**
 * Loads wave.glb in a nested boundary and prepares the Wave clip. Only mounts
 * for emote-capable characters (local/remote, not NPCs). A missing or corrupt
 * wave.glb disables only the Wave action without affecting base rendering.
 */
function WaveOverlay({ paths, boneNames, mixer, waveActionRef }: WaveOverlayProps) {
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

  return null;
}

function CharacterSilhouette({
  appearance,
  equipment,
  scale = 1,
}: {
  appearance: AvatarAppearance;
  equipment: Equipment;
  scale?: number;
}) {
  const colors = useMemo(() => {
    const base = resolveCharacterTint(appearance);
    const worn = resolveCosmeticColors(appearance, equipment);
    return {
      ...base,
      hair: worn.hair,
      top: worn.top ?? base.top,
      bottom: worn.bottom ?? base.bottom,
      shoes: worn.shoes ?? base.shoes,
    };
  }, [appearance, equipment]);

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
 * Rigged character runtime (MakeHuman man and woman) with a procedural fallback at every level.
 *
 * The full GLB subtree stays mounted while the character is low or hidden so
 * returning does not reload it. At low LOD it is invisible in favor of a cheap
 * palette silhouette; at hidden LOD both are invisible (the caller also hides
 * tags and bubbles). The local player always passes `lod="full"`.
 */
export function CharacterModel({
  appearance,
  equipment = EMPTY_EQUIPMENT,
  motion,
  scale = 1,
  lod = 'full',
  animated = true,
  emote,
  action,
  seated = false,
  seatedActionId,
  onActionFrame,
  debugLocal = false,
  debugKey,
  variantSeed,
  getPosition,
  heldItem = null,
  fitted,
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
            equipment={equipment}
            motion={motion}
            scale={scale}
            active={lod === 'full'}
            lod={lod}
            animated={animated}
            paths={paths}
            emote={emote}
            action={action}
            seated={seated}
            seatedActionId={seatedActionId}
            onActionFrame={onActionFrame}
            debugLocal={debugLocal}
            debugKey={debugKey}
            variantSeed={variantSeed ?? debugKey ?? appearance.characterModel}
            getPosition={getPosition}
            heldItem={heldItem}
            fitted={fitted}
          />
        </AssetBoundary>
      </group>
      {lod === 'low' ? (
        <CharacterSilhouette appearance={appearance} equipment={equipment} scale={scale} />
      ) : null}
    </>
  );
}
