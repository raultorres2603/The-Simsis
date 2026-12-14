import { MALL1_WORLD, MALL_WORLD } from '@the-simsis/game-config';
import { useMemo } from 'react';
import type { LocalPosition } from '../../state/useGameStore';
import { useTranslation } from '../../state/useGameStore';
import { PLAN_VIEW, buildMallPlan, projectToPlan, type PlanZoneKind } from './mapPlan';

const ZONE_STYLE: Record<PlanZoneKind, { fill: string; stroke: string }> = {
  shop: { fill: '#f1e2cc', stroke: '#c9ae88' },
  windows: { fill: '#e6edf2', stroke: '#9fb4c2' },
  cafe: { fill: '#e8c9a0', stroke: '#b98d55' },
  garden: { fill: '#9fcf86', stroke: '#6aa05a' },
  lounge: { fill: '#e9d4d0', stroke: '#c49c95' },
  escalator: { fill: '#c8ccd6', stroke: '#7d8394' },
  atrium: { fill: '#3b4256', stroke: '#20293c' },
  exit: { fill: '#ffd78a', stroke: '#d9a53d' },
};

const LABELLED: ReadonlySet<PlanZoneKind> = new Set([
  'cafe',
  'garden',
  'atrium',
  'escalator',
  'exit',
]);

/** Top-down plan of one mall floor. Zones come from the world catalog, the dot from the player. */
export function MallPlan({ floor, position }: { floor: 0 | 1; position: LocalPosition }) {
  const { t } = useTranslation();
  const world = floor === 0 ? MALL_WORLD : MALL1_WORLD;
  const plan = useMemo(() => buildMallPlan(world), [world]);
  const marker = projectToPlan(plan.bounds, position);
  const place = t(floor === 0 ? 'map.mallGround' : 'map.mallFirst');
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
                rx="3"
                fill={style.fill}
                stroke={style.stroke}
                strokeWidth="1.5"
                data-zone={zone.kind}
              />
              {LABELLED.has(zone.kind) ? (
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
