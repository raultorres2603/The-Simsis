import {
  STAGING_ARRIVAL_TOLERANCE,
  CONTACT_STEP_MAX,
  DEFAULT_PLAYER_NAME,
  MALL1_WORLD,
  MALL_WORLD,
  JOG_SPEED,
  WALK_SPEED,
  ROOM_LIMITS,
  EMPTY_EQUIPMENT,
  type MapId,
  type WorldDefinition,
  RouteWalker,
  clampToWorld,
  easeBodyRotation,
  getSeatStaging,
  moveBodyWithCollision,
  translate,
} from '@the-simsis/game-config';
import type { AvatarAppearance, PlayerState } from '@the-simsis/game-types';
import { useFrame } from '@react-three/fiber';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import * as THREE from 'three';
import { useGameStore } from '../../state/useGameStore';
import { useRoomStore } from '../../state/useRoomStore';
import { npcEquipment } from './npcOutfits';
import { useWorldStore } from '../../state/useWorldStore';
import { getSeatedRemoteCircles, remoteRuntime, type RemoteRuntime } from '../../net/runtime';
import { roomClient } from '../../net/roomClient';
import {
  cancelSitDown,
  completePendingSit,
  requestStandUp,
  startServedMeal,
} from '../interactions/actionExecutor';
import { LOCAL_SPEECH_BUBBLE_ID } from '../interactions/chatReactions';
import {
  cancelPendingSit,
  getLocalActionSnapshot,
  satDown,
  subscribeLocalAction,
} from '../interactions/localActions';
import { buildRemoteActionTrigger } from '../interactions/remoteActionTriggers';
import { getGraphicsConfig, type GraphicsConfig } from '../settings/GraphicsConfig';
import { useEffectiveGraphicsConfig } from '../settings/useEffectiveGraphicsConfig';
import { localPlayerRuntime } from '../systems/localPlayer';
import { findInteractable, getActiveNavGrid, getActiveWorld } from '../world/activeWorld';
import { isSettled, ownBed } from '../world/bed';
import { cancelBathroom, followLead, isBodyHeld, isStepIntoClosed } from '../world/bathroom';
import { completePendingPlace } from '../world/placeActions';
import { stopAssembly } from '../world/assembleFurniture';
import { stopActivity } from '../world/homeActivity';
import { cancelPendingPlace } from '../world/placeState';
import { applySeatedObstacles } from '../systems/seatedObstacles';
import { resetKeyboardState, useKeyboard } from '../systems/useKeyboard';
import { NameTag, SpeechBubble, type MotionState } from './Avatar';
import type { CharacterActionFrame } from './CharacterActionOverlay';
import { MOVE_FIRST } from './motion/characterMotion';
import { CharacterModel, type CharacterLod } from './CharacterModel';
import { arrivalSpeed, rampSpeed, updateRemoteSpeed } from './locomotion';
import { activityPerformer } from './home/activity/activityPerformer';
import { bathers } from './home/bathroom/bathers';
import { sleepers } from './home/bed/sleepers';
import type { Performance } from './home/assembly/AssemblyStage';
import { ownPerformance, performanceOf } from './home/assembly/performer';
import type { WorkPose } from './workLayer';
import { playerHands } from './playerHands';
import { PlayerSpeechBubbles } from './SpeechBubbles';

/**
 * Walker for a new click target. A walk to a seat ends at one of the seat's
 * body-clear staging points; any other click may snap next to a blocked point.
 */
function createFollower(target: { x: number; z: number }): RouteWalker {
  const pending = localPlayerRuntime.pendingSit;
  const object =
    pending && pending.approach.x === target.x && pending.approach.z === target.z
      ? findInteractable(pending.objectId)
      : null;
  return pending && object
    ? new RouteWalker(getActiveNavGrid(), getSeatStaging(object, pending.seatIndex), {
        arrivalTolerance: STAGING_ARRIVAL_TOLERANCE,
      })
    : new RouteWalker(getActiveNavGrid(), [target], { snap: true });
}

const DEFAULT_LOD_NEAR = 18;
const DEFAULT_LOD_FAR = 30;
const LOD_HYSTERESIS = 2;
const LOD_CHECK_INTERVAL_SECONDS = 0.25;
const MAX_REMOTE_AVATARS = ROOM_LIMITS.maxPlayers - 1;

interface CharacterLodThresholds {
  near: number;
  far: number;
  capsuleOnly: boolean;
}

/**
 * Resolves the tier thresholds. Low's `[0, 0]` is the capsule-only mode; any
 * non-finite, negative, or inverted pair falls back to the fixed defaults.
 */
function resolveCharacterLodThresholds(config: GraphicsConfig): CharacterLodThresholds {
  const [near, far] = config.characterLodDistances;
  if (!Number.isFinite(near) || !Number.isFinite(far) || near < 0 || far < 0 || far < near) {
    return { near: DEFAULT_LOD_NEAR, far: DEFAULT_LOD_FAR, capsuleOnly: false };
  }
  return { near, far, capsuleOnly: far === 0 };
}

/**
 * Distance LOD with hysteresis: full → low above `near`, low → full at
 * `near - 2`, low → hidden above `far`, hidden → low at `far - 2`.
 * The capsule-only tier never leaves `low`, so every character allowed by its
 * cap keeps a palette silhouette and is never hidden by distance.
 */
