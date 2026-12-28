import {
  ACTION_CLIP_ROLES,
  LIE_DOWN_ENTER_PHASE,
  getMealSpot,
  WAKE_UP_EXIT_PHASE,
  type MealSpot,
  type ResolvedActionAnchor,
} from '@the-simsis/game-config';
import type { ActionId, Vec2 } from '@the-simsis/game-types';
import { useFrame } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef, type MutableRefObject } from 'react';
import * as THREE from 'three';
import { AssetBoundary } from '../loaders/AssetErrorBoundary';
import type { CharacterModelAssets } from '../loaders/assetManifest';
import { useAssetGLTF } from '../loaders/useAssetGLTF';
import { sampleActionTransition, type ActionTransitionCompletion } from '../transitions';
import {
  advanceActionMachine,
  actionClipForKind,
  createActionMachineState,
  type ActionMachineState,
  type ActionOverlayState,
} from './actionStateMachine';
import type { MotionState } from './Avatar';
import {
  CHARACTER_CROSSFADE_SECONDS,
  completeWithPose,
  findRoleClip,
  isOneShotActionClip,
  prepareCharacterClip,
  usedPart,
  type ActionOverlayPlayback,
  type CharacterActionTrigger,
  type CharacterClipRole,
  PROCEDURAL_SLEEP_ROLES,
} from './characterAnimation';
import type { DiningStage } from './mealLayer';
import { lyingProgress } from './proceduralPose';
import type { VariantPicker } from './variantLayer';
import { findInteractable } from '../world/activeWorld';

/** Live lying pose written by the overlay and applied by the model after the mixer update. */
export interface CharacterPoseState {
  /** 0 upright, 1 flat on the bed. */
  lying: number;
  /** Visual slide towards the anchor's local -Z while lying, in metres. */
  inset: number;
  /** True while a licensed clip lays the body down, so the model only turns (`yaw` mode). */
  clipDriven: boolean;
  /** TASK-070: progress of the dine action and the table setting it uses. */
  stage: DiningStage;
  stageSeconds: number;
  spot: MealSpot | null;
}

const TALK_VARIANT_ROLES = [
  'TalkingGesture',
  'TalkingNod',
  'TalkExplain',
  'TalkHappy',
  'TalkShrug',
  'TalkLaugh',
  'SittingChat',
] as const;

const PROCEDURAL_SLEEP_DURATION: Record<(typeof PROCEDURAL_SLEEP_ROLES)[number], number> = {
  LieDown: LIE_DOWN_ENTER_PHASE.sourceDurationSeconds,
  Sleeping: 0,
  WakeUp: WAKE_UP_EXIT_PHASE.sourceDurationSeconds,
};

interface ProceduralSleepClipsProps {
  idleClip: THREE.AnimationClip;
  mixer: THREE.AnimationMixer;
  licensed: Partial<Record<CharacterClipRole, string>>;
  registryRef: MutableRefObject<Partial<Record<CharacterClipRole, THREE.AnimationAction>>>;
}

/**
 * TASK-055 fallback sleep clips for a character without a licensed sleep path: the model's own
 * licensed Idle tracks under the sleep role names. LieDown/WakeUp last exactly their phase source duration so transition
 * timing is not rescaled; Sleeping loops the idle breathing. The lying transform does the rest.
 * A role with a real manifest path is skipped, so imported clips win automatically.
 */
function ProceduralSleepClips({
  idleClip,
  mixer,
  licensed,
  registryRef,
}: ProceduralSleepClipsProps) {
  useLayoutEffect(() => {
    const registry = registryRef.current;
    const created: [CharacterClipRole, THREE.AnimationAction][] = [];
    for (const role of PROCEDURAL_SLEEP_ROLES) {
      if (licensed[role] || registry[role]) continue;
      const duration = PROCEDURAL_SLEEP_DURATION[role] || idleClip.duration;
      const clip = new THREE.AnimationClip(role, duration, idleClip.tracks);
      const action = mixer.clipAction(clip);
      if (isOneShotActionClip(role)) {
        action.setLoop(THREE.LoopOnce, 1);
        action.clampWhenFinished = true;
      } else {
        action.setLoop(THREE.LoopRepeat, Infinity);
      }
      registry[role] = action;
      created.push([role, action]);
    }
    return () => {
      for (const [role, action] of created) {
        if (registry[role] === action) delete registry[role];
        action.stop();
        mixer.uncacheAction(action.getClip());
      }
    };
  }, [idleClip, licensed, mixer, registryRef]);
  return null;
}

