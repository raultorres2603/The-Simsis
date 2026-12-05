import { Gift, PartyPopper, Trophy } from 'lucide-react';
import type { MessageKey } from '@the-simsis/game-config';
import { useTranslation } from '../../state/useGameStore';

const NOTIFICATIONS: readonly {
  id: string;
  titleKey: MessageKey;
  bodyKey: MessageKey;
  icon: 'gift' | 'event' | 'mission';
}[] = [
  {
    id: 'gift',
    titleKey: 'notifications.gift.title',
    bodyKey: 'notifications.gift.body',
    icon: 'gift',
  },
  {
    id: 'event',
    titleKey: 'notifications.event.title',
    bodyKey: 'notifications.event.body',
    icon: 'event',
  },
  {
    id: 'mission',
    titleKey: 'notifications.mission.title',
    bodyKey: 'notifications.mission.body',
    icon: 'mission',
  },
];

function NotificationIcon({ kind }: { kind: 'gift' | 'event' | 'mission' }) {
  if (kind === 'gift') return <Gift size={22} aria-hidden="true" />;
  if (kind === 'event') return <PartyPopper size={22} aria-hidden="true" />;
  return <Trophy size={22} aria-hidden="true" />;
}

export function NotificationsPanel() {
  const { t } = useTranslation();

  return (
    <div className="notification-list">
      {NOTIFICATIONS.map((notification) => (
        <article key={notification.id} className="notification-card">
          <span
            className={`notification-card__icon notification-card__icon--${notification.icon}`}
            aria-hidden="true"
          >
            <NotificationIcon kind={notification.icon} />
          </span>
          <div className="notification-card__body">
            <h3 className="notification-card__title">{t(notification.titleKey)}</h3>
            <p className="notification-card__text">{t(notification.bodyKey)}</p>
          </div>
        </article>
      ))}
    </div>
  );
}