function nextCharacterLod(
  current: CharacterLod,
  distance: number,
  thresholds: CharacterLodThresholds,
): CharacterLod {
  if (thresholds.capsuleOnly) return 'low';

  switch (current) {
    case 'full':
      return distance > thresholds.near ? 'low' : 'full';
    case 'low':
      if (distance > thresholds.far) return 'hidden';
      return distance <= Math.max(0, thresholds.near - LOD_HYSTERESIS) ? 'full' : 'low';
    case 'hidden':
      return distance <= Math.max(0, thresholds.far - LOD_HYSTERESIS) ? 'low' : 'hidden';
  }
}

/**
 * Samples the horizontal distance from the local player at most four times per
 * second and writes React state only when a threshold is crossed.
 */
function useCharacterLod(
  getPosition: () => { x: number; z: number },
  thresholds: CharacterLodThresholds,
): CharacterLod {
  const [lod, setLod] = useState<CharacterLod>(thresholds.capsuleOnly ? 'low' : 'full');
  const lodRef = useRef<CharacterLod>(thresholds.capsuleOnly ? 'low' : 'full');
  const clock = useRef(0);

  useFrame((_, delta) => {
    clock.current += Math.min(delta, 0.05);
    if (clock.current < LOD_CHECK_INTERVAL_SECONDS) return;
    clock.current = 0;

    const position = getPosition();
    const distance = Math.hypot(
      position.x - localPlayerRuntime.position.x,
      position.z - localPlayerRuntime.position.z,
    );
    const next = nextCharacterLod(lodRef.current, distance, thresholds);
    if (next !== lodRef.current) {
      lodRef.current = next;
      setLod(next);
    }
  });

  // Capsule-only applies on the render that switches tiers, before the next
  // throttled sample observes the new thresholds.
  return thresholds.capsuleOnly ? 'low' : lod;
}

function useCharacterLodThresholds(): CharacterLodThresholds {
  // Adaptive quality may pull the near threshold in; capsule-only stays capsule-only.
  const config = useEffectiveGraphicsConfig();
  return useMemo(() => resolveCharacterLodThresholds(config), [config]);
}

interface NpcDefinition {
  name: string;
  position: [number, number];
  rotation: number;
  appearance: AvatarAppearance;
  bubble?: string;
  scale?: number;
}

const NPCS: readonly NpcDefinition[] = [
  {
    name: 'Laura',
    position: [-3.2, 3.1],
    rotation: 2.32,
    appearance: {
      characterModel: 'kate',
      skinTone: 1,
      hairStyle: 2,
      hairColor: 1,
      topColor: 0,
      bottomColor: 0,
      shoeColor: 0,
    },
    bubble: '👋',
  },
  {
    name: 'Carlos',
    position: [3.35, 2.95],
    rotation: -2.28,
    appearance: {
      characterModel: 'remy',
      skinTone: 3,
      hairStyle: 1,
      hairColor: 0,
      topColor: 1,
      bottomColor: 3,
      shoeColor: 1,
      facialHair: 3,
    },
    bubble: '😎',
  },
  {
    name: 'Marta',
    position: [5.1, 0.9],
    rotation: -1.73,
    appearance: {
      characterModel: 'kate',
      skinTone: 2,
      hairStyle: 4,
      hairColor: 2,
      topColor: 3,
      bottomColor: 1,
      shoeColor: 3,
    },
  },
  {
    name: 'Sofía',
    position: [-5.7, -1.1],
    rotation: 1.38,
    appearance: {
      characterModel: 'kate',
      skinTone: 4,
      hairStyle: 0,
      hairColor: 5,
      topColor: 4,
      bottomColor: 2,
      shoeColor: 2,
    },
    bubble: '☕',
  },
  {
    name: 'Diego',
    position: [6.9, 4.0],
    rotation: -2.1,
    appearance: {
      characterModel: 'remy',
      skinTone: 5,
      hairStyle: 0,
      hairColor: 0,
      topColor: 6,
      bottomColor: 4,
      shoeColor: 4,
    },
    scale: 0.82,
  },
];

/** Shop clerks of the mall, built once from the shared world catalog. */
function clerksOf(world: WorldDefinition): readonly NpcDefinition[] {
  return [...world.shops, ...world.cafes].map(({ npc }) => ({
    name: npc.name,
    position: [npc.position.x, npc.position.z],
    rotation: npc.rotation,
    appearance: npc.appearance,
  }));
}

const MALL_NPCS = clerksOf(MALL_WORLD);
const MALL1_NPCS = clerksOf(MALL1_WORLD);

const NPCS_BY_MAP: Readonly<Record<MapId, readonly NpcDefinition[]>> = {
  plaza: NPCS,
  mall: MALL_NPCS,
  mall1: MALL1_NPCS,
  street: [],
  house: [],
};

function activeNpcs(): readonly NpcDefinition[] {
  return NPCS_BY_MAP[useWorldStore.getState().mapId];
}

interface CharacterOrderCandidate {
  key: string;
  kind: 'npc' | 'remote';
  x: number;
  z: number;
}

