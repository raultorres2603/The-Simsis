import { Coffee, MapPin, Trees } from 'lucide-react';
import type { MessageKey } from '@the-simsis/game-config';
import { useGameStore, useTranslation } from '../../state/useGameStore';
import { NeighborhoodMap } from '../illustrations/NeighborhoodMap';

const OTHER_LOCATIONS: readonly {
  id: string;
  labelKey: MessageKey;
  icon: 'cafe' | 'park' | 'home';
}[] = [
  { id: 'cafe', labelKey: 'map.cafe', icon: 'cafe' },
  { id: 'park', labelKey: 'map.park', icon: 'park' },
  { id: 'home', labelKey: 'map.home', icon: 'home' },
];

function LocationIcon({ kind }: { kind: 'cafe' | 'park' | 'home' }) {
  if (kind === 'cafe') return <Coffee size={18} aria-hidden="true" />;
  if (kind === 'park') return <Trees size={18} aria-hidden="true" />;
  return <MapPin size={18} aria-hidden="true" />;
}

export function MapPanel() {
  const { t } = useTranslation();
  const localPosition = useGameStore((state) => state.localPosition);

  return (
    <div className="map-layout">
      <div className="map-figure">
        <NeighborhoodMap position={localPosition} current="plaza" />
      </div>

      <div className="map-side">
        <ul className="map-list">
          <li className="map-row map-row--current">
            <MapPin size={18} aria-hidden="true" />
            <span className="map-row__name">{t('map.plaza')}</span>
            <span className="badge badge--gold">{t('map.current')}</span>
          </li>

          {OTHER_LOCATIONS.map((location) => (
            <li key={location.id} className="map-row">
              <button type="button" className="map-row__button" disabled title={t('map.soon')}>
                <LocationIcon kind={location.icon} />
                <span className="map-row__name">{t(location.labelKey)}</span>
                <span className="badge">{t('panel.comingSoon')}</span>
              </button>
            </li>
          ))}
        </ul>

        <p className="panel-notice" role="note">
          {t('map.soon')}
        </p>
      </div>
    </div>
  );
}
