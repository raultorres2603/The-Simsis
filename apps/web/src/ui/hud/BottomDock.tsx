import { requestWardrobe } from '../../game/world/homeActivity';
import { useGameStore, useTranslation } from '../../state/useGameStore';
import { useRoomStore } from '../../state/useRoomStore';
import { AvatarPortrait } from '../components/AvatarPortrait';
import { FRIEND_FIXTURES, UNLOCKED_STYLE_COUNT } from '../data';
import { HomeIllustration } from '../illustrations/HomeIllustration';

function MapThumbnail() {
  return (
    <svg viewBox="0 0 64 64" className="map-thumbnail" aria-hidden="true" focusable="false">
      <rect width="64" height="64" rx="14" fill="#8cb873" />
      <path d="M0 27h64v13H0Z" fill="#d8c5aa" />
      <path d="M26 0h13v64H26Z" fill="#d8c5aa" />
      <ellipse cx="32" cy="33" rx="14" ry="10" fill="#f1e2cc" />
      <circle cx="32" cy="33" r="4" fill="#66c4e6" />
      <rect x="6" y="6" width="14" height="11" rx="3" fill="#d95f56" />
      <rect x="45" y="45" width="13" height="12" rx="3" fill="#9b7bd4" />
      <circle cx="22" cy="48" r="4" fill="#5d8662" />
      <circle cx="42" cy="17" r="4" fill="#5d8662" />
      <circle cx="34" cy="36" r="3.5" fill="#d95f56" stroke="#ffffff" strokeWidth="1.6" />
    </svg>
  );
}

export function BottomDock() {
  const { t } = useTranslation();
  const appearance = useGameStore((state) => state.appearance);
  const panel = useGameStore((state) => state.panel);
  const openPanel = useGameStore((state) => state.openPanel);
  const players = useRoomStore((state) => state.players);
  const selfId = useRoomStore((state) => state.selfId);

  const neighborCount =
    FRIEND_FIXTURES.length + players.filter((player) => player.id !== selfId).length;

  const cards = [
    {
      id: 'home' as const,
      title: t('dock.home.title'),
      meta: t('dock.home.meta'),
      art: <HomeIllustration room="living" />,
    },
    {
      id: 'avatar' as const,
      title: t('dock.avatar.title'),
      meta: t('dock.avatar.meta', { count: UNLOCKED_STYLE_COUNT }),
      art: <AvatarPortrait appearance={appearance} />,
    },
    {
      id: 'map' as const,
      title: t('dock.map.title'),
      meta: t('dock.map.meta', { count: neighborCount }),
      art: <MapThumbnail />,
    },
  ];

  return (
    <div className="hud-dock">
      {cards.map((card) => (
        <button
          key={card.id}
          type="button"
          className={`dock-card dock-card--${card.id}`}
          aria-pressed={panel === card.id}
          // The character is changed at a wardrobe (TASK-087): this walks there.
          onClick={() => (card.id === 'avatar' ? requestWardrobe() : openPanel(card.id))}
        >
          <span className="dock-card__art" aria-hidden="true">
            {card.art}
          </span>
          <span className="dock-card__text">
            <span className="dock-card__title">{card.title}</span>
            <span className="dock-card__meta">{card.meta}</span>
          </span>
          <span className="sr-only">{t('dock.open')}</span>
        </button>
      ))}
    </div>
  );
}
