import type { AvatarAppearance } from '@the-simsis/game-types';
import { EMPTY_EQUIPMENT, type Equipment } from '@the-simsis/game-config';
import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useRef } from 'react';
import type * as THREE from 'three';
import { useGameStore } from '../../../../state/useGameStore';
import { useRoomStore } from '../../../../state/useRoomStore';
import { useWorldStore } from '../../../../state/useWorldStore';
import { resolveCosmeticColors } from '../../../cosmetics/cosmeticVisuals';
import type { DetailLevel } from '../../../settings/GraphicsConfig';
import { finishBathroom, type BathroomView } from '../../../world/bathroom';
import { resolveCharacterTint } from '../../characterTint';
import type { Modesty } from '../../modesty/modesty';
import { MOVE_FIRST } from '../../motion/characterMotion';
import { playerHands } from '../../playerHands';
import { deliveryClock } from '../delivery/deliveryClock';
import type { HomeKit } from '../HomeFurniture';
import { BathroomStage } from './BathroomStage';
import { bathers } from './bathers';
import type { ClothesColors } from './clothes';

type Props = HomeKit & { detail: DetailLevel };

/** Everybody who uses a toilet, a shower or a bathtub (TASK-091), of this window or of another one. */
export function BathroomScene(props: Props) {
  const all = useWorldStore((state) => state.bathrooms);
  const selfId = useRoomStore((state) => state.selfId);
  return Object.entries(all).map(([playerId, view]) =>
    view.startedAt === null ? null : (
      <Visit
        key={`${playerId}:${view.id}`}
        playerId={playerId}
        view={view}
        startedAt={view.startedAt}
        isSelf={playerId === selfId}
        {...props}
      />
    ),
  );
}

/** What somebody wears, by its colours. */
function colorsOf(appearance: AvatarAppearance, equipment: Equipment): ClothesColors {
  const own = resolveCharacterTint(appearance);
  const worn = resolveCosmeticColors(appearance, equipment);
  return {
    top: worn.top ?? own.top,
    bottom: worn.bottom ?? own.bottom,
    shoes: worn.shoes ?? own.shoes,
  };
}

function clothesOf(playerId: string, isSelf: boolean): ClothesColors {
  if (isSelf) {
    const { appearance, equipment } = useGameStore.getState();
    return colorsOf(appearance, equipment);
  }
  const player = useRoomStore.getState().players.find((entry) => entry.id === playerId);
  const { appearance } = player ?? useGameStore.getState();
  return colorsOf(appearance, player?.equipment ?? EMPTY_EQUIPMENT);
}

interface VisitProps extends Props {
  playerId: string;
  view: BathroomView;
  startedAt: number;
  isSelf: boolean;
}

function Visit({ playerId, view, startedAt, isSelf, palette, detail }: VisitProps) {
  const holder = useRef<THREE.Group>(null);
  const stage = useRef<BathroomStage | null>(null);
  const shown = useRef<Modesty | null>(null);
  const isTold = useRef(false);
  const { plan, itemId, heading } = view;

  // Before the frame is drawn: a toilet that is used has just gone from the rest of the furniture.
  useLayoutEffect(() => {
    const item = useGameStore.getState().home?.items.find((entry) => entry.id === itemId);
    if (!item) return undefined;
    const colors = clothesOf(playerId, isSelf);
    const made = new BathroomStage({ plan, item, heading, palette, detail, colors });
    holder.current?.add(made.group);
    stage.current = made;
    return () => {
      stage.current = null;
      made.dispose();
      bathers.delete(playerId);
      if (isSelf) playerHands.current = null;
      shown.current = null;
      useWorldStore.getState().setModesty(playerId, null);
    };
  }, [plan, itemId, heading, palette, detail, playerId, isSelf]);

  useFrame(() => {
    const { current } = stage;
    if (!current) return;
    const seconds = deliveryClock.frozenAt ?? Math.max(0, (Date.now() - startedAt) / 1000);
    const { performance, modesty } = current.update(Math.min(seconds, plan.seconds));
    bathers.set(playerId, performance);
    if (isSelf) playerHands.current = performance.work;
    if (shown.current !== modesty) {
      shown.current = modesty;
      useWorldStore.getState().setModesty(playerId, modesty);
    }
    if (!isSelf || isTold.current || seconds < plan.seconds) return;
    isTold.current = true;
    finishBathroom();
    // Publish contacts and fixture motion before either avatar consumes the pose.
  }, MOVE_FIRST - 1);

  return <group ref={holder} />;
}
