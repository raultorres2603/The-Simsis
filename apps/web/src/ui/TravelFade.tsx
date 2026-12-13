import { useTranslation } from '../state/useGameStore';
import { useWorldStore } from '../state/useWorldStore';

/**
 * Black cover shown while the player crosses a portal or leaves a shop. It
 * announces the change to assistive tech and, under reduced motion, cuts
 * instantly (the CSS drops the transition and `fadeDurationMs` is 0).
 */
export function TravelFade() {
  const { t } = useTranslation();
  const covered = useWorldStore((state) => state.cover === 'black');
  return (
    <div
      className={`travel-fade${covered ? ' travel-fade--on' : ''}`}
      role="status"
      aria-live="polite"
    >
      <span className="travel-fade__label">{covered ? t('travel.status') : ''}</span>
    </div>
  );
}
