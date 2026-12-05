import {
  BOTTOM_COLORS,
  HAIR_COLORS,
  SHOE_COLORS,
  SKIN_TONES,
  TOP_COLORS,
  paletteColor,
} from '@the-simsis/game-config';
import type { AvatarAppearance } from '@the-simsis/game-types';
import { useId } from 'react';

export interface AvatarStageProps {
  appearance: AvatarAppearance;
}

function StageHairBack({ style, color }: { style: number; color: string }) {
  switch (Math.abs(Math.trunc(style)) % 5) {
    case 2:
      return <ellipse cx="168" cy="118" rx="14" ry="32" fill={color} />;
    case 4:
      return (
        <path
          d="M82 98c-8 28-8 64 2 92l18-8c-8-24-8-52-2-74ZM158 98c8 28 8 64-2 92l-18-8c8-24 8-52 2-74Z"
          fill={color}
        />
      );
    default:
      return null;
  }
}

function StageHairFront({ style, color }: { style: number; color: string }) {
  const cap = (
    <path d="M82 108C82 76 98 62 120 62s38 14 38 46c-10-8-16-16-20-26-12 12-34 14-48 6-2 8-5 15-8 20Z" />
  );

  switch (Math.abs(Math.trunc(style)) % 5) {
    case 1:
      return (
        <g fill={color}>
          {cap}
          {[
            [88, 88],
            [100, 72],
            [116, 64],
            [134, 64],
            [150, 74],
            [160, 90],
            [84, 104],
          ].map(([cx, cy]) => (
            <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={12} />
          ))}
        </g>
      );
    case 2:
      return (
        <g fill={color}>
          {cap}
          <circle cx="160" cy="100" r="6" fill="#f0c75e" />
        </g>
      );
    case 3:
      return (
        <g fill={color}>
          {cap}
          <circle cx="120" cy="52" r="16" />
          <circle cx="120" cy="74" r="5" fill="#f0c75e" />
        </g>
      );
    case 4:
      return (
        <g fill={color}>
          {cap}
          <path d="M84 102c-3 16-2 30 2 42l10-3c-3-10-4-22-2-32Z" />
          <path d="M156 102c3 16 2 30-2 42l-10-3c3-10 4-22 2-32Z" />
        </g>
      );
    default:
      return (
        <g fill={color}>
          {cap}
          <path d="M88 88c4 6 10 10 18 12l-6-17Z" />
        </g>
      );
  }
}

