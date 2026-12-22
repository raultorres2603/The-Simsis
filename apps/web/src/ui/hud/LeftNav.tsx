import { Briefcase, Map, ShoppingBag, Trophy, Users } from 'lucide-react';
import type { ReactNode } from 'react';
import type { MessageKey } from '@the-simsis/game-config';
import type { PanelId } from '../../state/useGameStore';
import { useGameStore, useTranslation } from '../../state/useGameStore';
import { MISSION_BADGE_COUNT } from '../data';

interface NavItem {
  id: PanelId;
  labelKey: MessageKey;
  icon: ReactNode;
  badge?: number;
}

const NAV_ITEMS: readonly NavItem[] = [
  {
    id: 'missions',
    labelKey: 'nav.missions',
    icon: <Trophy size={20} aria-hidden="true" />,
    badge: MISSION_BADGE_COUNT,
  },
  {
    id: 'jobs',
    labelKey: 'nav.jobs',
    icon: <Briefcase size={20} aria-hidden="true" />,
  },
  {
    id: 'friends',
    labelKey: 'nav.friends',
    icon: <Users size={20} aria-hidden="true" />,
  },
  {
    id: 'shop',
    labelKey: 'nav.shop',
    icon: <ShoppingBag size={20} aria-hidden="true" />,
  },
  {
    id: 'map',
    labelKey: 'nav.map',
    icon: <Map size={20} aria-hidden="true" />,
  },
];

export function LeftNav() {
  const { t } = useTranslation();
  const panel = useGameStore((state) => state.panel);
  const openPanel = useGameStore((state) => state.openPanel);
  const jobless = useGameStore((state) => state.job === null);

  return (
    <nav className="hud-leftnav">
      {NAV_ITEMS.map((item) => {
        const badge = item.id === 'jobs' && jobless ? 1 : item.badge;
        return (
          <button
            key={item.id}
            type="button"
            className="nav-button"
            aria-pressed={panel === item.id}
            onClick={() => openPanel(item.id)}
          >
            <span className="nav-button__icon">{item.icon}</span>
            <span className="nav-button__label">{t(item.labelKey)}</span>
            {badge ? <span className="nav-button__badge">{badge}</span> : null}
          </button>
        );
      })}
    </nav>
  );
}
