import { useId } from 'react';

export type HomeRoom = 'living' | 'kitchen' | 'bedroom';

export interface HomeIllustrationProps {
  room: HomeRoom;
}

function LivingRoom() {
  return (
    <g>
      <ellipse cx="196" cy="198" rx="106" ry="22" fill="#7a9e7e" opacity="0.28" />
      <rect x="136" y="116" width="126" height="58" rx="16" fill="#d95f56" />
      <rect x="124" y="146" width="150" height="40" rx="14" fill="#c9554d" />
      <rect x="136" y="132" width="50" height="30" rx="10" fill="#f1e2cc" />
      <rect x="190" y="132" width="50" height="30" rx="10" fill="#f0c75e" opacity="0.9" />
      <rect x="130" y="180" width="10" height="14" rx="4" fill="#6e5b4b" />
      <rect x="258" y="180" width="10" height="14" rx="4" fill="#6e5b4b" />
      <ellipse cx="204" cy="200" rx="66" ry="13" fill="#f1e2cc" opacity="0.75" />
      <rect x="180" y="176" width="54" height="10" rx="5" fill="#8f7764" />
      <rect x="186" y="186" width="6" height="16" rx="3" fill="#6e5b4b" />
      <rect x="222" y="186" width="6" height="16" rx="3" fill="#6e5b4b" />
      <circle cx="196" cy="172" r="7" fill="#f0c75e" />
      <rect x="290" y="128" width="6" height="64" rx="3" fill="#6e5b4b" />
      <path d="M274 128h38l-8-22h-22Z" fill="#f0c75e" />
      <path
        d="M288 186c-14-8-16-26-4-38 10-9 22-4 24 8 12-2 20 8 16 18-4 12-24 16-36 12Z"
        fill="#7a9e7e"
      />
      <path
        d="M290 186c-2-16 2-28 10-36"
        stroke="#4c7052"
        strokeWidth="3"
        fill="none"
        strokeLinecap="round"
      />
    </g>
  );
}

function KitchenRoom() {
  return (
    <g>
      <rect x="36" y="70" width="120" height="52" rx="10" fill="#7a9e7e" />
      <rect x="36" y="112" width="120" height="52" rx="10" fill="#f1e2cc" />
      <rect x="48" y="82" width="42" height="28" rx="6" fill="#e7d7bd" />
      <rect x="102" y="82" width="42" height="28" rx="6" fill="#e7d7bd" />
      <rect x="86" y="76" width="20" height="4" rx="2" fill="#5e7f62" />
      <rect x="86" y="118" width="20" height="4" rx="2" fill="#b8a98f" />
      <rect x="34" y="156" width="126" height="10" rx="5" fill="#d8c5aa" />
      <rect x="48" y="166" width="36" height="42" rx="8" fill="#e0b45c" opacity="0.85" />
      <rect x="104" y="166" width="38" height="42" rx="8" fill="#c96f5b" opacity="0.8" />
      <rect x="174" y="72" width="58" height="120" rx="12" fill="#e7d7bd" />
      <rect x="182" y="84" width="42" height="48" rx="8" fill="#cfe6f3" />
      <rect x="182" y="140" width="42" height="40" rx="8" fill="#d8c5aa" />
      <circle cx="218" cy="102" r="3" fill="#20293c" />
      <ellipse cx="264" cy="190" rx="52" ry="16" fill="#8cb873" opacity="0.26" />
      <rect x="232" y="138" width="66" height="48" rx="10" fill="#f1e2cc" />
      <rect x="238" y="128" width="54" height="16" rx="8" fill="#d8c5aa" />
      <rect x="252" y="146" width="8" height="24" rx="4" fill="#8f7764" />
      <rect x="272" y="146" width="8" height="24" rx="4" fill="#8f7764" />
      <circle cx="248" cy="126" r="5" fill="#d95f56" />
      <circle cx="258" cy="122" r="5" fill="#f0c75e" />
      <path d="M286 184c-8-10-6-24 4-30 6 10 6 22-4 30Z" fill="#7a9e7e" />
    </g>
  );
}

