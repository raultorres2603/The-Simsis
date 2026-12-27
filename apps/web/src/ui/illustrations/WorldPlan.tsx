import { getWorld, type MapId, type MessageKey } from '@the-simsis/game-config';
import { useMemo } from 'react';
import type { LocalPosition } from '../../state/useGameStore';
import { useGameStore, useTranslation } from '../../state/useGameStore';
import { PLAN_VIEW, buildWorldPlan, projectToPlan, type PlanZoneKind } from './mapPlan';

const ZONE_STYLE: Record<PlanZoneKind, { fill: string; stroke: string }> = {
  shop: { fill: '#f1e2cc', stroke: '#c9ae88' },
  windows: { fill: '#e6edf2', stroke: '#9fb4c2' },
  cafe: { fill: '#e8c9a0', stroke: '#b98d55' },
  garden: { fill: '#9fcf86', stroke: '#6aa05a' },
  lounge: { fill: '#e9d4d0', stroke: '#c49c95' },
  escalator: { fill: '#c8ccd6', stroke: '#7d8394' },
  atrium: { fill: '#3b4256', stroke: '#20293c' },
  exit: { fill: '#ffd78a', stroke: '#d9a53d' },
  building: { fill: '#ecd3a4', stroke: '#b98d55' },
  road: { fill: '#b4bcc6', stroke: '#8b95a2' },
  room: { fill: '#f1e2cc', stroke: '#f1e2cc' },
  terrace: { fill: '#dcb096', stroke: '#b9866a' },
  wall: { fill: '#8d7a5c', stroke: '#8d7a5c' },
};

const LABELLED: ReadonlySet<PlanZoneKind> = new Set([
  'cafe',
  'garden',
  'atrium',
  'escalator',
  'exit',
  'building',
  'road',
  'room',
  'terrace',
]);

const PLACE_NAME: Readonly<Record<MapId, MessageKey>> = {
  plaza: 'map.plaza',
  mall: 'map.mallGround',
  mall1: 'map.mallFirst',
  street: 'map.street',
  house: 'map.home',
};

/** Top-down plan of one map. Zones come from the world catalog, the dot from the player. */
export function WorldPlan({ map, position }: { map: MapId; position: LocalPosition }) {
  const { t } = useTranslation();
  const home = useGameStore((state) => (map === 'house' ? state.home : undefined));
  const plan = useMemo(() => buildWorldPlan(getWorld(map), home ?? undefined), [map, home]);
  const marker = projectToPlan(plan.bounds, position);
  const place = t(PLACE_NAME[map]);
  const labelOnRight = marker.x < PLAN_VIEW.width / 2;

  return (
    <svg
      viewBox={`0 0 ${PLAN_VIEW.width} ${PLAN_VIEW.height}`}
      className="neighborhood-map"
      role="img"
      aria-label={t('map.planLabel', { place })}
      focusable="false"
    >
      <rect width={PLAN_VIEW.width} height={PLAN_VIEW.height} rx="24" fill="#cfe0d2" />
      <g>
        {plan.zones.map((zone) => {
          const style = ZONE_STYLE[zone.kind];
          return (
            <g key={zone.id}>
              <rect
                {...zone.rect}
                rx={zone.kind === 'wall' || zone.kind === 'room' ? 0 : 3}
                fill={style.fill}
                stroke={style.stroke}
                strokeWidth={zone.kind === 'wall' ? 0.5 : 1.5}
                data-zone={zone.kind}
              />
              {zone.labelKey && LABELLED.has(zone.kind) ? (
                <text
                  className="map-label"
                  x={zone.rect.x + zone.rect.width / 2}
                  y={zone.rect.y + zone.rect.height / 2 + 4}
                  textAnchor="middle"
                  fill={zone.kind === 'atrium' ? '#f7f1e6' : undefined}
                >
                  {t(zone.labelKey)}
                </text>
              ) : null}
            </g>
          );
        })}
        <text
          className="map-label map-label--plaza"
          x={PLAN_VIEW.width / 2}
          y="26"
          textAnchor="middle"
        >
          {place}
        </text>
      </g>

      <g className="map-player" transform={`translate(${marker.x} ${marker.y})`}>
        <circle r="13" fill="#d95f56" opacity="0.28" />
        <circle r="7" fill="#d95f56" stroke="#ffffff" strokeWidth="3" />
        <g transform={`translate(${labelOnRight ? 12 : -64} -12)`}>
          <rect width="52" height="24" rx="12" fill="#20293c" opacity="0.94" />
          <text className="map-player__label" x="26" y="16" textAnchor="middle" fill="#f7f1e6">
            {t('map.you')}
          </text>
        </g>
      </g>
    </svg>
  );
}
