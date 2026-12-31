import {
  EMPTY_EQUIPMENT,
  SKIN_TONES,
  VARIANT_SETS,
  WALK_SPEED,
  paletteColor,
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
import type { PlayerMealState } from '../../state/useRoomStore';
import { getGraphicsConfig } from '../settings/GraphicsConfig';
import { useAccessoryMeshes } from '../cosmetics/accessoryMeshes';
import { applyCosmetics, captureAttachmentFrames } from '../cosmetics/applyCosmetics';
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
import {
  useAwaitingFirstLook,
  useCharacterLook,
  type CharacterLook,
} from '../makehuman/useCharacterLook';
import { PYJAMA_COLOR, bodySex } from '../makehuman/wornCatalog';
import { getWorn } from '../makehuman/wornLoader';
import { PYJAMA_LOOKS, bareParts, resolveWornLooks, type WornLook } from '../makehuman/wornLooks';
import {
  useCharacterWardrobe,
  useWardrobeMotion,
  type BodyRest,
} from '../wardrobe/useCharacterWardrobe';
import {
  ActionClipLoader,
  CharacterActionOverlay,
  type ActionOverlayDebug,
  type CharacterActionFrame,
  type CharacterPoseState,
} from './CharacterActionOverlay';
import { createArmRig } from './armRig';
import { createMealLayer } from './mealLayer';
import { applyLyingTransform } from './proceduralPose';
import {
  CHARACTER_CROSSFADE_SECONDS,
  IDLE_WAVE_ARBITRATION,
  RUN_ANIMATION_SPEED,
  advanceWavePlayback,
  arbitrateWave,
  collectCharacterBoneNames,
  getPreparedCharacterClips,
  prepareCharacterClip,
  type ActionOverlayPlayback,
  type CharacterActionTrigger,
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
import { leanPitch, leanRoll } from './locomotion';
import { createCharacterMotion } from './motion/characterMotion';
import type { GaitMode } from './motion/gaitController';
import { bodyStance, isLyingDownOrUp } from './motion/stance';
import type { Ground } from './motion/footPlanting';
import { createCharacterFace } from './face/characterFace';
import { mouthfulOf } from './face/expressionOf';
import { useReducedMotion } from '../../boot/useReducedMotion';
import { createLyingLayer } from './lyingLayer';
import { createWorkLayer, type WorkPose } from './workLayer';
import { Veil } from './modesty/Veil';
import { capsulePicture, type CapsuleBand } from './modesty/veilPicture';
import { undressOf, veiledZones, withoutBare, type Modesty } from './modesty/modesty';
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
  /** Café item in the hands or on the table: only the item, never the receipt. */
  heldItemId?: string | null;
  /** The confirmed meal that is being eaten, if any. */
  meal?: PlayerMealState | null;
  /** What the hands work on (TASK-082), written again each frame by the owner. */
  work?: MutableRefObject<WorkPose | null>;
  /** What is off (TASK-091), which the veil covers where it has to. Nothing when it is left out. */
  modesty?: Modesty;
  /** Dev gallery only: fitted items to show instead of the equipped ones. */
  fitted?: readonly WornLook[];
  /** Floor that is not flat, for the feet. No map of the game has one yet. */
  ground?: Ground;
}

/** Every preset is fitted to the same world height regardless of source units. */
const CHARACTER_TARGET_HEIGHT = 1.75;

const IDLE_VARIANT_ROLES = [
  'IdleArmsFolded',
  'IdleHandOnHip',
  'IdleShift',
  'IdleLook',
  'IdleSigh',
] as const;
/** Clips that only characters who can wave need. */
const WAVE_VARIANT_ROLES = ['WaveGreeting', 'Acknowledge'] as const;

/** Clip roles during which the seated posture offsets stay on. */
const SEATED_CLIPS: ReadonlySet<string> = new Set<CharacterClipRole>([
  'Sitting',
  'SittingTalking',
  'SittingChat',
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
  /** Idle-variant role on the mixer, or the gait, when no overlay owns the body. */
  readonly baseClip: CharacterClipRole;
  /** What the gait controller is doing (TASK-089). */
  readonly gait: GaitMode;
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
  heldItemId?: string | null;
  meal?: PlayerMealState | null;
  work?: MutableRefObject<WorkPose | null>;
  modesty?: Modesty;
  fitted?: readonly WornLook[];
  ground?: Ground;
}

const hasPyjama = (modesty: Modesty | undefined): boolean => Boolean(modesty?.pyjama);

const ownsFeet = (pose: WorkPose | null | undefined): boolean =>
  Boolean(pose?.feet || pose?.sit || pose?.feetTogether || pose?.lying);

interface VeilInput {
  /** The file of the body. */
  readonly source: THREE.Object3D;
  readonly scene: THREE.Object3D;
  readonly look: CharacterLook;
  readonly modesty: Modesty | undefined;
}

/**
 * The veil of a character while there is something to undress for (TASK-094). It changes with the
 * clothes.
 */
function useVeil({ source, scene, look, modesty }: VeilInput): void {
  const { characterModel, skinTone } = look.appearance;
  const isNeeded = modesty !== undefined;
  const veil = useRef<Veil | null>(null);
  useLayoutEffect(() => {
    if (!isNeeded) return;
    const made = new Veil(source, scene, paletteColor(SKIN_TONES, skinTone));
    veil.current = made;
    return () => {
      veil.current = null;
      made.dispose();
    };
  }, [isNeeded, scene, skinTone, source]);
  useLayoutEffect(() => {
    if (!modesty) return;
    const sex = bodySex(characterModel);
    const isLoaded = ({ asset }: WornLook) => getWorn(asset, sex) !== null;
    const bare = bareParts(look.fitted, modesty, isLoaded);
    veil.current?.show(veiledZones(bare, modesty.isFlyOpen, sex));
    // A new veil shows nothing yet.
  }, [characterModel, look, modesty, scene, skinTone, source]);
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
  heldItemId = null,
  meal = null,
  work,
  modesty,
  fitted,
  ground,
}: CharacterModelContentProps) {
  const characterGltf = useAssetGLTF(paths.character);
  const idleGltf = useAssetGLTF(paths.idle);
  const locomotionGltf = useAssetGLTF(paths.locomotion);
  const clipCacheKey = [paths.character, paths.idle, paths.locomotion].join('|');

  const scene = useClonedAssetScene(characterGltf.scene);
  // TASK-062: the body file has no textures and the clothes are separate files.
  const look = useCharacterLook(
    wantedAppearance,
    wantedEquipment,
    debugLocal,
    fitted,
    hasPyjama(modesty),
  );
  const { appearance } = look;
  const undress = undressOf(modesty);
  const equipment = useMemo(
    () => withoutBare(look.equipment, undress.bare),
    [look.equipment, undress],
  );
  useVeil({ source: characterGltf.scene, scene, look, modesty });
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

  // The source scene is never animated, so its hips are where they rest.
  const hipsRest = useMemo(
    () => characterGltf.scene.getObjectByName('mixamorigHips')?.position,
    [characterGltf.scene],
  );
  const clips = useMemo(
    () =>
      getPreparedCharacterClips(
        clipCacheKey,
        { idle: idleGltf.animations, locomotion: locomotionGltf.animations },
        boneNames,
        hipsRest,
      ),
    [boneNames, clipCacheKey, hipsRest, idleGltf.animations, locomotionGltf.animations],
  );

  const mixer = useMemo(() => new THREE.AnimationMixer(scene), [scene]);
  const actions = useMemo(() => {
    const map: Partial<Record<CharacterClipRole, THREE.AnimationAction>> = {
      Idle: mixer.clipAction(clips.Idle),
    };
    return map;
  }, [clips, mixer]);
  // Variant clips are added to the same map as they load.
  const actionsRef = useMemo(() => ({ current: actions }), [actions]);

  // TASK-057: deterministic variants, posture offsets and body lean.
  const picker = useMemo(() => createVariantPicker(variantSeed), [variantSeed]);
  const poseLayer = useMemo(() => createPoseLayer(scene), [scene]);
  const armRig = useMemo(() => createArmRig(scene), [scene]);
  const bodyMotionLayer = useMemo(
    () =>
      createCharacterMotion({
        scene,
        mixer,
        clips: clips.locomotion,
        seed: variantSeed,
        hipHeight: (hipWorldY ?? 0.9) / (scale > 0 ? scale : 1),
        soleOffset: fit.offsetY,
        ground,
      }),
    [clips, fit, ground, hipWorldY, mixer, scale, scene, variantSeed],
  );
  const face = useMemo(() => createCharacterFace(scene, variantSeed), [scene, variantSeed]);
  const calm = useReducedMotion();
  const mealLayer = useMemo(() => armRig && createMealLayer(scene, armRig), [scene, armRig]);
  const lyingLayer = useMemo(() => armRig && createLyingLayer(scene, armRig), [scene, armRig]);
  const works = work !== undefined;
  const workLayer = useMemo(
    () =>
      works && armRig
        ? createWorkLayer(scene, armRig, hipWorldY === null ? undefined : hipWorldY)
        : null,
    [works, scene, armRig, hipWorldY],
  );
  useEffect(() => mealLayer?.attach(), [mealLayer]);
  /** Carrying or eating: posture variants would fight the hands or turn the face away. */
  const handsBusy = useRef(false);
  const bodyGroupRef = useRef<THREE.Group>(null);
  const finishedOneShot = useRef<number | null>(null);
  const bodyMotion = useRef({ speed: 0, yaw: null as number | null, lift: 0 });
  const shownVariants = useRef({ posture: null as string | null, fidget: null as string | null });
  const playingWaveRef = useRef<THREE.AnimationAction | null>(null);

  const ownedMaterials = useRef<THREE.Material[]>([]);
  const idleMotion = useRef<MotionState>({ moving: false, speed: 0 });
  const activeMotion = motion ?? idleMotion;
  const currentClip = useRef<CharacterClipRole>('Idle');
  const wavePlayback = useRef<WavePlaybackState>({ active: false, elapsed: 0 });
  const waveActionRef = useRef<THREE.AnimationAction | null>(null);
  const waveArbitration = useRef<WaveArbitrationState>(IDLE_WAVE_ARBITRATION);
  const waveStartAgeMs = useRef<number | null>(null);
  const seatedMeasureClock = useRef(0);
  const bodyRest = useRef<BodyRest>({ support: 'feet', ground: 0, isTurning: false });
  const actionPlayback = useRef<ActionOverlayPlayback>({ active: false, clip: null });
  const overlayDebug = useRef<ActionOverlayDebug | null>(null);
  const emoteCapable = emote !== undefined;
  const actionCapable = action !== undefined;

  const startWave = useCallback(() => {
    const variant = picker('wave', Date.now() / 1000).variant.clip;
    const action = (variant ? actions[variant] : undefined) ?? waveActionRef.current;
    if (!action) return;
    playingWaveRef.current = action;

    if (bodyMotionLayer.walking) {
      bodyMotionLayer.release(actions.Idle);
      currentClip.current = 'Idle';
    }
    const base = actions[currentClip.current] ?? actions.Idle;
    action.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).play();
    if (base) action.crossFadeFrom(base, CHARACTER_CROSSFADE_SECONDS, false);
    wavePlayback.current = { active: true, elapsed: 0 };
  }, [actions, bodyMotionLayer, picker]);

  /**
   * Stops an in-flight Wave or the steps when the sit/stand/talk overlay takes over. The
   * idle action is reset so the action overlay has a clean base to
   * crossfade from; the already-consumed emote revision is not replayed.
   */
  const cancelWaveForAction = useCallback(() => {
    if (bodyMotionLayer.walking) {
      bodyMotionLayer.release(actions.Idle);
      currentClip.current = 'Idle';
    }
    if (!wavePlayback.current.active) return;

    actions.Idle?.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).play();
    currentClip.current = 'Idle';

    playingWaveRef.current?.stop();
    wavePlayback.current = { active: false, elapsed: 0 };
  }, [actions, bodyMotionLayer]);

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
    isLocal: debugLocal,
    undress,
  });

  // Link the body, hair and cosmetic programs off the main thread before the
  // first draw; declared after the tint and cosmetic effects so the final
  // materials are the ones compiled (TASK-049).
  useWarmCompile(scene, wardrobe.structure);

  // TASK-055: the lying transform.
  const poseGroupRef = useRef<THREE.Group>(null);
  const poseState = useRef<CharacterPoseState>({
    lying: 0,
    inset: 0,
    clipDriven: false,
    stage: 'none',
    stageSeconds: 0,
    spot: null,
  });

  useEffect(() => {
    // This runs again whenever the character is shown after loading something, and a character may
    // appear walking: Idle must not start over the steps.
    if (!bodyMotionLayer.walking) {
      actions.Idle?.reset().play();
      currentClip.current = 'Idle';
    }
    if (!animated) {
      // A still idle frame reads as a natural pose, unlike the bind pose.
      mixer.setTime(0.45);
    }

    return () => {
      mixer.stopAllAction();
    };
  }, [actions, animated, bodyMotionLayer, mixer]);

  const place = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera }, delta) => {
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
        // Wave finished or canceled — crossfade back to standing
        const idle = actions.Idle;
        if (idle && waveAction) {
          idle.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).play();
          idle.crossFadeFrom(waveAction, CHARACTER_CROSSFADE_SECONDS, false);
        }
        currentClip.current = 'Idle';
        // Keep the action ref so a later wave revision can reset and replay
        // it; only the WaveOverlay lifecycle owns clearing the ref.
        waveAction?.stop();
      }
    }

    // Locomotion transitions (only when no overlay owns the body)
    const speed = moving ? (activeMotion.current.speed ?? WALK_SPEED) : 0;
    const now = Date.now() / 1000;
    // Whoever moves the character has done it already (`MOVE_FIRST`), but nothing has been drawn yet.
    const placed = poseGroupRef.current?.parent;
    placed?.updateWorldMatrix(true, false);
    const world = placed?.matrixWorld.elements;
    const yaw = world ? Math.atan2(world[8]!, world[10]!) : 0;
    const free = !wavePlayback.current.active && !actionPlayback.current.active;
    const [x, z] = [world?.[12] ?? 0, world?.[14] ?? 0];
    if (!free) bodyMotionLayer.pause();
    const stopped = free && bodyMotionLayer.drive({ delta: safeDelta, speed, x, z, yaw });
    if (bodyMotionLayer.walking) {
      currentClip.current = speed > RUN_ANIMATION_SPEED ? 'Run' : 'Walk';
    } else if (stopped) {
      actions.Idle?.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).play();
      currentClip.current = 'Idle';
    } else if (free) {
      let requested: CharacterClipRole = 'Idle';
      // Who works with the hands stands plainly: no hand on the hip, no folded arms (TASK-087).
      if (!handsBusy.current && !work?.current) {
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
        nextAction.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).play();
        if (currentAction)
          nextAction.crossFadeFrom(currentAction, CHARACTER_CROSSFADE_SECONDS, false);
        currentClip.current = requested;
      }
    }

    // Movement cancels an active wave immediately
    if (moving && wavePlayback.current.active) {
      wavePlayback.current = { active: false, elapsed: 0 };
    }

    // The layers come off in the opposite order before the mixer writes the clip pose again
    // (`motion/characterMotion.ts` lists them).
    lyingLayer?.restore();
    mealLayer?.restore();
    workLayer?.restore();
    bodyMotionLayer.restorePlanting();
    poseLayer.restore();
    bodyMotionLayer.restoreBlend();
    mixer.update(safeDelta);
    bodyMotionLayer.blend(safeDelta);

    const overlayClip = actionPlayback.current.active ? actionPlayback.current.clip : null;
    let posture: VariantHit | null = null;
    let fidget: VariantHit | null = null;
    let blend = POSE_RELEASE_SECONDS;
    if (overlayClip === 'Sleeping' && poseState.current.clipDriven) {
      posture = picker('sleeping', now);
      blend = VARIANT_SETS.sleeping.blendSeconds;
    } else if (overlayClip !== null && SEATED_CLIPS.has(overlayClip)) {
      // Looking around or leaning back would pull the face away from the fork.
      if (!handsBusy.current) {
        posture = picker('sitting', now);
        blend = VARIANT_SETS.sitting.blendSeconds;
        if (overlayClip === 'Sitting') fidget = picker('sittingGesture', now);
      }
    } else if (
      overlayClip === null &&
      !bodyMotionLayer.walking &&
      !wavePlayback.current.active &&
      !handsBusy.current &&
      !work?.current
    ) {
      posture = picker('idle', now);
      blend = VARIANT_SETS.idle.blendSeconds;
    }
    poseLayer.apply(posture?.variant.bones, fidget?.variant.bones, blend, safeDelta);
    shownVariants.current.posture = posture?.variant.id ?? null;
    shownVariants.current.fidget = fidget?.variant.id ?? null;

    // Lean with acceleration and into turns, and lift the thicker lying poses.
    let lowered = 0;
    const body = bodyGroupRef.current;
    if (body) {
      const state = bodyMotion.current;
      const acceleration = safeDelta > 0 ? (speed - state.speed) / safeDelta : 0;
      const turn =
        state.yaw === null || safeDelta <= 0
          ? 0
          : Math.atan2(Math.sin(yaw - state.yaw), Math.cos(yaw - state.yaw)) / safeDelta;
      state.speed = speed;
      state.yaw = yaw;
      const ease = Math.min(1, safeDelta * 8);
      // The recorded starts and stops lean by themselves.
      const pitch = bodyMotionLayer.mode === 'move' ? leanPitch(acceleration) : 0;
      body.rotation.x += (pitch - body.rotation.x) * ease;
      body.rotation.y = bodyMotionLayer.bodyLag;
      body.rotation.z += (leanRoll(turn, speed) - body.rotation.z) * ease;
      state.lift += ((posture?.variant.lift ?? 0) - state.lift) * Math.min(1, safeDelta * 2);
      lowered = workLayer?.advance(work?.current ?? null, safeDelta) ?? 0;
      body.position.y = (state.lift - lowered) / (scale > 0 ? scale : 1);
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
    bodyMotionLayer.plant({
      delta: safeDelta,
      // Who puts the feet somewhere, or sits, does without the floor (TASK-091).
      stance: ownsFeet(work?.current) ? 'none' : bodyStance(overlayClip),
      lowered,
      enabled: graphicsSetting !== 'low' || debugLocal,
    });
    // TASK-070: last, so the hands reach the item from the final body pose.
    if (mealLayer) {
      const { stage, stageSeconds, spot, lying } = poseState.current;
      handsBusy.current = mealLayer.apply({
        itemId: heldItemId,
        meal: meal && { place: meal.place, elapsedMs: Date.now() - meal.startedAt },
        stage,
        stageSeconds,
        spot,
        hidden: lying > 0,
        waving: wavePlayback.current.active,
        castShadow: accessoriesCastShadow,
        delta: safeDelta,
      });
    }
    const anchor = poseGroup?.parent;
    if (anchor) workLayer?.apply(anchor);
    const lying = work?.current?.lying ?? null;
    lyingLayer?.apply(lying?.pose ?? null);
    bodyMotionLayer.finish();
    const stance = bodyStance(overlayClip);
    bodyRest.current.support =
      lying?.support ??
      (stance === 'seated' ? 'seat' : poseState.current.lying > 0 ? 'back' : 'feet');
    bodyRest.current.ground = ground?.height(x, z) ?? 0;
    bodyRest.current.isTurning = lying?.isTurning ?? isLyingDownOrUp(overlayClip);
    face?.update({
      delta: safeDelta,
      moment: {
        clip: overlayClip,
        variant: shownVariants.current.posture,
        waving: wavePlayback.current.active,
        working: Boolean(work?.current),
        asleep: lying?.isAsleep ?? false,
        speed,
      },
      mouthful: mouthfulOf(heldItemId, meal && { ...meal, elapsedMs: Date.now() - meal.startedAt }),
      calm,
      detail: graphicsConfig.detail,
      distance: camera.position.distanceTo(place.set(x, 1.5, z)),
    });
  });

  // Springs and cloth read the pose the animation callback above just wrote.
  const motionAnchor = useMemo(() => ({ current: scene }), [scene]);
  useWardrobeMotion(wardrobe.wardrobeRef, motionAnchor, debugLocal, active, bodyRest);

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
        gait: bodyMotionLayer.mode,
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
  }, [activeMotion, bodyMotionLayer, debugKey, emoteCapable, getPosition, lod]);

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
      {[...IDLE_VARIANT_ROLES, ...(emoteCapable ? WAVE_VARIANT_ROLES : [])].map((role) => (
        <VariantClip
          key={role}
          path={paths.variantClips[role]}
          role={role}
          mixer={mixer}
          boneNames={boneNames}
          registryRef={actionsRef}
          restPose={clips.Idle}
          hipsRest={hipsRest}
        />
      ))}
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
          actions={actions}
          currentClipRef={currentClip}
          playbackRef={actionPlayback}
          onActionFrame={onActionFrame}
          seatedOffsetFor={seatedOffsetFor}
          debugLocal={debugLocal}
          debugRef={overlayDebug}
          idleClip={clips.Idle}
          hipsRest={hipsRest}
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

