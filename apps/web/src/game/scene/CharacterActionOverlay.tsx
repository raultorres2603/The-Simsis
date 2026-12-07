import { ACTION_CLIP_ROLES } from '@the-simsis/game-config';
import { useFrame } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef, type MutableRefObject } from 'react';
import * as THREE from 'three';
import { AssetBoundary } from '../loaders/AssetErrorBoundary';
import type { CharacterModelAssets } from '../loaders/assetManifest';
import { useAssetGLTF } from '../loaders/useAssetGLTF';
import {
  advanceActionMachine,
  createActionMachineState,
  type ActionMachineState,
} from './actionStateMachine';
import type { MotionState } from './Avatar';
import {
  CHARACTER_CROSSFADE_SECONDS,
  findRoleClip,
  isOneShotActionClip,
  prepareCharacterClip,
  resolveAvailableClip,
  type ActionOverlayPlayback,
  type CharacterActionTrigger,
  type CharacterClipDecision,
  type CharacterClipRole,
} from './characterAnimation';

interface ActionClipLoaderProps {
  path: string;
  role: CharacterClipRole;
  mixer: THREE.AnimationMixer;
  boneNames: ReadonlySet<string>;
  registryRef: MutableRefObject<Partial<Record<CharacterClipRole, THREE.AnimationAction>>>;
}

function ActionClipLoader({ path, role, mixer, boneNames, registryRef }: ActionClipLoaderProps) {
  const gltf = useAssetGLTF(path);
  const action = useMemo(() => {
    const source = findRoleClip(gltf.animations, role);
    if (!source) return null;
    const clip = prepareCharacterClip(source, role, boneNames);
    if (!clip) return null;

    const next = mixer.clipAction(clip);
    if (isOneShotActionClip(role)) {
      next.setLoop(THREE.LoopOnce, 1);
      next.clampWhenFinished = true;
    } else {
      next.setLoop(THREE.LoopRepeat, Infinity);
    }
    return next;
  }, [boneNames, gltf.animations, mixer, role]);

  useLayoutEffect(() => {
    if (!action) return;
    const registry = registryRef.current;
    registry[role] = action;
    return () => {
      if (registry[role] === action) delete registry[role];
    };
  }, [action, registryRef, role]);

  return null;
}

export interface CharacterActionOverlayProps {
  paths: CharacterModelAssets;
  boneNames: ReadonlySet<string>;
  mixer: THREE.AnimationMixer;
  action: CharacterActionTrigger | null;
  seated: boolean;
  active: boolean;
  motionRef: MutableRefObject<MotionState>;
  decisionRef: MutableRefObject<CharacterClipDecision>;
  available: ReadonlySet<CharacterClipRole>;
  actions: Partial<Record<CharacterClipRole, THREE.AnimationAction>>;
  currentClipRef: MutableRefObject<CharacterClipRole>;
  playbackRef: MutableRefObject<ActionOverlayPlayback>;
  /** Stops any in-flight Wave before the action overlay takes the body. */
  onActionStart?: () => void;
  /** Registers the dev-only debug hook for the committed browser probe. */
  debugLocal?: boolean;
}

/**
 * Sit/stand/talk overlay. Each animation-only GLB loads inside its own error
 * boundary, so one missing clip only disables that action. The pure reducer in
 * `actionStateMachine.ts` owns the transitions; this component only maps them
 * to mixer actions, and the registry is read during the frame loop without
 * React state.
 */
export function CharacterActionOverlay({
  paths,
  boneNames,
  mixer,
  action,
  seated,
  active,
  motionRef,
  decisionRef,
  available,
  actions,
  currentClipRef,
  playbackRef,
  onActionStart,
  debugLocal = false,
}: CharacterActionOverlayProps) {
  const registryRef = useRef<Partial<Record<CharacterClipRole, THREE.AnimationAction>>>({});
  const currentActionRef = useRef<THREE.AnimationAction | null>(null);
  const machineRef = useRef<ActionMachineState>(createActionMachineState(action?.revision ?? 0));

  useEffect(() => {
    if (!import.meta.env.DEV || !debugLocal) return;
    const debug = {
      getState: () => ({
        state: machineRef.current.state,
        clip: currentActionRef.current?.getClip().name ?? null,
        playbackActive: playbackRef.current.active,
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

  const fadeToLocomotion = (): void => {
    const previous = currentActionRef.current;
    const role = resolveAvailableClip(decisionRef.current.clip, available);
    const target = actions[role] ?? actions.Idle;
    if (target) {
      target.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).play();
      if (previous && previous !== target) {
        target.crossFadeFrom(previous, CHARACTER_CROSSFADE_SECONDS, false);
      }
      currentClipRef.current = role;
    }

    currentActionRef.current = null;
  };

  useFrame((_, delta) => {
    if (!active) return;
    const safeDelta = Math.min(delta, 0.05);

    const decision = advanceActionMachine(machineRef.current, {
      trigger: action,
      seated,
      moving: motionRef.current.moving,
      delta: safeDelta,
      clipDuration: currentActionRef.current?.getClip().duration ?? 0,
      hasClip: (role) => registryRef.current[role] !== undefined,
    });
    machineRef.current = decision.state;

    if (decision.transition.type === 'enter') {
      onActionStart?.();
      startRole(decision.transition.clip);
    } else if (decision.transition.type === 'exit') {
      fadeToLocomotion();
    }

    playbackRef.current.active = decision.state.state !== 'none';
  });

  return (
    <>
      {ACTION_CLIP_ROLES.map((role) => {
        const path = clipPath(paths, role);
        if (!path) return null;
        return (
          <AssetBoundary key={role} resetKey={path} loadingFallback={null} errorFallback={null}>
            <ActionClipLoader
              path={path}
              role={role}
              mixer={mixer}
              boneNames={boneNames}
              registryRef={registryRef}
            />
          </AssetBoundary>
        );
      })}
    </>
  );
}

function clipPath(paths: CharacterModelAssets, role: CharacterClipRole): string | null {
  switch (role) {
    case 'SitDown':
      return paths.sitDown;
    case 'Sitting':
      return paths.sitting;
    case 'StandUp':
      return paths.standUp;
    case 'Talking':
      return paths.talking;
    case 'SittingTalking':
      return paths.sittingTalking;
    default:
      return null;
  }
}