/**
 * Builds the nearest-first order of every non-local character. It reads the
 * mutable local/remote runtime positions so the shared order never depends on
 * a per-frame React write.
 */
function buildCharacterOrder(): readonly string[] {
  const local = localPlayerRuntime.position;
  const candidates: CharacterOrderCandidate[] = activeNpcs().map((npc) => ({
    key: `npc:${npc.name}`,
    kind: 'npc',
    x: npc.position[0],
    z: npc.position[1],
  }));

  const { players, selfId } = useRoomStore.getState();
  const remotes = players.filter((player) => player.id !== selfId).slice(0, MAX_REMOTE_AVATARS);

  for (const player of remotes) {
    const position = remoteRuntime.get(player.id)?.position ?? player.position;
    candidates.push({
      key: `remote:${player.id}`,
      kind: 'remote',
      x: position.x,
      z: position.z,
    });
  }

  candidates.sort((a, b) => {
    const distanceA = Math.hypot(a.x - local.x, a.z - local.z);
    const distanceB = Math.hypot(b.x - local.x, b.z - local.z);
    if (distanceA !== distanceB) return distanceA - distanceB;
    if (a.kind !== b.kind) return a.kind === 'npc' ? -1 : 1;
    if (a.key === b.key) return 0;
    return a.key < b.key ? -1 : 1;
  });

  return candidates.map((candidate) => candidate.key);
}

const characterOrderListeners = new Set<() => void>();
let characterOrder: readonly string[] = buildCharacterOrder();

function subscribeCharacterOrder(listener: () => void): () => void {
  characterOrderListeners.add(listener);
  return () => {
    characterOrderListeners.delete(listener);
  };
}

function getCharacterOrderSnapshot(): readonly string[] {
  return characterOrder;
}

/**
 * Re-sorts the shared nearest-first order. The uncapped order is stored, so a
 * tier change can apply its new cap immediately in every consumer without
 * waiting for the next sample.
 */
function refreshCharacterOrder(): void {
  const next = buildCharacterOrder();
  const unchanged =
    next.length === characterOrder.length &&
    next.every((key, index) => key === characterOrder[index]);
  if (unchanged) return;

  characterOrder = next;
  for (const listener of characterOrderListeners) listener();
}

/**
 * Neighbour cap policy: the local player always occupies one slot, and the
 * nearest `characterCountCap - 1` NPC/remote candidates fill the rest. A
 * cap-excluded character is not rendered, issues no draw calls, and its tags
 * and bubbles are hidden. The order is sampled at 0.25 s; the cap slice is
 * applied on render.
 */
function useCharacterSelection(): ReadonlySet<string> {
  const graphics = useGameStore((state) => state.graphics);
  const cap = getGraphicsConfig(graphics).characterCountCap;
  const order = useSyncExternalStore(
    subscribeCharacterOrder,
    getCharacterOrderSnapshot,
    getCharacterOrderSnapshot,
  );

  return useMemo(() => {
    const slots = Number.isFinite(cap) ? Math.max(0, Math.floor(cap) - 1) : 0;
    return new Set(order.slice(0, slots));
  }, [cap, order]);
}

function useCharacterOrderRefresh(): void {
  const clock = useRef(0);

  useFrame((_, delta) => {
    clock.current += Math.min(delta, 0.05);
    if (clock.current < LOD_CHECK_INTERVAL_SECONDS) return;
    clock.current = 0;
    refreshCharacterOrder();
  });
}

interface NpcProps {
  npc: NpcDefinition;
  thresholds: CharacterLodThresholds;
  selected: boolean;
}

function Npc({ npc, thresholds, selected }: NpcProps) {
  const mapId = useWorldStore((state) => state.mapId);
  const distanceLod = useCharacterLod(
    () => ({ x: npc.position[0], z: npc.position[1] }),
    thresholds,
  );
  const lod: CharacterLod = selected ? distanceLod : 'hidden';

  return (
    <group position={[npc.position[0], 0, npc.position[1]]} rotation-y={npc.rotation}>
      <CharacterModel
        appearance={npc.appearance}
        equipment={npcEquipment(mapId, npc.name)}
        scale={npc.scale}
        lod={lod}
        debugKey={`npc:${npc.name}`}
        variantSeed={`npc:${npc.name}`}
        getPosition={npcPosition(npc)}
      />
      {npc.bubble && lod !== 'hidden' && <SpeechBubble>{npc.bubble}</SpeechBubble>}
    </group>
  );
}

/** Stable NPC position reader for the DEV registry. */
function npcPosition(npc: NpcDefinition): () => { x: number; z: number } {
  return () => ({ x: npc.position[0], z: npc.position[1] });
}

export function Npcs() {
  const mapId = useWorldStore((state) => state.mapId);
  const npcs = NPCS_BY_MAP[mapId];
  const thresholds = useCharacterLodThresholds();
  const selected = useCharacterSelection();
  useCharacterOrderRefresh();

  return (
    <group>
      {npcs.map((npc) => (
        <Npc
          key={npc.name}
          npc={npc}
          thresholds={thresholds}
          selected={selected.has(`npc:${npc.name}`)}
        />
      ))}
    </group>
  );
}