interface ActionClipLoaderProps {
  path: string;
  role: CharacterClipRole;
  mixer: THREE.AnimationMixer;
  boneNames: ReadonlySet<string>;
  registryRef: MutableRefObject<Partial<Record<CharacterClipRole, THREE.AnimationAction>>>;
  /** Actions built from a licensed GLB, as opposed to the procedural sleep fallback. */
  licensedActions?: WeakSet<THREE.AnimationAction>;
  /** Fills the bones the clip has no track for; see `completeWithPose`. */
  restPose?: THREE.AnimationClip | null;
  /** Where the hips of this body rest, for the clips that sway them. */
  hipsRest?: THREE.Vector3;
}

export function ActionClipLoader({
  path,
  role,
  mixer,
  boneNames,
  registryRef,
  licensedActions,
  restPose,
  hipsRest,
}: ActionClipLoaderProps) {
  const gltf = useAssetGLTF(path);
  const action = useMemo(() => {
    const source = findRoleClip(gltf.animations, role);
    if (!source) return null;
    const prepared = prepareCharacterClip(source, role, boneNames, hipsRest);
    if (!prepared) return null;
    const clip = restPose ? completeWithPose(usedPart(prepared, role), restPose) : prepared;

    const next = mixer.clipAction(clip);
    if (isOneShotActionClip(role)) {
      next.setLoop(THREE.LoopOnce, 1);
      next.clampWhenFinished = true;
    } else {
      next.setLoop(THREE.LoopRepeat, Infinity);
    }
    return next;
  }, [boneNames, gltf.animations, hipsRest, mixer, restPose, role]);

  useLayoutEffect(() => {
    if (!action) return;
    const registry = registryRef.current;
    registry[role] = action;
    licensedActions?.add(action);
    return () => {
      if (registry[role] === action) delete registry[role];
      licensedActions?.delete(action);
    };
  }, [action, licensedActions, registryRef, role]);

  return null;
}

/** Standing and seated chat clips that a talk variant may swap between. */
const TALK_FAMILY: ReadonlySet<string> = new Set<CharacterClipRole>([
  'Talking',
  'SittingTalking',
  ...TALK_VARIANT_ROLES,
]);

export interface CharacterActionFrame {
  readonly state: ActionOverlayState;
  /** Sampled world position while a positional transition is active. */
  readonly position: Vec2 | null;
  readonly rotation: number | null;
  /** Visual-only vertical offset for the seated pose. */
  readonly visualOffsetY: number;
  /** Present on the frame a positional transition reaches its end. */
  readonly completed: ActionTransitionCompletion | null;
}

/** DEV-only snapshot read by the keyed character debug registry. */
export interface ActionOverlayDebug {
  readonly state: ActionOverlayState;
  readonly clip: string | null;
  readonly running: boolean;
  readonly weight: number;
  readonly actionRevision: number;
  readonly transition: {
    readonly actionId: ActionId;
    readonly phase: 'enter' | 'exit';
    readonly startPosition: Vec2;
    readonly endPosition: Vec2;
    readonly progress: number;
    readonly sourceTimeSeconds: number;
  } | null;
  readonly visualOffsetY: number;
  readonly maxTransitionStep: number;
}

export interface CharacterActionOverlayProps {
  paths: CharacterModelAssets;
  boneNames: ReadonlySet<string>;
  mixer: THREE.AnimationMixer;
  action: CharacterActionTrigger | null;
  seated: boolean;
  seatedActionId?: ActionId | null;
  active: boolean;
  motionRef: MutableRefObject<MotionState>;
  actions: Partial<Record<CharacterClipRole, THREE.AnimationAction>>;
  currentClipRef: MutableRefObject<CharacterClipRole>;
  playbackRef: MutableRefObject<ActionOverlayPlayback>;
  /** Stops any in-flight Wave before the action overlay takes the body. */
  onActionStart?: () => void;
  /** Receives sampled positions, the seated visual offset, and completion. */
  onActionFrame?: (frame: CharacterActionFrame) => void;
  /** Converts a world hip height into the negative seated Y offset. */
  seatedOffsetFor?: (targetHipY: number) => number;
  /** Registers the legacy dev-only debug hook for the local probe. */
  debugLocal?: boolean;
  /** Receives a DEV snapshot read on demand by the keyed registry. */
  debugRef?: MutableRefObject<ActionOverlayDebug | null>;
  /** Licensed Idle clip used as the procedural sleep source (TASK-055). */
  idleClip?: THREE.AnimationClip | null;
  /** Where the hips of this body rest, for the clips that sway them. */
  hipsRest?: THREE.Vector3;
  /** Receives the lying pose every frame. */
  poseRef?: MutableRefObject<CharacterPoseState>;
  /** Picks the talking variant of the moment. */
  picker?: VariantPicker;
}

