import { HAIR_COLORS, SKIN_TONES, TOP_COLORS, paletteColor } from '@the-simsis/game-config';
import type { AvatarAppearance } from '@the-simsis/game-types';
import { useId } from 'react';

export interface AvatarPortraitProps {
  appearance: AvatarAppearance;
  className?: string;
}

function PortraitHair({ style, color }: { style: number; color: string }) {
  switch (Math.abs(Math.trunc(style)) % 5) {
    case 1:
      return (
        <g fill={color}>
          <path d="M18 28C18 18 24 13 32 13s14 5 14 15c-3-2-5-4-6-7-4 4-11 5-16 3-1 2-3 4-6 5Z" />
          {[
            [21, 22],
            [27, 17],
            [34, 16],
            [41, 20],
            [45, 27],
            [23, 29],
            [20, 33],
          ].map(([cx, cy]) => (
            <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={3.4} />
          ))}
        </g>
      );
    case 2:
      return (
        <g fill={color}>
          <ellipse cx="47" cy="33" rx="5" ry="8" />
          <path d="M18 28C18 18 24 13 32 13s14 5 14 15c-3-2-5-4-6-7-4 4-11 5-16 3-1 2-3 4-6 5Z" />
          <circle cx="45" cy="26" r="2.4" fill="#f0c75e" />
        </g>
      );
    case 3:
      return (
        <g fill={color}>
          <circle cx="32" cy="11" r="5.2" />
          <path d="M18 28C18 18 24 13 32 13s14 5 14 15c-3-2-5-4-6-7-4 4-11 5-16 3-1 2-3 4-6 5Z" />
          <circle cx="32" cy="20" r="2" fill="#f0c75e" />
        </g>
      );
    case 4:
      return (
        <g fill={color}>
          <path d="M18 28C18 18 24 13 32 13s14 5 14 15c-3-2-5-4-6-7-4 4-11 5-16 3-1 2-3 4-6 5Z" />
          <path d="M18 27c-2 6-2 12 1 17l4-2c-2-4-2-9-1-13Z" />
          <path d="M46 27c2 6 2 12-1 17l-4-2c2-4 2-9 1-13Z" />
        </g>
      );
    default:
      return (
        <g fill={color}>
          <path d="M18 28C18 18 24 13 32 13s14 5 14 15c-3-2-5-4-6-7-4 4-11 5-16 3-1 2-3 4-6 5Z" />
          <path d="M20 23c1 2 3 4 6 5l-2-6Z" />
        </g>
      );
  }
}

export function AvatarPortrait({ appearance, className }: AvatarPortraitProps) {
  const reactId = useId();
  const uid = reactId.replace(/[^a-zA-Z0-9_-]/g, '');
  const clipId = `avatar-portrait-clip-${uid}`;
  const skyId = `avatar-portrait-sky-${uid}`;

  const skin = paletteColor(SKIN_TONES, appearance.skinTone);
  const hair = paletteColor(HAIR_COLORS, appearance.hairColor);
  const top = paletteColor(TOP_COLORS, appearance.topColor);

  return (
    <svg
      viewBox="0 0 64 64"
      className={className ? `avatar-portrait ${className}` : 'avatar-portrait'}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <clipPath id={clipId}>
          <circle cx="32" cy="32" r="32" />
        </clipPath>
        <linearGradient id={skyId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#cfe6f3" />
          <stop offset="1" stopColor="#9b7bd4" />
        </linearGradient>
      </defs>

      <g clipPath={`url(#${clipId})`}>
        <rect width="64" height="64" fill={`url(#${skyId})`} />
        <circle cx="49" cy="13" r="9" fill="#f0c75e" opacity="0.35" />

        <path d="M9 64c1-13 10-20 23-20s22 7 23 20Z" fill={top} />
        <path d="M26 41h12v10H26Z" fill={skin} />
        <path d="M25 51c2 4 5 6 7 6s5-2 7-6c-2-1-4-2-7-2s-5 1-7 2Z" fill={top} opacity="0.9" />

        <circle cx="19.5" cy="31" r="3.6" fill={skin} />
        <circle cx="44.5" cy="31" r="3.6" fill={skin} />
        <ellipse cx="32" cy="29.5" rx="13.2" ry="14.6" fill={skin} />

        <PortraitHair style={appearance.hairStyle} color={hair} />

        <g>
          <ellipse cx="27" cy="30" rx="1.5" ry="1.9" fill="#2c211d" />
          <ellipse cx="37" cy="30" rx="1.5" ry="1.9" fill="#2c211d" />
          <circle cx="27.5" cy="29.4" r="0.5" fill="#fff8ec" />
          <circle cx="37.5" cy="29.4" r="0.5" fill="#fff8ec" />
          <path
            d="M24.5 26.2c1.4-1 3.3-1 4.6 0M34.9 26.2c1.4-1 3.3-1 4.6 0"
            fill="none"
            stroke="#3a2a24"
            strokeWidth="1.2"
            strokeLinecap="round"
          />
          <path
            d="M27.4 35.8c1.3 1.7 3.1 2.5 4.6 2.5s3.3-0.8 4.6-2.5"
            fill="none"
            stroke="#7a3e3e"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          <circle cx="22.5" cy="34.5" r="2.6" fill="#e9909c" opacity="0.38" />
          <circle cx="41.5" cy="34.5" r="2.6" fill="#e9909c" opacity="0.38" />
        </g>
      </g>
    </svg>
  );
}