/** What somebody does in a bathroom (TASK-091) or with a bed (TASK-098), if anything. */
const errandOf = (playerId: string) => bathers.get(playerId) ?? sleepers.get(playerId) ?? null;

const ownErrand = () => {
  const { selfId } = useRoomStore.getState();
  return selfId ? errandOf(selfId) : null;
};

export function PlayerAvatar() {
  const group = useRef<THREE.Group>(null);
  const name = useGameStore((state) => state.playerName);
  const appearance = useGameStore((state) => state.appearance);
  const equipment = useGameStore((state) => state.equipment);
  const controlMode = useGameStore((state) => state.controlMode);
  const keys = useKeyboard();
  const heldItem = useWorldStore((state) => state.heldItem);
  const motion = useRef<MotionState>({ moving: false, speed: 0 });
  const networkClock = useRef(0);
  const minimapClock = useRef(0);
  const lastMinimapPosition = useRef<{ x: number; z: number } | null>(null);
  const wasMoving = useRef(false);
  const selfId = useRoomStore((state) => state.selfId);
  const modesty = useWorldStore((state) => (selfId ? state.modesty[selfId] : undefined));
  const latestEmotes = useRoomStore((state) => state.latestEmotes);
  const emote = selfId ? (latestEmotes[selfId] ?? null) : null;
  const latestMeal = useRoomStore((state) => (selfId ? state.latestMeals[selfId] : undefined));
  // A newly bought item replaces the remains of the last meal.
  const carried = heldItem && heldItem.status !== 'consumed' ? heldItem.itemId : null;
  const meal = carried ? null : (latestMeal ?? null);
  const lastRunningSent = useRef<boolean | undefined>(undefined);
  const pathFollowerRef = useRef<RouteWalker | null>(null);
  const prevClickTargetRef = useRef<{ x: number; z: number } | null>(null);
  const completedStand = useRef<{ count: number; position: { x: number; z: number } } | null>(null);
  const localAction = useSyncExternalStore(
    subscribeLocalAction,
    getLocalActionSnapshot,
    getLocalActionSnapshot,
  );

  const handleActionFrame = useCallback((frame: CharacterActionFrame) => {
    if (frame.position) {
      localPlayerRuntime.position = { x: frame.position.x, z: frame.position.z };
      if (frame.rotation !== null) localPlayerRuntime.rotation = frame.rotation;
    }
    localPlayerRuntime.visualOffsetY = frame.visualOffsetY;

    if (frame.completed) {
      const { phase, endPosition, endRotation, pendingMovement } = frame.completed;
      localPlayerRuntime.position = { x: endPosition.x, z: endPosition.z };
      localPlayerRuntime.rotation = endRotation;
      localPlayerRuntime.transition = null;
      if (phase === 'enter') {
        if (frame.completed.actionId === 'dine') startServedMeal();
        satDown();
      }
      if (phase === 'exit') {
        if (import.meta.env.DEV) {
          completedStand.current = {
            count: (completedStand.current?.count ?? 0) + 1,
            position: { ...localPlayerRuntime.position },
          };
        }
        localPlayerRuntime.seated = null;
        const pending = localPlayerRuntime.pendingStandMovement ?? pendingMovement ?? null;
        localPlayerRuntime.pendingStandMovement = null;
        if (pending) {
          localPlayerRuntime.clickTarget = { x: pending.target.x, z: pending.target.z };
          localPlayerRuntime.running = pending.running;
        }
        pathFollowerRef.current = null;
        prevClickTargetRef.current = null;
      }
    }

    if (group.current) {
      group.current.position.set(
        localPlayerRuntime.position.x,
        localPlayerRuntime.visualOffsetY + (ownErrand()?.lift ?? 0),
        localPlayerRuntime.position.z,
      );
      group.current.rotation.y = localPlayerRuntime.rotation;
    }
  }, []);

  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const debug = {
      getPosition: () => ({ x: localPlayerRuntime.position.x, z: localPlayerRuntime.position.z }),
      getRotation: () => localPlayerRuntime.rotation,
      getTransition: () => localPlayerRuntime.transition,
      getCompletedStand: () => completedStand.current,
      getVisualOffsetY: () => localPlayerRuntime.visualOffsetY,
      isSeated: () => localPlayerRuntime.seated !== null,
      getClickTarget: () =>
        localPlayerRuntime.clickTarget
          ? { x: localPlayerRuntime.clickTarget.x, z: localPlayerRuntime.clickTarget.z }
          : null,
      isRunning: () => localPlayerRuntime.running,
      setClickTarget: (x: number, z: number, running = false) => {
        localPlayerRuntime.clickTarget = { x, z };
        localPlayerRuntime.running = running;
      },
    };
    (window as unknown as { __simsisLocalPlayerDebug?: typeof debug }).__simsisLocalPlayerDebug =
      debug;
    return () => {
      delete (window as unknown as { __simsisLocalPlayerDebug?: typeof debug })
        .__simsisLocalPlayerDebug;
    };
  }, []);

  // Mode switching: reset runtime state so the newly active mode starts clean.
  useEffect(() => {
    if (controlMode === 'keyboard') {
      cancelPendingSit();
      cancelPendingPlace();
      localPlayerRuntime.clickTarget = null;
      localPlayerRuntime.activePath = null;
      localPlayerRuntime.running = false;
      pathFollowerRef.current = null;
      prevClickTargetRef.current = null;
    } else {
      resetKeyboardState(keys.current);
    }
  }, [controlMode, keys]);

  // Current ground speed and heading, for the start ramp and the short stop glide.
  const walkSpeed = useRef(0);
  const walkHeading = useRef({ x: 0, z: 0 });

  useFrame((_, delta) => {
    const safeDelta = Math.min(delta, 0.05);
    let moving = false;
    let speed = 0;
    let directionX = 0;
    let directionZ = 0;

    const seatedCircles = getSeatedRemoteCircles();
    const applyStep = (dx: number, dz: number): void => {
      const current = localPlayerRuntime.position;
      const next = moveBodyWithCollision(
        current,
        dx,
        dz,
        localPlayerRuntime.rotation,
        getActiveWorld().geometry,
      );
      const free = applySeatedObstacles(current, next, seatedCircles);
      if (!isStepIntoClosed(current, free)) {
        localPlayerRuntime.position = free;
        return;
      }
      // The door is closed: the walk ends before it.
      cancelPendingSit();
      cancelPendingPlace();
      localPlayerRuntime.clickTarget = null;
      pathFollowerRef.current = null;
    };

    // On the way out of a bathroom that closes, or washing: the character goes by itself (TASK-091).
    const isLed = followLead();
    const isHeld = isLed || isBodyHeld() || ownBed() !== null;
    if (isHeld && !isLed) localPlayerRuntime.clickTarget = null;
    const { forward: up, backward, left, right } = keys.current;
    const anyKey = !isHeld && (up || backward || left || right);
    // Wanting to go anywhere is a way to stop putting furniture together (TASK-084).
    if (anyKey || localPlayerRuntime.clickTarget) {
      stopAssembly();
      stopActivity();
      cancelBathroom();
    }
    const building = ownPerformance() ?? ownErrand();
    const working = building ?? activityPerformer.performance;
    const seatedAtStart = localPlayerRuntime.seated !== null;
    const transitionAtStart = localPlayerRuntime.transition;

    // Still at a seat contact with new movement: step back out the way in first,
    // because a body cannot walk or turn that close to the prop.
    const exit = localPlayerRuntime.seatExit;
    if (
      exit &&
      !seatedAtStart &&
      !transitionAtStart &&
      !localPlayerRuntime.recovery &&
      (localPlayerRuntime.clickTarget || (anyKey && !localPlayerRuntime.pendingSit))
    ) {
      localPlayerRuntime.seatExit = null;
      const gap = Math.hypot(
        exit.x - localPlayerRuntime.position.x,
        exit.z - localPlayerRuntime.position.z,
      );
      if (gap > 0.01 && gap <= CONTACT_STEP_MAX) {
        localPlayerRuntime.recovery = {
          approach: exit,
          destination: localPlayerRuntime.clickTarget,
          running: localPlayerRuntime.running,
        };
        localPlayerRuntime.clickTarget = null;
      }
    }

    if (working && !localPlayerRuntime.recovery) {
      // Round the piece they build, or from one to the next in the kitchen, wherever the work says.
      localPlayerRuntime.position = { ...working.position };
      localPlayerRuntime.rotation = working.heading;
      moving = working.speed > 0;
      speed = working.speed;
    } else if (localPlayerRuntime.recovery) {
      // Scripted catalog recovery out of a cancelled settle. It follows the
      // exact current-point → approach segment at Walk speed and ignores the
      // normal walker collision predicates only for that segment.
      const recovery = localPlayerRuntime.recovery;
      const dx = recovery.approach.x - localPlayerRuntime.position.x;
      const dz = recovery.approach.z - localPlayerRuntime.position.z;
      const dist = Math.hypot(dx, dz);
      const step = WALK_SPEED * safeDelta;
      if (dist > 0.001) {
        directionX = dx / dist;
        directionZ = dz / dist;
      }
      if (step >= dist) {
        localPlayerRuntime.position = { x: recovery.approach.x, z: recovery.approach.z };
        moving = true;
        speed = WALK_SPEED;
        localPlayerRuntime.recovery = null;
        // A click made during the step out is newer than the one that started it.
        if (recovery.destination && !localPlayerRuntime.clickTarget) {
          localPlayerRuntime.clickTarget = {
            x: recovery.destination.x,
            z: recovery.destination.z,
          };
          localPlayerRuntime.running = recovery.running;
        }
      } else {
        localPlayerRuntime.position = clampToWorld(
          {
            x: localPlayerRuntime.position.x + directionX * step,
            z: localPlayerRuntime.position.z + directionZ * step,
          },
          undefined,
          getActiveWorld().geometry,
        );
        moving = true;
        speed = WALK_SPEED;
      }
      localPlayerRuntime.activePath = null;
      pathFollowerRef.current = null;
      prevClickTargetRef.current = null;
    } else if (transitionAtStart) {
      // The character overlay owns position/rotation while sitting down or
      // standing up. Movement input cancels a sit-down; during stand-up it is
      // queued by the click/key handlers and applied on completion.
      if (transitionAtStart === 'sitting-down' && anyKey) {
        cancelSitDown();
      }
      localPlayerRuntime.clickTarget = null;
      localPlayerRuntime.activePath = null;
      pathFollowerRef.current = null;
      prevClickTargetRef.current = null;
    } else if (seatedAtStart) {
      // Seated characters never run collision movement; any input stands up.
      if (anyKey || localPlayerRuntime.clickTarget) requestStandUp();
      localPlayerRuntime.clickTarget = null;
      localPlayerRuntime.activePath = null;
      pathFollowerRef.current = null;
      prevClickTargetRef.current = null;
    } else if (localPlayerRuntime.clickTarget) {
      // Click-to-move (and the walk-to-seat approach) with A* pathfinding.
      const target = localPlayerRuntime.clickTarget;
      const stopWalk = (): void => {
        localPlayerRuntime.clickTarget = null;
        localPlayerRuntime.activePath = null;
        localPlayerRuntime.running = false;
        pathFollowerRef.current = null;
        prevClickTargetRef.current = null;
      };

      // Cancel path if WASD is active (keyboard input interrupts click mode).
      if (anyKey) {
        cancelPendingSit();
        cancelPendingPlace();
        stopWalk();
      } else {
        const previous = prevClickTargetRef.current;
        if (!pathFollowerRef.current || previous?.x !== target.x || previous.z !== target.z) {
          pathFollowerRef.current = createFollower(target);
          prevClickTargetRef.current = { x: target.x, z: target.z };
        }

        const walker = pathFollowerRef.current;
        const state = walker.next(localPlayerRuntime.position, safeDelta, seatedCircles);
        localPlayerRuntime.activePath = walker.path;
        localPlayerRuntime.walkRetries = walker.retries;

        if (state.kind === 'arrived') {
          stopWalk();
        } else if (state.kind === 'failed') {
          // Bounded re-planning is exhausted or nothing is reachable.
          cancelPendingSit();
          cancelPendingPlace();
          stopWalk();
          const { locale, showToast } = useGameStore.getState();
          showToast(translate(locale, 'action.unreachable'));
        } else {
          const dx = state.waypoint.x - localPlayerRuntime.position.x;
          const dz = state.waypoint.z - localPlayerRuntime.position.z;
          const dist = Math.hypot(dx, dz);
          const cruise = localPlayerRuntime.running ? JOG_SPEED : WALK_SPEED;
          const currentSpeed = rampSpeed(
            walkSpeed.current,
            arrivalSpeed(state.remaining, cruise),
            safeDelta,
          );
          const step = currentSpeed * safeDelta;

          if (dist > 0.001) {
            directionX = dx / dist;
            directionZ = dz / dist;
          }
          if (step >= dist) applyStep(dx, dz);
          else applyStep(directionX * step, directionZ * step);
          moving = true;
          speed = currentSpeed;
        }
      }
    } else {
      // Keyboard mode (or click mode without a target): WASD drives the avatar.
      const pull = (positive: boolean, negative: boolean): number =>
        isHeld ? 0 : Number(positive) - Number(negative);
      const forward = pull(up, backward);
      const strafe = pull(right, left);
      directionX = -forward + strafe;
      directionZ = -forward - strafe;
      const length = Math.hypot(directionX, directionZ);
      const pressed = length > 0.01;
      const cruise = keys.current.jog ? JOG_SPEED : WALK_SPEED;
      speed = rampSpeed(walkSpeed.current, pressed ? cruise : 0, safeDelta);
      moving = speed > 0.01;

      if (pressed) {
        directionX /= length;
        directionZ /= length;
      } else if (moving) {
        // Keys released: glide to a stop in the last direction.
        directionX = walkHeading.current.x;
        directionZ = walkHeading.current.z;
      } else {
        directionX = 0;
        directionZ = 0;
      }

      applyStep(directionX * speed * safeDelta, directionZ * speed * safeDelta);
    }

    // The walk-to-counter or walk-to-portal follower has stopped.
    if (
      !isSettled() &&
      !localPlayerRuntime.clickTarget &&
      !localPlayerRuntime.recovery &&
      !pathFollowerRef.current
    ) {
      completePendingPlace();
    }

    // The walk-to-seat follower has stopped: sit if close, explain if not.
    if (
      !localPlayerRuntime.seated &&
      localPlayerRuntime.pendingSit &&
      !localPlayerRuntime.clickTarget &&
      !localPlayerRuntime.recovery &&
      !pathFollowerRef.current
    ) {
      completePendingSit();
      if (localPlayerRuntime.seated) {
        moving = false;
        speed = 0;
        directionX = 0;
        directionZ = 0;
      }
    }

    walkSpeed.current = moving ? speed : 0;
    walkHeading.current.x = directionX;
    walkHeading.current.z = directionZ;
    motion.current.moving = moving;
    motion.current.speed = speed;

    if (group.current) {
      group.current.position.set(
        localPlayerRuntime.position.x,
        localPlayerRuntime.visualOffsetY + (working?.lift ?? 0),
        localPlayerRuntime.position.z,
      );
      if (moving && !working) {
        const world = getActiveWorld();
        localPlayerRuntime.rotation = easeBodyRotation(
          localPlayerRuntime.position,
          localPlayerRuntime.rotation,
          Math.atan2(directionX, directionZ),
          safeDelta,
          world.geometry,
          localPlayerRuntime.recovery === null,
        );
      }
      // Seat and stand transitions set an exact rotation while stationary.
      group.current.rotation.y = localPlayerRuntime.rotation;
    }

    minimapClock.current += safeDelta;
    if (minimapClock.current > 0.14) {
      minimapClock.current = 0;
      const { x, z } = localPlayerRuntime.position;
      const published = lastMinimapPosition.current;
      // Publish the first sample, then only real XZ changes; a stationary
      // avatar must not re-render minimap consumers at the sampling cadence.
      if (!published || published.x !== x || published.z !== z) {
        lastMinimapPosition.current = { x, z };
        useGameStore.getState().setLocalPosition({ x, z });
      }
    }

    networkClock.current += safeDelta;
    // Keep the remainder: at 30 FPS three frames are 0.1 s give or take a rounding error, and
    // starting from zero would send every fourth frame (7.5 Hz) instead of 10 Hz.
    if (networkClock.current > 0.095) {
      networkClock.current -= 0.1;
      if (
        !building &&
        !localPlayerRuntime.transition &&
        !localPlayerRuntime.recovery &&
        (moving || wasMoving.current)
      ) {
        // The room allows no more than a walk to who does not say that they go faster.
        const isFaster = localPlayerRuntime.running || speed > WALK_SPEED;
        const runningFlag = moving && isFaster ? true : undefined;
        if (runningFlag !== lastRunningSent.current) {
          lastRunningSent.current = runningFlag;
        }
        roomClient.sendPosition(
          localPlayerRuntime.position,
          localPlayerRuntime.rotation,
          moving,
          runningFlag,
        );
      }
      wasMoving.current = moving;
    }
  }, MOVE_FIRST);

  const getLocalPosition = useCallback(
    () => ({ x: localPlayerRuntime.position.x, z: localPlayerRuntime.position.z }),
    [],
  );

  return (
    <group ref={group} position={[localPlayerRuntime.position.x, 0, localPlayerRuntime.position.z]}>
      <CharacterModel
        appearance={appearance}
        equipment={equipment}
        motion={motion}
        lod="full"
        emote={emote}
        action={localAction.trigger}
        seated={localAction.seated !== null}
        seatedActionId={localAction.seated?.actionId ?? null}
        onActionFrame={handleActionFrame}
        debugLocal
        heldItemId={carried ?? meal?.itemId ?? null}
        meal={meal}
        work={playerHands}
        modesty={modesty}
        debugKey="local"
        variantSeed={selfId ?? 'local'}
        getPosition={getLocalPosition}
      />
      <NameTag name={name || DEFAULT_PLAYER_NAME} isSelf action={localAction.seated?.actionId} />
      <PlayerSpeechBubbles playerId={selfId ?? LOCAL_SPEECH_BUBBLE_ID} />
    </group>
  );
}

