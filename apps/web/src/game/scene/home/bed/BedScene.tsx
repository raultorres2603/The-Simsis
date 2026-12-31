import { useFrame } from '@react-three/fiber';
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { getFurniture } from '@the-simsis/game-config';
import type * as THREE from 'three';
import { useGameStore } from '../../../../state/useGameStore';
import { useRoomStore } from '../../../../state/useRoomStore';
import { useWorldStore } from '../../../../state/useWorldStore';
import type { DetailLevel } from '../../../settings/GraphicsConfig';
import { finishBed, type BedView } from '../../../world/bed';
import { isBedKind } from '../../bedding/blanketShape';
import { upholsteryOf } from '../../mall/MallFurnishing';
import type { MallMaterials } from '../../mall/mallMaterials';
import type { Modesty } from '../../modesty/modesty';
import { MOVE_FIRST } from '../../motion/characterMotion';
import { playerHands } from '../../playerHands';
import { clothesOf } from '../activity/wornColors';
import { deliveryClock } from '../delivery/deliveryClock';
import { HomePalette } from '../HomeFurniture';
import { slotFor, type HomeSlot } from '../homeGeometry';
import { BedStage } from './BedStage';
import { sleepers } from './sleepers';

interface Props {
  palette: HomePalette;
  detail: DetailLevel;
}

/** Everybody who is in a bed, going to it or getting up (TASK-098), of this window or of another one. */
export function BedScene(props: Props) {
  const all = useWorldStore((state) => state.beds);
  const selfId = useRoomStore((state) => state.selfId);
  return Object.entries(all).map(([playerId, view]) => (
    <Visit
      key={`${playerId}:${view.id}`}
      playerId={playerId}
      view={view}
      isSelf={playerId === selfId}
      {...props}
    />
  ));
}

/** The beds of a shop. */
export function ShopBedScene({
  materials,
  detail,
}: {
  materials: MallMaterials;
  detail: DetailLevel;
}) {
  const palette = useMemo(() => new HomePalette(materials), [materials]);
  useEffect(() => () => palette.dispose(), [palette]);
  return <BedScene palette={palette} detail={detail} />;
}

/** The colour of a bed: of its product at home, and of its place in a shop. */
function fabricOf(bedId: string): HomeSlot {
  const item = useGameStore.getState().home?.items.find((entry) => entry.id === bedId);
  const piece = item && getFurniture(item.sku);
  return piece ? slotFor(piece, 'fabric') : `fabric${upholsteryOf(bedId)}`;
}

interface VisitProps extends Props {
  playerId: string;
  view: BedView;
  isSelf: boolean;
}

function Visit({ playerId, view, isSelf, palette, detail }: VisitProps) {
  const holder = useRef<THREE.Group>(null);
  const stage = useRef<BedStage | null>(null);
  const shown = useRef<Modesty | null>(null);
  const isTold = useRef(false);
  // The rest of the view changes when they get up, and the stage goes on.
  const { bed, seatIndex, heading, clothes, plan, startedAt } = view;

  // Before the frame is drawn: the bed has just gone from the rest of the furniture.
  useLayoutEffect(() => {
    if (!isBedKind(bed.type)) return undefined;
    const made = new BedStage({
      view: { bed, seatIndex, heading, clothes },
      kind: bed.type,
      palette,
      fabric: fabricOf(bed.id),
      detail,
      colors: clothesOf(playerId, isSelf),
    });
    holder.current?.add(made.group);
    stage.current = made;
    return () => {
      stage.current = null;
      made.dispose();
      sleepers.delete(playerId);
      if (isSelf) playerHands.current = null;
      shown.current = null;
      useWorldStore.getState().setModesty(playerId, null);
    };
    // `view.id` stands for the visit: its clothes come again, equal, with each message.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view.id, bed, palette, detail, playerId, isSelf]);

  useFrame(() => {
    const { current } = stage;
    if (!current) return;
    const seconds = deliveryClock.frozenAt ?? Math.max(0, (Date.now() - startedAt) / 1000);
    const { performance, modesty } = current.update(plan, Math.min(seconds, plan.seconds));
    sleepers.set(playerId, performance);
    if (isSelf) playerHands.current = performance.work;
    if (shown.current !== modesty) {
      shown.current = modesty;
      useWorldStore.getState().setModesty(playerId, modesty);
    }
    if (!isSelf || isTold.current || seconds < plan.seconds) return;
    isTold.current = finishBed();
    // Before the avatars read the pose, as in the bathroom.
  }, MOVE_FIRST - 1);

  return <group ref={holder} />;
}