/** Where the intimate zones are in the two capsules of the simple figure. */
const LEGS_PELVIS: CapsuleBand = [0.62, 1];
const TRUNK_PELVIS: CapsuleBand = [0, 0.36];
const TRUNK_CHEST: CapsuleBand = [0.52, 0.72];

/**
 * The colour of a garment, or skin where there is none, with the veil over `bands` of it
 * (TASK-094).
 */
function SilhouetteCloth({
  color,
  skin,
  bands,
}: {
  color: string;
  skin: string | null;
  bands: readonly CapsuleBand[];
}) {
  return skin ? (
    <meshStandardMaterial key="bare" color={skin} map={capsulePicture(bands)} roughness={0.9} />
  ) : (
    <meshStandardMaterial key="dressed" color={color} roughness={0.9} metalness={0} />
  );
}

function CharacterSilhouette({
  appearance,
  equipment,
  modesty,
  scale = 1,
}: {
  appearance: AvatarAppearance;
  equipment: Equipment;
  modesty: Modesty | undefined;
  scale?: number;
}) {
  const undress = undressOf(modesty);
  const { pyjama } = undress;
  const bare = useMemo(() => {
    const looks = [...resolveWornLooks(appearance, equipment), ...PYJAMA_LOOKS];
    return bareParts(looks, undress, () => true);
  }, [appearance, equipment, undress]);
  const isWoman = bodySex(appearance.characterModel) === 'female';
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
        <SilhouetteCloth
          color={pyjama?.has('bottom') ? PYJAMA_COLOR : colors.bottom}
          skin={bare.has('bottom') ? colors.skin : null}
          bands={[LEGS_PELVIS]}
        />
      </mesh>
      <mesh castShadow position={[0, 1.08, 0]}>
        <capsuleGeometry args={[0.26, 0.5, 3, 8]} />
        <SilhouetteCloth
          color={pyjama?.has('top') ? PYJAMA_COLOR : colors.top}
          skin={bare.has('top') ? colors.skin : null}
          bands={isWoman ? [TRUNK_PELVIS, TRUNK_CHEST] : [TRUNK_PELVIS]}
        />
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
  heldItemId = null,
  meal = null,
  work,
  modesty,
  fitted,
  ground,
}: CharacterModelProps) {
  const paths = CHARACTER_MODEL_ASSETS[appearance.characterModel];
  const resetKey = `${paths.character}|${paths.idle}|${paths.locomotion}`;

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
            heldItemId={heldItemId}
            meal={meal}
            work={work}
            modesty={modesty}
            fitted={fitted}
            ground={ground}
          />
        </AssetBoundary>
      </group>
      {lod === 'low' ? (
        <CharacterSilhouette
          appearance={appearance}
          equipment={equipment}
          modesty={modesty}
          scale={scale}
        />
      ) : null}
    </>
  );
}