/**
 * Puts the avatar of another window where the piece it builds (TASK-084) or the bathroom (TASK-091) says. False when
 * it does neither.
 */
function followPerformance(
  body: THREE.Group,
  motion: MotionState,
  performance: Performance | null,
): boolean {
  if (!performance) return false;
  const { position, heading, speed, lift = 0 } = performance;
  body.position.set(position.x, lift, position.z);
  body.rotation.y = heading;
  motion.moving = speed > 0;
  motion.speed = speed;
  return true;
}

/** What the overlay of a remote player says on every frame: where a seat or a bed has the body, if one has. */
function followOverlay(
  runtime: RemoteRuntime,
  frame: CharacterActionFrame,
  body: THREE.Group | null,
): void {
  if (frame.position) {
    runtime.position = { x: frame.position.x, z: frame.position.z };
    if (frame.rotation !== null) runtime.rotation = frame.rotation;
  }
  runtime.visualOffsetY = frame.visualOffsetY;

  if (frame.completed) {
    const { phase, endPosition, endRotation } = frame.completed;
    runtime.position = { x: endPosition.x, z: endPosition.z };
    runtime.rotation = endRotation;
    runtime.transition = null;
    runtime.actionTransition = null;
    if (phase === 'enter') {
      runtime.seated = true;
      runtime.seatedPosition = { x: endPosition.x, z: endPosition.z };
    } else {
      runtime.seated = false;
      runtime.seatedPosition = null;
      runtime.actionId = null;
    }
  }

  // Anybody who walks is on the way to their last known place, and putting them there at once would show it
  // (TASK-090).
  const isPlaced = frame.position || frame.completed || runtime.transition || runtime.seated;
  if (!body || !isPlaced) return;
  body.position.set(runtime.position.x, runtime.visualOffsetY, runtime.position.z);
  body.rotation.y = runtime.rotation;
}

