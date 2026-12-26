import { STARTER_STRUCTURE } from '@the-simsis/game-config';
import type { HomeItem } from '@the-simsis/game-types';
import { useEffect, useLayoutEffect, useMemo } from 'react';
import { getDeliveryPlan } from '../../../../home/homeDelivery';
import { useGameStore } from '../../../../state/useGameStore';
import { useWorldStore } from '../../../../state/useWorldStore';
import { getGraphicsConfig } from '../../../settings/GraphicsConfig';
import type { HomeKit } from '../HomeFurniture';
import { AssemblyStages } from '../assembly/AssemblyStages';
import { PlayerAssembly } from '../assembly/PlayerAssembly';
import { boxesAtHome } from '../assembly/boxes';
import { Cardboard } from './cardboard';
import { DeliveryMarker } from './DeliveryMarker';
import { DeliveryWorker } from './DeliveryWorker';
import { PlaceMarks } from './PlaceMarks';

type Props = HomeKit & { items: readonly HomeItem[] };

/** What is on order for the flat and what is in its boxes. Nothing is made while there is neither. */
export function DeliveryScene(props: Props) {
  const missing = useWorldStore((state) => state.delivery?.missing);
  const isComing = useWorldStore((state) => state.delivery !== null);
  const { items } = props;
  const boxes = useMemo(() => boxesAtHome(items, missing), [items, missing]);
  return isComing || boxes.length > 0 ? <BoxesScene {...props} boxes={boxes} /> : null;
}

/**
 * The boxes that are at home and who puts them together (TASK-084), and the visit of the workers
 * (TASK-082): the tape on the floor, the icon over the door and, from before they are let in so that
 * everything is loaded, the workers themselves.
 */
function BoxesScene({ items, boxes, ...kit }: Props & { boxes: readonly HomeItem[] }) {
  const delivery = useWorldStore((state) => state.delivery);
  const assembling = useWorldStore((state) => state.assembling);
  const structure = useGameStore((state) => state.home?.structure) ?? STARTER_STRUCTURE;
  const {
    detail,
    materialQuality: quality,
    textureScale,
    anisotropy,
    characterLodDistances,
  } = getGraphicsConfig(useGameStore((state) => state.graphics));
  const cardboard = useMemo(
    () => new Cardboard(quality, textureScale, anisotropy),
    [quality, textureScale, anisotropy],
  );
  useEffect(() => () => cardboard.dispose(), [cardboard]);
  const { library, palette } = kit;
  const shared = useMemo(() => ({ library, palette }), [library, palette]);
  const { material } = cardboard;
  const stages = useMemo(
    () => new AssemblyStages({ kit: shared, cardboard: material, detail }, { items, structure }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `show` tells it what changes later
    [shared, material, detail],
  );
  useEffect(() => () => stages.dispose(), [stages]);
  // Before anybody borrows one. Who stops or finishes gives theirs back, and it is shown as it is left.
  useLayoutEffect(() => {
    stages.show({ items, structure }, boxes);
  }, [stages, items, structure, boxes, assembling]);

  const plan = getDeliveryPlan();
  const missing = delivery?.missing;
  const awaited = useMemo(
    () => [...items.filter((item) => missing?.has(item.id)), ...boxes],
    [items, missing, boxes],
  );
  const workers = useMemo(
    () =>
      Array.from({ length: plan?.crew ?? 0 }, (_, index) =>
        plan!.jobs.filter((job) => job.worker === index),
      ),
    [plan],
  );
  return (
    <>
      <PlaceMarks items={awaited} />
      <primitive object={stages.group} />
      <PlayerAssembly stages={stages} items={items} />
      {delivery?.stage === 'waiting' ? <DeliveryMarker /> : null}
      {delivery
        ? workers.map((jobs, index) =>
            jobs.length > 0 ? (
              <DeliveryWorker
                key={index}
                index={index}
                jobs={jobs}
                items={items}
                stages={stages}
                kit={shared}
                cardboard={material}
                detail={detail}
                shown={characterLodDistances[1] === 0 ? 'low' : 'full'}
              />
            ) : null,
          )
        : null}
    </>
  );
}
