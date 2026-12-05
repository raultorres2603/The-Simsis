import { Sun } from 'lucide-react';
import { useState } from 'react';
import type { MessageKey } from '@the-simsis/game-config';
import { useTranslation } from '../../state/useGameStore';
import { HomeIllustration, type HomeRoom } from '../illustrations/HomeIllustration';

const ROOM_TABS: readonly { id: HomeRoom; labelKey: MessageKey }[] = [
  { id: 'living', labelKey: 'home.room.living' },
  { id: 'kitchen', labelKey: 'home.room.kitchen' },
  { id: 'bedroom', labelKey: 'home.room.bedroom' },
];

export function HomePanel() {
  const { t } = useTranslation();
  const [room, setRoom] = useState<HomeRoom>('living');

  return (
    <div className="home-layout">
      <div className="home-figure">
        <HomeIllustration room={room} />
      </div>

      <div className="home-side">
        <div className="tab-row" role="group" aria-label={t('home.title')}>
          {ROOM_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              className="tab-button"
              aria-pressed={room === tab.id}
              onClick={() => setRoom(tab.id)}
            >
              {t(tab.labelKey)}
            </button>
          ))}
        </div>

        <span className="badge badge--gold home-light">
          <Sun size={14} aria-hidden="true" />
          {t('home.light')}
        </span>

        <button type="button" className="button button--primary" disabled>
          {t('home.edit')}
        </button>

        <p className="panel-notice" role="note">
          {t('home.soon')}
        </p>
      </div>
    </div>
  );
}
