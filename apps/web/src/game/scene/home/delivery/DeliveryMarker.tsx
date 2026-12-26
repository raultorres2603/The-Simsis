import { HOUSE_BOUNDS, HOUSE_DOOR_X } from '@the-simsis/game-config';
import { Html } from '@react-three/drei';
import { useTranslation } from '../../../../state/useGameStore';
import { WorkerIcon } from '../../../../ui/home/WorkerIcon';
import { requestDelivery } from '../../../world/receiveDelivery';

/** Over the sign of the front door. */
const HEIGHT = 3.05;

/**
 * The icon that says the workers are at the door (TASK-082). The scene is hidden from screen readers
 * and out of the tab order: `DeliveryStatus` has the same button in the HUD.
 */
export function DeliveryMarker() {
  const { t } = useTranslation();
  return (
    <Html position={[HOUSE_DOOR_X, HEIGHT, HOUSE_BOUNDS.minZ]} center zIndexRange={[70, 0]}>
      <button
        type="button"
        className="delivery-marker"
        tabIndex={-1}
        title={t('delivery.icon')}
        onClick={requestDelivery}
      >
        <WorkerIcon size={30} />
      </button>
    </Html>
  );
}
