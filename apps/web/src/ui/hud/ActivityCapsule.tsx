import { useId, useState } from 'react';
import { useTranslation } from '../../state/useGameStore';
import { useOngoingActivities } from '../home/ongoingActivities';

/** What goes on, in one capsule, with a counter that opens the others (TASK-106). */
export function ActivityCapsule() {
  const { t } = useTranslation();
  const [current, ...others] = useOngoingActivities();
  const [areOthersOpen, setAreOthersOpen] = useState(false);
  const othersId = useId();
  if (!current) return null;
  return (
    <div className="activity-capsule">
      {areOthersOpen && others.length > 0 ? (
        <div id={othersId} className="activity-capsule__others">
          {others.map(({ id, Card }) => (
            <Card key={id} />
          ))}
        </div>
      ) : null}
      <div className="activity-capsule__current">
        <current.Card key={current.id} />
        {others.length > 0 ? (
          <button
            type="button"
            className="activity-capsule__more hud-surface"
            aria-expanded={areOthersOpen}
            aria-controls={areOthersOpen ? othersId : undefined}
            aria-label={t(areOthersOpen ? 'activity.hideOthers' : 'activity.showOthers', {
              count: others.length,
            })}
            onClick={() => setAreOthersOpen((isOpen) => !isOpen)}
          >
            +{others.length}
          </button>
        ) : null}
      </div>
    </div>
  );
}
