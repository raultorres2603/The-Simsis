import {
  STREET_NAME,
  UNITS_PER_BUILDING,
  WALL_VIEWS,
  buildingSlot,
  buildingsOfStreet,
  formatMoney,
  streetDoorId,
  streetOfBuilding,
  unitPosition,
} from '@the-simsis/game-config';
import { DoorOpen, MapPin, Refrigerator, Shirt, ShowerHead, Sofa, Toilet } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { requestToilet, requestWash } from '../../game/world/bathroom';
import { requestWardrobe } from '../../game/world/homeActivity';
import { travelTo } from '../../game/world/travel';
import { refreshHome, type HomeState } from '../../home/homeApi';
import { openHomeEditor } from '../../home/homeEditor';
import { usablePieces } from '../../home/homeKitchen';
import { useGameStore, useTranslation } from '../../state/useGameStore';
import { useWorldStore } from '../../state/useWorldStore';
import { WALL_VIEW_LABEL_KEYS } from '../data';

function Neighbours({ home, building }: { home: HomeState; building: number }) {
  const { t } = useTranslation();
  const titleId = `home-building-${building}`;
  return (
    <section aria-labelledby={titleId}>
      <h4 id={titleId} className="home-building__title">
        {t(building === home.building ? 'home.yourBuilding' : 'home.building', { building })}
      </h4>
      <ul className="home-building__flats">
        {Array.from({ length: UNITS_PER_BUILDING }, (_, index) => index + 1).map((unit) => {
          const mine = building === home.building && unit === home.unit;
          const resident = home.residents.find(
            (entry) => entry.building === building && entry.unit === unit,
          );
          return (
            <li key={unit} className={`home-flat${mine ? ' home-flat--mine' : ''}`}>
              <span className="home-flat__unit">{t('home.unit', unitPosition(unit))}</span>
              <span className={resident ? undefined : 'home-flat__vacant'}>
                {resident?.name ?? t('home.vacant')}
              </span>
              {mine ? <span className="badge badge--gold">{t('commons.you')}</span> : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** How the inner walls of the flat are drawn (TASK-074). */
function WallViewPicker() {
  const { t } = useTranslation();
  const wallView = useGameStore((state) => state.wallView);
  const setWallView = useGameStore((state) => state.setWallView);
  return (
    <div className="home-walls">
      <h4 id="home-walls-title" className="home-building__title">
        {t('home.walls')}
      </h4>
      <div className="segmented segmented--wrap" role="group" aria-labelledby="home-walls-title">
        {WALL_VIEWS.map((view) => (
          <button
            key={view}
            type="button"
            className="segmented__button"
            aria-pressed={wallView === view}
            onClick={() => setWallView(view)}
          >
            {t(WALL_VIEW_LABEL_KEYS[view])}
          </button>
        ))}
      </div>
      <p className="home-card__note">{t('home.walls.hint')}</p>
    </div>
  );
}

/** The way into the home editor (TASK-076), which only opens inside the flat. */
function EditHome({ atHome }: { atHome: boolean }) {
  const { t } = useTranslation();
  return (
    <div className="home-edit">
      <button
        type="button"
        className="button button--primary"
        disabled={!atHome}
        onClick={openHomeEditor}
      >
        <Sofa size={18} aria-hidden="true" />
        {t('home.edit')}
      </button>
      <p className="home-card__note">{t(atHome ? 'home.edit.hint' : 'home.edit.enterFirst')}</p>
    </div>
  );
}

/** What a right click on the furniture does (TASK-087, TASK-091), for who does not use a mouse. */
function UseHome({ atHome }: { atHome: boolean }) {
  const { t } = useTranslation();
  const closePanel = useGameStore((state) => state.closePanel);
  const openPanel = useGameStore((state) => state.openPanel);
  const showToast = useGameStore((state) => state.showToast);
  return (
    <div className="home-edit">
      <h4 className="home-building__title">{t('home.use')}</h4>
      <div className="home-card__actions">
        <button
          type="button"
          className="button button--ghost"
          disabled={!atHome}
          onClick={() => {
            closePanel();
            requestWardrobe();
          }}
        >
          <Shirt size={18} aria-hidden="true" />
          {t('wardrobe.dress')}
        </button>
        <button
          type="button"
          className="button button--ghost"
          disabled={!atHome}
          onClick={() => {
            if (usablePieces().fridge) openPanel('kitchen');
            else showToast(t('home.use.noFridge'));
          }}
        >
          <Refrigerator size={18} aria-hidden="true" />
          {t('home.use.kitchen')}
        </button>
        <button
          type="button"
          className="button button--ghost"
          disabled={!atHome}
          onClick={() => {
            closePanel();
            requestToilet();
          }}
        >
          <Toilet size={18} aria-hidden="true" />
          {t('bathroom.toilet')}
        </button>
        <button
          type="button"
          className="button button--ghost"
          disabled={!atHome}
          onClick={() => {
            closePanel();
            requestWash();
          }}
        >
          <ShowerHead size={18} aria-hidden="true" />
          {t('bathroom.wash')}
        </button>
      </div>
      {atHome ? null : <p className="home-card__note">{t('home.use.enterFirst')}</p>}
    </div>
  );
}

export function HomePanel() {
  const { t, locale } = useTranslation();
  const home = useGameStore((state) => state.home);
  const closePanel = useGameStore((state) => state.closePanel);
  const mapId = useWorldStore((state) => state.mapId);
  const [failed, setFailed] = useState(false);

  const load = useCallback(() => {
    void refreshHome().then((ok) => setFailed(!ok));
  }, []);
  useEffect(load, [load]);

  if (!home) {
    return failed ? (
      <div className="panel-notice" role="alert">
        <p>{t('home.loadError')}</p>
        <button type="button" className="button button--ghost" onClick={load}>
          {t('job.retry')}
        </button>
      </div>
    ) : (
      <p role="status">{t('home.loading')}</p>
    );
  }

  const go = (map: 'house' | 'street') => {
    closePanel();
    void travelTo(map, map === 'house' ? 'front-door' : streetDoorId(buildingSlot(home.building)));
  };

  return (
    <div className="home-layout">
      <section className="home-card" aria-labelledby="home-address">
        <h3 id="home-address" className="home-card__address">
          {t('home.address', { street: STREET_NAME, building: home.building })}
        </h3>
        <p className="home-card__unit">{t('home.unit', unitPosition(home.unit))}</p>
        <p className="home-card__size">{t('home.size', { metres: home.squareMetres })}</p>
        <dl className="home-card__rent">
          <dt>{t('home.rent')}</dt>
          <dd>{t('home.rentMonth', { amount: formatMoney(home.rentCoins, locale) })}</dd>
        </dl>
        <p className="home-card__note">{t('home.rentRule')}</p>
        <div className="home-card__actions">
          <button
            type="button"
            className="button button--primary"
            disabled={mapId === 'house'}
            onClick={() => go('house')}
          >
            <DoorOpen size={18} aria-hidden="true" />
            {t(mapId === 'house' ? 'home.here' : 'home.enter')}
          </button>
          <button
            type="button"
            className="button button--ghost"
            disabled={mapId === 'street'}
            onClick={() => go('street')}
          >
            <MapPin size={18} aria-hidden="true" />
            {t('home.goStreet')}
          </button>
        </div>
        <UseHome atHome={mapId === 'house'} />
        <WallViewPicker />
        <EditHome atHome={mapId === 'house'} />
      </section>

      <section className="home-neighbours" aria-labelledby="home-neighbours-title">
        <h3 id="home-neighbours-title" className="job-panel__heading">
          {t('home.neighbours')}
        </h3>
        {buildingsOfStreet(streetOfBuilding(home.building)).map((building) => (
          <Neighbours key={building} home={home} building={building} />
        ))}
      </section>
    </div>
  );
}
