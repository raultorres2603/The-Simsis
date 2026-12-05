import {
  DEFAULT_PLAYER_NAME,
  PLAYER_RADIUS,
  PLAYER_SPEED,
  ROOM_LIMITS,
  moveWithCollision,
} from '@the-simsis/game-config';
import type { AvatarAppearance, PlayerState } from '@the-simsis/game-types';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef, useState, useSyncExternalStore } from 'react';
import * as THREE from 'three';
import { useGameStore } from '../../state/useGameStore';
import { useRoomStore } from '../../state/useRoomStore';
import { remoteRuntime } from '../../net/runtime';
import { roomClient } from '../../net/roomClient';
import { getGraphicsConfig, type GraphicsConfig } from '../settings/GraphicsConfig';
import { localPlayerRuntime } from '../systems/localPlayer';
import { useKeyboard } from '../systems/useKeyboard';
import { NameTag, SpeechBubble, type MotionState } from './Avatar';
import { CharacterModel, type CharacterLod } from './CharacterModel';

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
  const graphics = useGameStore((state) => state.graphics);
  return useMemo(() => resolveCharacterLodThresholds(getGraphicsConfig(graphics)), [graphics]);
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
  const candidates: CharacterOrderCandidate[] = NPCS.map((npc) => ({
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
  const distanceLod = useCharacterLod(
    () => ({ x: npc.position[0], z: npc.position[1] }),
    thresholds,
  );
  const lod: CharacterLod = selected ? distanceLod : 'hidden';

  return (
    <group position={[npc.position[0], 0, npc.position[1]]} rotation-y={npc.rotation}>
      <CharacterModel appearance={npc.appearance} scale={npc.scale} lod={lod} />
      {npc.bubble && lod !== 'hidden' && <SpeechBubble>{npc.bubble}</SpeechBubble>}
    </group>
  );
}

export function Npcs() {
  const thresholds = useCharacterLodThresholds();
  const selected = useCharacterSelection();
  useCharacterOrderRefresh();

  return (
    <group>
      {NPCS.map((npc) => (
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

export function PlayerAvatar() {
  const group = useRef<THREE.Group>(null);
  const name = useGameStore((state) => state.playerName);
  const appearance = useGameStore((state) => state.appearance);
  const keys = useKeyboard();
  const motion = useRef<MotionState>({ moving: false, speed: 0 });
  const networkClock = useRef(0);
  const minimapClock = useRef(0);
  const wasMoving = useRef(false);

  useFrame((_, delta) => {
    const safeDelta = Math.min(delta, 0.05);
    const forward = (keys.current.forward ? 1 : 0) - (keys.current.backward ? 1 : 0);
    const strafe = (keys.current.right ? 1 : 0) - (keys.current.left ? 1 : 0);
    let directionX = -forward + strafe;
    let directionZ = -forward - strafe;
    const length = Math.hypot(directionX, directionZ);
    const moving = length > 0.01;

    if (moving) {
      directionX /= length;
      directionZ /= length;
    } else {
      directionX = 0;
      directionZ = 0;
    }

    const next = moveWithCollision(
      localPlayerRuntime.position,
      directionX * PLAYER_SPEED * safeDelta,
      directionZ * PLAYER_SPEED * safeDelta,
      PLAYER_RADIUS,
    );
    localPlayerRuntime.position = next;
    motion.current.moving = moving;
    motion.current.speed = moving ? PLAYER_SPEED : 0;

    if (group.current) {
      group.current.position.set(next.x, 0, next.z);
      if (moving) {
        const desiredRotation = Math.atan2(directionX, directionZ);
        const difference = Math.atan2(
          Math.sin(desiredRotation - localPlayerRuntime.rotation),
          Math.cos(desiredRotation - localPlayerRuntime.rotation),
        );
        localPlayerRuntime.rotation += difference * Math.min(1, safeDelta * 12);
        group.current.rotation.y = localPlayerRuntime.rotation;
      }
    }

    minimapClock.current += safeDelta;
    if (minimapClock.current > 0.14) {
      minimapClock.current = 0;
      useGameStore.getState().setLocalPosition({ x: next.x, z: next.z });
    }

    networkClock.current += safeDelta;
    if (networkClock.current > 0.1) {
      networkClock.current = 0;
      if (moving || wasMoving.current) {
        roomClient.sendPosition(next, localPlayerRuntime.rotation, moving);
      }
      wasMoving.current = moving;
    }
  });

  return (
    <group ref={group} position={[localPlayerRuntime.position.x, 0, localPlayerRuntime.position.z]}>
      <CharacterModel appearance={appearance} motion={motion} lod="full" />
      <NameTag name={name || DEFAULT_PLAYER_NAME} isSelf />
    </group>
  );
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
  const distanceLod = useCharacterLod(
    () =>
      group.current
        ? { x: group.current.position.x, z: group.current.position.z }
        : player.position,
    thresholds,
  );
  const lod: CharacterLod = selected ? distanceLod : 'hidden';

  useFrame((_, delta) => {
    const runtime = remoteRuntime.get(player.id);
    if (!runtime || !group.current) return;

    const safeDelta = Math.min(delta, 0.05);
    target.current.set(runtime.position.x, 0, runtime.position.z);
    group.current.position.lerp(target.current, 1 - Math.exp(-safeDelta * 12));

    const difference = Math.atan2(
      Math.sin(runtime.rotation - group.current.rotation.y),
      Math.cos(runtime.rotation - group.current.rotation.y),
    );
    group.current.rotation.y += difference * Math.min(1, safeDelta * 12);
    motion.current.moving = runtime.moving;
    motion.current.speed = runtime.moving ? PLAYER_SPEED : 0;
  });

  return (
    <group ref={group} position={[player.position.x, 0, player.position.z]}>
      <CharacterModel appearance={player.appearance} motion={motion} lod={lod} />
      {lod !== 'hidden' && <NameTag name={player.name} />}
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