function BedroomRoom() {
  return (
    <g>
      <ellipse cx="204" cy="200" rx="104" ry="20" fill="#9b7bd4" opacity="0.22" />
      <rect x="132" y="104" width="150" height="82" rx="16" fill="#9b7bd4" />
      <path d="M140 146h134v40H140Z" fill="#f1e2cc" />
      <path d="M148 126h54l-6 28h-48Z" fill="#ffffff" opacity="0.82" />
      <path d="M206 126h54l6 28h-54Z" fill="#f0c75e" opacity="0.8" />
      <rect x="128" y="176" width="162" height="16" rx="8" fill="#d8c5aa" />
      <rect x="134" y="190" width="10" height="16" rx="4" fill="#6e5b4b" />
      <rect x="274" y="190" width="10" height="16" rx="4" fill="#6e5b4b" />
      <rect x="62" y="150" width="44" height="42" rx="8" fill="#d8c5aa" />
      <rect x="70" y="158" width="28" height="8" rx="4" fill="#8f7764" />
      <circle cx="84" cy="178" r="4" fill="#f0c75e" />
      <rect x="74" y="126" width="6" height="24" rx="3" fill="#6e5b4b" />
      <path d="M60 126h34l-7-20H67Z" fill="#f0c75e" />
      <rect x="300" y="98" width="34" height="112" rx="10" fill="#e7d7bd" />
      <rect x="306" y="106" width="22" height="24" rx="5" fill="#f1e2cc" />
      <rect x="306" y="138" width="22" height="64" rx="5" fill="#d8c5aa" />
      <circle cx="322" cy="170" r="2.6" fill="#20293c" />
      <path d="M44 192c-9-11-8-28 3-36 8 12 8 26-3 36Z" fill="#7a9e7e" />
    </g>
  );
}

export function HomeIllustration({ room }: HomeIllustrationProps) {
  const reactId = useId();
  const uid = reactId.replace(/[^a-zA-Z0-9_-]/g, '');
  const clipId = `home-room-clip-${uid}`;
  const wallId = `home-wall-${uid}`;
  const skyId = `home-sky-${uid}`;

  return (
    <svg viewBox="0 0 360 240" className="home-illustration" aria-hidden="true" focusable="false">
      <defs>
        <clipPath id={clipId}>
          <rect x="16" y="18" width="328" height="202" rx="20" />
        </clipPath>
        <linearGradient id={wallId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f7ecda" />
          <stop offset="1" stopColor="#ead8bd" />
        </linearGradient>
        <linearGradient id={skyId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#cfe6f3" />
          <stop offset="1" stopColor="#dff0f7" />
        </linearGradient>
      </defs>

      <g clipPath={`url(#${clipId})`}>
        <rect x="16" y="18" width="328" height="202" fill={`url(#${wallId})`} />
        <rect x="16" y="164" width="328" height="56" fill="#d8c5aa" />
        <rect x="16" y="160" width="328" height="6" fill="#c7b191" opacity="0.65" />

        <rect x="38" y="44" width="86" height="76" rx="10" fill="#ffffff" opacity="0.9" />
        <rect x="44" y="50" width="74" height="64" rx="6" fill={`url(#${skyId})`} />
        <circle cx="98" cy="68" r="10" fill="#f0c75e" />
        <path d="M44 100c14-16 26-18 40-6 10 8 22 8 34 0v20H44Z" fill="#8cb873" opacity="0.8" />
        <path d="M81 50v64M44 82h74" stroke="#ffffff" strokeWidth="4" />

        <rect x="224" y="48" width="54" height="44" rx="8" fill="#ffffff" opacity="0.86" />
        <rect x="232" y="56" width="38" height="28" rx="4" fill="#9b7bd4" opacity="0.5" />
        <circle cx="251" cy="70" r="7" fill="#f0c75e" />

        {room === 'living' ? <LivingRoom /> : null}
        {room === 'kitchen' ? <KitchenRoom /> : null}
        {room === 'bedroom' ? <BedroomRoom /> : null}
      </g>
    </svg>
  );
}