/**
 * Anchored/Talk overlay. Each animation-only GLB loads inside its own error
 * boundary, so one missing clip only disables that action. The pure reducer in
 * `actionStateMachine.ts` owns the phase transitions; this component maps them
 * to mixer actions and samples the source-clip-aligned XZ/vertical windows on
 * the same animation clock.
 */
export function CharacterActionOverlay({
  paths,
  boneNames,
  mixer,
  action,
  seated,
  seatedActionId,
  active,
  motionRef,
  actions,
  currentClipRef,
  playbackRef,
  onActionStart,
  onActionFrame,
  seatedOffsetFor,
  debugLocal = false,
  debugRef,
  idleClip = null,
  hipsRest,
  poseRef,
  picker,
}: CharacterActionOverlayProps) {
  const registryRef = useRef<Partial<Record<CharacterClipRole, THREE.AnimationAction>>>({});
  const licensedActions = useMemo(() => new WeakSet<THREE.AnimationAction>(), []);
  const currentActionRef = useRef<THREE.AnimationAction | null>(null);
  const machineRef = useRef<ActionMachineState>(createActionMachineState(0));
  const clockRef = useRef(0);
  const lastAnchorRef = useRef<ResolvedActionAnchor | null>(null);
  const spotAnchorRef = useRef<ResolvedActionAnchor | null>(null);
  /** Enter clip held on its first frame during a lead-in. */
  const leadInActionRef = useRef<THREE.AnimationAction | null>(null);
  const stepRef = useRef<{ startedAt: number; previous: Vec2 | null; max: number }>({
    startedAt: -1,
    previous: null,
    max: 0,
  });

  useEffect(() => {
    if (!import.meta.env.DEV || !debugLocal) return;
    const debug = {
      getState: () => ({
        state: machineRef.current.state,
        clip: currentActionRef.current?.getClip().name ?? null,
        playbackActive: playbackRef.current.active,
        transition: machineRef.current.transition
          ? {
              progress: machineRef.current.transition.progress,
              startPosition: { ...machineRef.current.transition.startPosition },
              endPosition: { ...machineRef.current.transition.endPosition },
              startRotation: machineRef.current.transition.startRotation,
              endRotation: machineRef.current.transition.endRotation,
              pendingMovement: machineRef.current.transition.pendingMovement ?? null,
            }
          : null,
      }),
    };
    (
      window as unknown as {
        __simsisActionDebug?: typeof debug;
      }
    ).__simsisActionDebug = debug;
    return () => {
      delete (
        window as unknown as {
          __simsisActionDebug?: typeof debug;
        }
      ).__simsisActionDebug;
    };
  }, [playbackRef, debugLocal]);

  const startRole = (role: CharacterClipRole): void => {
    const next = registryRef.current[role];
    if (!next) return;

    const previous = currentActionRef.current;
    next.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).play();
    if (previous && previous !== next) {
      next.crossFadeFrom(previous, CHARACTER_CROSSFADE_SECONDS, false);
    } else if (!previous) {
      const base = actions[currentClipRef.current] ?? actions.Idle;
      if (base && base !== next) {
        next.crossFadeFrom(base, CHARACTER_CROSSFADE_SECONDS, false);
      }
    }

    currentActionRef.current = next;
  };

  const fadeToStanding = (): void => {
    const previous = currentActionRef.current;
    const target = actions.Idle;
    if (target) {
      target.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).play();
      if (previous && previous !== target) {
        target.crossFadeFrom(previous, CHARACTER_CROSSFADE_SECONDS, false);
      }
      currentClipRef.current = 'Idle';
    }

    currentActionRef.current = null;
  };

  useFrame((_, delta) => {
    if (!active) return;
    const safeDelta = Math.min(delta, 0.05);
    clockRef.current += safeDelta * 1000;

    const clipDuration = clipDurationForTransition(
      machineRef.current.transition,
      seated,
      registryRef.current,
      currentActionRef.current,
    );
    const decision = advanceActionMachine(machineRef.current, {
      trigger: action,
      seated,
      seatedActionId,
      moving: motionRef.current.moving,
      delta: safeDelta,
      now: clockRef.current,
      wallClockMs: Date.now(),
      clipDuration,
      hasClip: (role) => registryRef.current[role] !== undefined,
    });
    machineRef.current = decision.state;

    if (decision.transition.type === 'enter') {
      onActionStart?.();
      startRole(decision.transition.clip);
      leadInActionRef.current = null;
      if (decision.state.transition?.clipPhase.leadInSeconds && currentActionRef.current) {
        // Hold the standing first frame until the plate is on the table.
        leadInActionRef.current = currentActionRef.current;
        currentActionRef.current.paused = true;
      }
    } else if (decision.transition.type === 'exit') {
      fadeToStanding();
    }

    // Chat variants swap the clip while the talk lasts.
    const playing = currentActionRef.current?.getClip().name;
    if (picker && decision.state.state === 'talking' && playing && TALK_FAMILY.has(playing)) {
      const hit = picker(seated ? 'sittingTalking' : 'talking', Date.now() / 1000);
      const variant = hit.variant.clip;
      const wanted =
        variant && registryRef.current[variant] ? variant : seated ? 'SittingTalking' : 'Talking';
      if (wanted !== playing) startRole(wanted);
    }

    const transition = decision.state.transition;
    if (transition) {
      lastAnchorRef.current = transition.anchor;
    } else if (action?.anchor) {
      lastAnchorRef.current = action.anchor;
    }

    const elapsedSeconds = transition
      ? Math.max(0, (clockRef.current - transition.startedAt) / 1000)
      : 0;
    const held = leadInActionRef.current;
    if (held && elapsedSeconds >= (transition?.clipPhase.leadInSeconds ?? 0)) {
      held.paused = false;
      leadInActionRef.current = null;
    }
    const sampleClipDuration = clipDurationForTransition(
      transition,
      seated,
      registryRef.current,
      currentActionRef.current,
    );
    const sample = transition
      ? sampleActionTransition(transition, elapsedSeconds, sampleClipDuration)
      : null;

    const anchor = transition?.anchor ?? lastAnchorRef.current;
    const targetOffset =
      anchor && seatedOffsetFor ? seatedOffsetFor(anchor.surfaceHeight + anchor.hipClearance) : 0;
    const visualOffsetY = visualOffsetFor(
      decision.state.state,
      seated,
      transition?.phase,
      sample?.verticalProgress ?? 0,
      targetOffset,
    );

    // Track the maximum XZ delta inside one transition for the probe.
    const stepState = stepRef.current;
    if (transition) {
      if (stepState.startedAt !== transition.startedAt) {
        stepState.startedAt = transition.startedAt;
        stepState.previous = null;
        stepState.max = 0;
      }
      if (sample && stepState.previous) {
        const stepDistance = Math.hypot(
          sample.position.x - stepState.previous.x,
          sample.position.z - stepState.previous.z,
        );
        stepState.max = Math.max(stepState.max, stepDistance);
      }
      stepState.previous = sample ? { ...sample.position } : null;
    }

    if (poseRef) {
      const lyingActionId = decision.state.actionId ?? transition?.actionId ?? seatedActionId;
      poseRef.current.lying = lyingProgress(
        decision.state.state,
        lyingActionId,
        sample?.verticalProgress ?? 0,
        seated,
      );
      poseRef.current.inset = anchor?.lyingInset ?? 0;
      const stage = diningStage(
        decision.state.state,
        transition?.actionId ?? seatedActionId ?? null,
        elapsedSeconds,
        transition?.clipPhase.leadInSeconds ?? 0,
      );
      poseRef.current.stage = stage;
      poseRef.current.stageSeconds = elapsedSeconds;
      if (stage === 'none') spotAnchorRef.current = null;
      else if (anchor && spotAnchorRef.current !== anchor) {
        spotAnchorRef.current = anchor;
        poseRef.current.spot = getMealSpot(findInteractable(anchor.objectId), anchor.seatIndex);
      }
      if (stage === 'none') poseRef.current.spot = null;
      // Keep the last mode between clips (for example the frame locomotion takes over) so the
      // lying pose never switches between tilt and yaw while the body is down.
      const current = currentActionRef.current;
      if (current) poseRef.current.clipDriven = licensedActions.has(current);
    }

    onActionFrame?.({
      state: decision.state.state,
      position: sample?.position ?? null,
      rotation: sample?.rotation ?? null,
      visualOffsetY,
      completed: decision.completed ?? null,
    });

    playbackRef.current.active = decision.state.state !== 'none';
    playbackRef.current.clip = playbackRef.current.active
      ? (currentActionRef.current?.getClip().name ?? null)
      : null;

    if (import.meta.env.DEV && debugRef) {
      const currentAction = currentActionRef.current;
      debugRef.current = {
        state: decision.state.state,
        clip: currentAction?.getClip().name ?? null,
        running: currentAction?.isRunning() ?? false,
        weight: currentAction?.getEffectiveWeight() ?? 0,
        actionRevision: decision.state.lastRevision,
        transition:
          transition && sample
            ? {
                actionId: transition.actionId,
                phase: transition.phase,
                startPosition: { ...transition.startPosition },
                endPosition: { ...transition.endPosition },
                progress: transition.progress,
                sourceTimeSeconds: sample.sourceTimeSeconds,
              }
            : null,
        visualOffsetY,
        maxTransitionStep: stepRef.current.max,
      };
    }
  });

  return (
    <>
      {idleClip ? (
        <ProceduralSleepClips
          idleClip={idleClip}
          mixer={mixer}
          licensed={paths.actionClips}
          registryRef={registryRef}
        />
      ) : null}
      {TALK_VARIANT_ROLES.map((role) => {
        const path = paths.variantClips[role];
        if (!path) return null;
        return (
          <AssetBoundary key={role} resetKey={path} loadingFallback={null} errorFallback={null}>
            <ActionClipLoader
              path={path}
              role={role}
              mixer={mixer}
              boneNames={boneNames}
              registryRef={registryRef}
              licensedActions={licensedActions}
              restPose={idleClip}
              hipsRest={hipsRest}
            />
          </AssetBoundary>
        );
      })}
      {ACTION_CLIP_ROLES.map((role) => {
        const path = paths.actionClips[role];
        if (!path) return null;
        return (
          <AssetBoundary key={role} resetKey={path} loadingFallback={null} errorFallback={null}>
            <ActionClipLoader
              path={path}
              role={role}
              mixer={mixer}
              boneNames={boneNames}
              registryRef={registryRef}
              licensedActions={licensedActions}
            />
          </AssetBoundary>
        );
      })}
    </>
  );
}

