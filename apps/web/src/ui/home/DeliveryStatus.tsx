import { requestDelivery } from '../../game/world/receiveDelivery';
import { useTranslation } from '../../state/useGameStore';
import { useWorldStore } from '../../state/useWorldStore';
import { WorkerIcon } from './WorkerIcon';

/** At home, where the workers are, and the button to let them in (TASK-082). */
export function DeliveryStatus() {
  const { t } = useTranslation();
  const atHome = useWorldStore((state) => state.mapId === 'house');
  const delivery = useWorldStore((state) => state.delivery);
  if (!atHome || !delivery) return null;
  const { stage, total, missing } = delivery;
  return (
    <section className="delivery-status" aria-label={t('delivery.title')}>
      <span className="delivery-status__icon">
        <WorkerIcon size={22} />
      </span>
      <p className="delivery-status__text" role="status">
        {t(`delivery.stage.${stage}`, { ready: total - missing.size, total })}
      </p>
      {stage === 'waiting' ? (
        <button type="button" className="button button--primary" onClick={requestDelivery}>
          {t('delivery.open')}
        </button>
      ) : null}
    </section>
  );
}
