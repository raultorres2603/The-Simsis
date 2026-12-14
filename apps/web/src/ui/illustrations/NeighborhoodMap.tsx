import type { LocalPosition } from '../../state/useGameStore';
import { useTranslation } from '../../state/useGameStore';
import type { MapId } from '@the-simsis/game-config';
import { useId } from 'react';
import { MallPlan } from './MallPlan';

export interface NeighborhoodMapProps {
  position: LocalPosition;
  /** The map the player is in now; the drawing follows it. */
  current: MapId;
}

const clamp = (value: number) => Math.min(1, Math.max(-1, value));

export function NeighborhoodMap({ position, current }: NeighborhoodMapProps) {
  if (current === 'plaza') return <PlazaMap position={position} />;
  return <MallPlan floor={current === 'mall1' ? 1 : 0} position={position} />;
}

function PlazaMap({ position }: { position: LocalPosition }) {
  const { t } = useTranslation();
  const reactId = useId();
  const uid = reactId.replace(/[^a-zA-Z0-9_-]/g, '');
  const clipId = `neighborhood-map-clip-${uid}`;
  const waterId = `neighborhood-map-water-${uid}`;

  const dotX = 228 + clamp(position.x / 10) * 52;
  const dotY = 160 + clamp(position.z / 10) * 34;
  const labelOnRight = dotX < 258;
  const labelRectX = labelOnRight ? dotX + 8 : dotX - 60;
  const labelRectY = dotY - 13;

  return (
    <svg
      viewBox="0 0 460 320"
      className="neighborhood-map"
      role="img"
      aria-label={t('map.title')}
      focusable="false"
    >
      <defs>
        <clipPath id={clipId}>
          <rect x="0" y="0" width="460" height="320" rx="24" />
        </clipPath>
        <linearGradient id={waterId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#8fd8ef" />
          <stop offset="1" stopColor="#66c4e6" />
        </linearGradient>
      </defs>

      <g clipPath={`url(#${clipId})`}>
        <rect width="460" height="320" fill="#8cb873" />

        <path d="M0 132h460v52H0Z" fill="#d8c5aa" />
        <path d="M204 0h52v320h-52Z" fill="#d8c5aa" />
        <path
          d="M0 150h460M224 0v320"
          stroke="#f1e2cc"
          strokeWidth="3"
          strokeDasharray="12 10"
          opacity="0.8"
        />

        <ellipse cx="228" cy="160" rx="80" ry="56" fill="#d8c5aa" />
        <ellipse cx="228" cy="160" rx="68" ry="46" fill="#e2d2ba" />
        <circle cx="228" cy="160" r="22" fill="#ffffff" opacity="0.45" />
        <circle cx="228" cy="160" r="17" fill={`url(#${waterId})`} />
        <circle cx="228" cy="160" r="5" fill="#f1e2cc" />
        <path d="M228 148v-10M228 182v-6" stroke="#66c4e6" strokeWidth="4" strokeLinecap="round" />

        <g>
          <rect x="44" y="38" width="104" height="68" rx="10" fill="#f1e2cc" />
          <path d="M36 38h120l-16-20H52Z" fill="#d95f56" />
          <rect x="58" y="54" width="28" height="24" rx="5" fill="#cfe6f3" />
          <rect x="96" y="54" width="34" height="38" rx="5" fill="#8f7764" />
          <rect x="58" y="86" width="60" height="10" rx="5" fill="#d8c5aa" />
          <circle cx="132" cy="30" r="4" fill="#f0c75e" />
          <text className="map-label" x="96" y="124" textAnchor="middle">
            {t('map.cafe')}
          </text>
        </g>

        <g>
          <ellipse cx="100" cy="244" rx="62" ry="40" fill="#7a9e7e" />
          <circle cx="72" cy="230" r="13" fill="#5d8662" />
          <circle cx="96" cy="248" r="17" fill="#5d8662" />
          <circle cx="128" cy="232" r="12" fill="#5d8662" />
          <rect x="69" y="240" width="5" height="18" rx="2.5" fill="#6e5b4b" />
          <rect x="92" y="258" width="6" height="20" rx="3" fill="#6e5b4b" />
          <rect x="125" y="240" width="5" height="18" rx="2.5" fill="#6e5b4b" />
          <path
            d="M82 274c14-8 32-8 46 0"
            stroke="#f1e2cc"
            strokeWidth="5"
            strokeLinecap="round"
            fill="none"
          />
          <text className="map-label" x="100" y="300" textAnchor="middle">
            {t('map.park')}
          </text>
        </g>

        <g>
          <rect x="342" y="216" width="82" height="64" rx="10" fill="#f1e2cc" />
          <path d="M334 216h98l-14-24h-70Z" fill="#9b7bd4" />
          <rect x="356" y="234" width="22" height="20" rx="4" fill="#cfe6f3" />
          <rect x="390" y="234" width="18" height="46" rx="4" fill="#8f7764" />
          <rect x="354" y="264" width="24" height="16" rx="4" fill="#7a9e7e" />
          <circle cx="408" cy="206" r="4" fill="#f0c75e" />
          <text className="map-label" x="382" y="302" textAnchor="middle">
            {t('map.home')}
          </text>
        </g>

        <text className="map-label map-label--plaza" x="228" y="232" textAnchor="middle">
          {t('map.plaza')}
        </text>

        <g>
          <rect x="198" y="108" width="60" height="22" rx="11" fill="#20293c" opacity="0.92" />
          <text className="map-current" x="228" y="123" textAnchor="middle">
            {t('map.current')}
          </text>
        </g>

        <g className="map-player" transform={`translate(${dotX} ${dotY})`}>
          <circle r="13" fill="#d95f56" opacity="0.28" />
          <circle r="7" fill="#d95f56" stroke="#ffffff" strokeWidth="3" />
          <line
            x1={labelOnRight ? 7 : -7}
            y1="0"
            x2={labelOnRight ? 10 : -10}
            y2="0"
            stroke="#20293c"
            strokeWidth="2"
          />
          <g transform={`translate(${labelRectX - dotX} ${labelRectY - dotY})`}>
            <rect width="52" height="24" rx="12" fill="#20293c" opacity="0.94" />
            <text className="map-player__label" x="26" y="16" textAnchor="middle" fill="#f7f1e6">
              {t('map.you')}
            </text>
          </g>
        </g>
      </g>
    </svg>
  );
}