/** Maps the overlay state of the dine action to what the meal layer shows. */
function diningStage(
  state: ActionOverlayState,
  actionId: ActionId | null,
  elapsedSeconds: number,
  leadInSeconds: number,
): DiningStage {
  if (actionId !== 'dine') return 'none';
  if (state === 'sitDown') return elapsedSeconds < leadInSeconds ? 'serving' : 'sitting-down';
  if (state === 'sitting' || state === 'talking') return 'seated';
  return state === 'standUp' ? 'leaving' : 'none';
}

function visualOffsetFor(
  state: ActionOverlayState,
  seated: boolean,
  phase: 'enter' | 'exit' | undefined,
  verticalProgress: number,
  targetOffset: number,
): number {
  if (state === 'sitDown' && phase === 'enter') return targetOffset * verticalProgress;
  if (state === 'standUp' && phase === 'exit') return targetOffset * (1 - verticalProgress);
  if (state === 'sitting' || (state === 'talking' && seated)) return targetOffset;
  return 0;
}

/**
 * The loaded duration of the clip that actually belongs to this transition.
 * When that clip is missing, zero triggers the measured-source fallback (scale
 * 1) instead of scaling by an unrelated locomotion clip.
 */
function clipDurationForTransition(
  transition: { readonly actionId: ActionId; readonly phase: 'enter' | 'exit' } | undefined,
  seated: boolean,
  registry: Partial<Record<CharacterClipRole, THREE.AnimationAction>>,
  current: THREE.AnimationAction | null,
): number {
  if (!transition) return current?.getClip().duration ?? 0;
  const role = actionClipForKind(transition.actionId, transition.phase, seated);
  if (!role) return 0;
  return registry[role]?.getClip().duration ?? 0;
}
