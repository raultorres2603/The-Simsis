import type { HomeItem } from '@the-simsis/game-types';
import { useEffect, useMemo } from 'react';
import { getDeliveryPlan } from '../../../../home/homeDelivery';
import { useGameStore } from '../../../../state/useGameStore';
import { useWorldStore } from '../../../../state/useWorldStore';
import { getGraphicsConfig } from '../../../settings/GraphicsConfig';
import type { HomeKit } from '../HomeFurniture';
import { Cardboard } from './cardboard';
import { DeliveryMarker } from './DeliveryMarker';
import { DeliveryWorker } from './DeliveryWorker';
import { PlaceMarks } from './PlaceMarks';

/**
 * The visit of the workers (TASK-082): the tape on the floor, the icon over the door and, from before
 * they are let in so that everything is loaded, the workers themselves.
 */
export function DeliveryScene({ items, ...kit }: HomeKit & { items: readonly HomeItem[] }) {
  const delivery = useWorldStore((state) => state.delivery);
  const times = useGameStore((state) => state.home?.delivery);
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
  // The plan is the one of the visit: what is saved and what is on order do not change while it lasts.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `times` and `items` are what it is made from
  const plan = useMemo(() => getDeliveryPlan(), [times, items]);
  const missing = delivery?.missing;
  const awaited = useMemo(() => items.filter((item) => missing?.has(item.id)), [items, missing]);
  if (!delivery || !plan) return null;

  const workers = Array.from({ length: plan.crew }, (_, index) =>
    plan.jobs.filter((job) => job.worker === index),
  );
  return (
    <>
      <PlaceMarks items={awaited} />
      {delivery.stage === 'waiting' ? <DeliveryMarker /> : null}
      {workers.map((jobs, index) =>
        jobs.length > 0 ? (
          <DeliveryWorker
            key={index}
            index={index}
            jobs={jobs}
            kit={shared}
            cardboard={cardboard.material}
            detail={detail}
            shown={characterLodDistances[1] === 0 ? 'low' : 'full'}
          />
        ) : null,
      )}
    </>
  );
}
