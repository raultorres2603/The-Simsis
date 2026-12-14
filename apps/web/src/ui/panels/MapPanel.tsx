import { Coffee, MapPin, ShoppingBag, Trees } from 'lucide-react';
import type { MapId, MessageKey } from '@the-simsis/game-config';
import { useGameStore, useTranslation } from '../../state/useGameStore';
import { useWorldStore } from '../../state/useWorldStore';
import { NeighborhoodMap } from '../illustrations/NeighborhoodMap';

/** Places that already exist as maps. Travel between them happens at the doors and stairs. */
const PLACES: readonly { id: MapId; labelKey: MessageKey; icon: 'plaza' | 'mall' }[] = [
  { id: 'plaza', labelKey: 'map.plaza', icon: 'plaza' },
  { id: 'mall', labelKey: 'map.mallGround', icon: 'mall' },
  { id: 'mall1', labelKey: 'map.mallFirst', icon: 'mall' },
];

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
  const mapId = useWorldStore((state) => state.mapId);

  return (
    <div className="map-layout">
      <div className="map-figure">
        <NeighborhoodMap position={localPosition} current={mapId} />
      </div>

      <div className="map-side">
        <ul className="map-list">
          {PLACES.map((place) => (
            <li
              key={place.id}
              className={place.id === mapId ? 'map-row map-row--current' : 'map-row'}
              aria-current={place.id === mapId ? 'location' : undefined}
            >
              <div className="map-row__button">
                {place.icon === 'mall' ? (
                  <ShoppingBag size={18} aria-hidden="true" />
                ) : (
                  <MapPin size={18} aria-hidden="true" />
                )}
                <span className="map-row__name">{t(place.labelKey)}</span>
                {place.id === mapId ? (
                  <span className="badge badge--gold">{t('map.current')}</span>
                ) : null}
              </div>
            </li>
          ))}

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
