import {
  DEFAULT_PLAYER_NAME,
  PLAYER_RADIUS,
  PLAYER_SPEED,
  moveWithCollision,
} from '@the-simsis/game-config';
import type { AvatarAppearance, PlayerState } from '@the-simsis/game-types';
import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import * as THREE from 'three';
import { useGameStore } from '../../state/useGameStore';
import { useRoomStore } from '../../state/useRoomStore';
import { remoteRuntime } from '../../net/runtime';
import { roomClient } from '../../net/roomClient';
import { localPlayerRuntime } from '../systems/localPlayer';
import { useKeyboard } from '../systems/useKeyboard';
import { AvatarModel, NameTag, SpeechBubble, type MotionState } from './Avatar';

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

function Npc({ npc }: { npc: NpcDefinition }) {
  return (
    <group position={[npc.position[0], 0, npc.position[1]]} rotation-y={npc.rotation}>
      <AvatarModel appearance={npc.appearance} scale={npc.scale} />
      {npc.bubble && <SpeechBubble>{npc.bubble}</SpeechBubble>}
    </group>
  );
}

export function Npcs() {
  return (
    <group>
      {NPCS.map((npc) => (
        <Npc key={npc.name} npc={npc} />
      ))}
    </group>
  );
}

export function PlayerAvatar() {
  const group = useRef<THREE.Group>(null);
  const name = useGameStore((state) => state.playerName);
  const appearance = useGameStore((state) => state.appearance);
  const keys = useKeyboard();
  const motion = useRef<MotionState>({ moving: false });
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
      <AvatarModel appearance={appearance} motion={motion} />
      <NameTag name={name || DEFAULT_PLAYER_NAME} isSelf />
    </group>
  );
}

interface RemoteAvatarProps {
  player: PlayerState;
}

function RemoteAvatar({ player }: RemoteAvatarProps) {
  const group = useRef<THREE.Group>(null);
  const motion = useRef<MotionState>({ moving: false });
  const target = useRef(new THREE.Vector3(player.position.x, 0, player.position.z));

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
  });

  return (
    <group ref={group} position={[player.position.x, 0, player.position.z]}>
      <AvatarModel appearance={player.appearance} motion={motion} />
      <NameTag name={player.name} />
    </group>
  );
}

export function RemoteAvatars() {
  const players = useRoomStore((state) => state.players);
  const selfId = useRoomStore((state) => state.selfId);

  return (
    <group>
      {players
        .filter((player) => player.id !== selfId)
        .map((player) => (
          <RemoteAvatar key={player.id} player={player} />
        ))}
    </group>
  );
}