interface RemoteAvatarProps {
  player: PlayerState;
  thresholds: CharacterLodThresholds;
  selected: boolean;
}

function RemoteAvatar({ player, thresholds, selected }: RemoteAvatarProps) {
  const group = useRef<THREE.Group>(null);
  const motion = useRef<MotionState>({ moving: false, speed: 0 });
  const target = useRef(new THREE.Vector3(player.position.x, 0, player.position.z));
  // Only where they appear (TASK-090): with the place of each message here, every render would put them there at
  // once, ten times a second, and the frames in between would have nothing left to smooth.
  const [spawn] = useState<[number, number, number]>(() => [
    player.position.x,
    0,
    player.position.z,
  ]);
  const latestEmotes = useRoomStore((state) => state.latestEmotes);
  const emote = latestEmotes[player.id] ?? null;
  const latestAction = useRoomStore((state) => state.latestActions[player.id]);
  const seated = latestAction?.seated != null;
  const modesty = useWorldStore((state) => state.modesty[player.id]);
  const bed = useWorldStore((state) => state.beds[player.id]);
  const isBathroomPerformer = useWorldStore((state) => {
    const visit = state.bathrooms[player.id];
    return visit !== undefined && visit.startedAt !== null && visit.plan.act !== 'bath';
  });
  const hands = useRef<WorkPose | null>(null);
  const meal = useRoomStore((state) => state.latestMeals[player.id]) ?? null;
  const seatedActionId = latestAction?.seated?.actionId ?? null;
  const action = buildRemoteActionTrigger({
    action: latestAction,
    runtime: remoteRuntime.get(player.id),
  });
  const distanceLod = useCharacterLod(
    () =>
      group.current
        ? { x: group.current.position.x, z: group.current.position.z }
        : player.position,
    thresholds,
  );
  // A capsule has no joints for fixture contact or to lie down; only visible performers need the rig.
  const needsRig = isBathroomPerformer || bed !== undefined;
  const lod: CharacterLod = selected && needsRig ? 'full' : selected ? distanceLod : 'hidden';
  const getRemotePosition = useCallback(() => {
    const runtime = remoteRuntime.get(player.id);
    return runtime
      ? { x: runtime.position.x, z: runtime.position.z }
      : { x: player.position.x, z: player.position.z };
  }, [player.id, player.position.x, player.position.z]);

  const handleActionFrame = useCallback(
    (frame: CharacterActionFrame) => {
      const runtime = remoteRuntime.get(player.id);
      if (runtime) followOverlay(runtime, frame, group.current);
    },
    [player.id],
  );

  useFrame((_, delta) => {
    const runtime = remoteRuntime.get(player.id);
    if (!runtime || !group.current) return;

    const safeDelta = Math.min(delta, 0.05);
    const performance = performanceOf(player.id) ?? errandOf(player.id);
    hands.current = performance?.work ?? null;
    if (followPerformance(group.current, motion.current, performance)) return;
    const fromX = group.current.position.x;
    const fromZ = group.current.position.z;
    target.current.set(runtime.position.x, 0, runtime.position.z);
    if (runtime.transition) {
      // The character overlay owns the interpolated position.
      group.current.position.set(runtime.position.x, runtime.visualOffsetY, runtime.position.z);
      group.current.rotation.y = runtime.rotation;
    } else if (runtime.seated) {
      group.current.position.set(runtime.position.x, runtime.visualOffsetY, runtime.position.z);
      group.current.rotation.y = runtime.rotation;
    } else {
      group.current.position.lerp(target.current, 1 - Math.exp(-safeDelta * 12));
      group.current.position.y = runtime.visualOffsetY;
      const difference = Math.atan2(
        Math.sin(runtime.rotation - group.current.rotation.y),
        Math.cos(runtime.rotation - group.current.rotation.y),
      );
      group.current.rotation.y += difference * Math.min(1, safeDelta * 12);
    }

    motion.current.moving = runtime.moving && !runtime.seated && !runtime.transition;
    motion.current.speed = updateRemoteSpeed(
      motion.current.speed ?? 0,
      Math.hypot(group.current.position.x - fromX, group.current.position.z - fromZ),
      delta,
      motion.current.moving,
    );
  }, MOVE_FIRST);

  return (
    <group ref={group} position={spawn}>
      <CharacterModel
        appearance={player.appearance}
        equipment={player.equipment ?? EMPTY_EQUIPMENT}
        motion={motion}
        lod={lod}
        emote={emote}
        action={action}
        heldItemId={meal?.itemId ?? null}
        meal={meal}
        seated={seated}
        seatedActionId={seatedActionId}
        onActionFrame={handleActionFrame}
        work={hands}
        modesty={modesty}
        debugKey={`remote:${player.id}`}
        variantSeed={player.id}
        getPosition={getRemotePosition}
      />
      {lod !== 'hidden' && <NameTag name={player.name} action={seatedActionId ?? undefined} />}
      {lod !== 'hidden' && <PlayerSpeechBubbles playerId={player.id} />}
    </group>
  );
}

export function RemoteAvatars() {
  const players = useRoomStore((state) => state.players);
  const selfId = useRoomStore((state) => state.selfId);
  const thresholds = useCharacterLodThresholds();
  const selected = useCharacterSelection();
  useCharacterOrderRefresh();

  const visiblePlayers = players
    .filter((player) => player.id !== selfId)
    .slice(0, MAX_REMOTE_AVATARS);

  return (
    <group>
      {visiblePlayers.map((player) => (
        <RemoteAvatar
          key={player.id}
          player={player}
          thresholds={thresholds}
          selected={selected.has(`remote:${player.id}`)}
        />
      ))}
    </group>
  );
}