export function AvatarStage({ appearance }: AvatarStageProps) {
  const reactId = useId();
  const uid = reactId.replace(/[^a-zA-Z0-9_-]/g, '');
  const clipId = `avatar-stage-clip-${uid}`;
  const skyId = `avatar-stage-sky-${uid}`;
  const floorId = `avatar-stage-floor-${uid}`;

  const skin = paletteColor(SKIN_TONES, appearance.skinTone);
  const hair = paletteColor(HAIR_COLORS, appearance.hairColor);
  const top = paletteColor(TOP_COLORS, appearance.topColor);
  const bottom = paletteColor(BOTTOM_COLORS, appearance.bottomColor);
  const shoe = paletteColor(SHOE_COLORS, appearance.shoeColor);

  return (
    <svg viewBox="0 0 240 360" className="avatar-stage" aria-hidden="true" focusable="false">
      <defs>
        <clipPath id={clipId}>
          <rect x="20" y="18" width="200" height="318" rx="98" />
        </clipPath>
        <linearGradient id={skyId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#cfe6f3" />
          <stop offset="0.55" stopColor="#e7dff2" />
          <stop offset="1" stopColor="#f1e2cc" />
        </linearGradient>
        <radialGradient id={floorId} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="#d8c5aa" stopOpacity="0.85" />
          <stop offset="1" stopColor="#d8c5aa" stopOpacity="0" />
        </radialGradient>
      </defs>

      <g clipPath={`url(#${clipId})`}>
        <rect x="20" y="18" width="200" height="318" fill={`url(#${skyId})`} />
        <circle cx="178" cy="70" r="28" fill="#f0c75e" opacity="0.45" />
        <circle cx="58" cy="112" r="7" fill="#ffffff" opacity="0.65" />
        <circle cx="72" cy="96" r="4" fill="#ffffff" opacity="0.5" />
        <ellipse cx="120" cy="322" rx="98" ry="42" fill={`url(#${floorId})`} />
        <rect x="36" y="296" width="168" height="10" rx="5" fill="#d8c5aa" opacity="0.4" />

        <StageHairBack style={appearance.hairStyle} color={hair} />

        <rect x="92" y="246" width="24" height="66" rx="12" fill={bottom} />
        <rect x="124" y="246" width="24" height="66" rx="12" fill={bottom} />
        <rect x="86" y="236" width="68" height="42" rx="18" fill={bottom} />

        <rect x="82" y="302" width="42" height="22" rx="11" fill={shoe} />
        <rect x="116" y="302" width="42" height="22" rx="11" fill={shoe} />
        <path
          d="M86 316h34M120 316h34"
          stroke="#ffffff"
          strokeWidth="3"
          strokeLinecap="round"
          opacity="0.55"
        />

        <path d="M92 148c6-14 16-21 28-21s22 7 28 21Z" fill={top} opacity="0.75" />

        <rect x="54" y="170" width="30" height="86" rx="15" fill={top} />
        <rect x="156" y="170" width="30" height="86" rx="15" fill={top} />
        <circle cx="69" cy="260" r="13" fill={skin} />
        <circle cx="171" cy="260" r="13" fill={skin} />

        <path
          d="M76 174c0-14 8-26 24-26h40c16 0 24 12 24 26l4 78c1 9-6 15-15 15H87c-9 0-16-6-15-15Z"
          fill={top}
        />
        <path d="M96 214h48l-6 26c-1 5-5 8-10 8h-16c-5 0-9-3-10-8Z" fill="#ffffff" opacity="0.16" />
        <path
          d="M108 220v24M132 220v24"
          stroke="#f1e2cc"
          strokeWidth="3"
          strokeLinecap="round"
          opacity="0.8"
        />
        <circle cx="108" cy="218" r="2.6" fill="#f1e2cc" />
        <circle cx="132" cy="218" r="2.6" fill="#f1e2cc" />
        <path
          d="M76 174c8 2 16 8 20 16M164 174c-8 2-16 8-20 16"
          stroke="#20293c"
          strokeWidth="2"
          strokeLinecap="round"
          opacity="0.16"
          fill="none"
        />

        <rect x="108" y="132" width="24" height="26" rx="9" fill={skin} />
        <circle cx="82" cy="116" r="9" fill={skin} />
        <circle cx="158" cy="116" r="9" fill={skin} />
        <ellipse cx="120" cy="110" rx="38" ry="41" fill={skin} />

        <StageHairFront style={appearance.hairStyle} color={hair} />

        <g>
          <ellipse cx="106" cy="112" rx="4.2" ry="5.1" fill="#2c211d" />
          <ellipse cx="134" cy="112" rx="4.2" ry="5.1" fill="#2c211d" />
          <circle cx="107.4" cy="110.4" r="1.4" fill="#fff8ec" />
          <circle cx="135.4" cy="110.4" r="1.4" fill="#fff8ec" />
          <path
            d="M98 102c3-2.6 7.6-2.6 10.6 0M131.4 102c3-2.6 7.6-2.6 10.6 0"
            fill="none"
            stroke="#3a2a24"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          <path
            d="M120 116c-1.4 3.2-1.4 5.2 0 6.4 1.4-1.2 1.4-3.2 0-6.4Z"
            fill="#b9744f"
            opacity="0.55"
          />
          <path
            d="M109 128c3.2 4.4 7.6 6.6 11 6.6s7.8-2.2 11-6.6"
            fill="none"
            stroke="#7a3e3e"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <circle cx="91" cy="127" r="7" fill="#e9909c" opacity="0.38" />
          <circle cx="149" cy="127" r="7" fill="#e9909c" opacity="0.38" />
        </g>
      </g>
    </svg>
  );
}
