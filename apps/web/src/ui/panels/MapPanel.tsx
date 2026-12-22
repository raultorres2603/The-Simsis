import { Building2, Coffee, House, MapPin, ShoppingBag, Trees } from 'lucide-react';
import type { MapId, MessageKey } from '@the-simsis/game-config';
import { useGameStore, useTranslation } from '../../state/useGameStore';
import { useWorldStore } from '../../state/useWorldStore';
import { NeighborhoodMap } from '../illustrations/NeighborhoodMap';

/** Places that already exist as maps. Travel between them happens at the doors and stairs. */
const PLACES: readonly {
  id: MapId;
  labelKey: MessageKey;
  icon: 'plaza' | 'mall' | 'street' | 'house';
}[] = [
  { id: 'plaza', labelKey: 'map.plaza', icon: 'plaza' },
  { id: 'mall', labelKey: 'map.mallGround', icon: 'mall' },
  { id: 'mall1', labelKey: 'map.mallFirst', icon: 'mall' },
  { id: 'street', labelKey: 'map.street', icon: 'street' },
  { id: 'house', labelKey: 'map.home', icon: 'house' },
];

const OTHER_LOCATIONS: readonly {
  id: string;
  labelKey: MessageKey;
  icon: 'cafe' | 'park';
}[] = [
  { id: 'cafe', labelKey: 'map.cafe', icon: 'cafe' },
  { id: 'park', labelKey: 'map.park', icon: 'park' },
];

const ICONS = {
  plaza: MapPin,
  mall: ShoppingBag,
  street: Building2,
  house: House,
  cafe: Coffee,
  park: Trees,
} as const;

function LocationIcon({ kind }: { kind: keyof typeof ICONS }) {
  const Icon = ICONS[kind];
  return <Icon size={18} aria-hidden="true" />;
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
                <LocationIcon kind={place.icon} />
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
