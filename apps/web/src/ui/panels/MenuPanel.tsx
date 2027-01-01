import type { MessageKey } from '@the-simsis/game-config';
import {
  Bell,
  Briefcase,
  House,
  Map,
  Settings,
  Shirt,
  ShoppingBag,
  Trophy,
  UserRound,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { requestWardrobe } from '../../game/world/homeActivity';
import { useGameStore, useTranslation, type PanelId } from '../../state/useGameStore';
import { GemBalance } from '../components/GemBalance';
import { usePanelClose } from '../components/PanelShell';
import { CameraTools } from '../hud/CameraTools';
import { useRealCounts, type RealCounts } from '../hud/realCounts';

interface MenuEntry {
  readonly id: PanelId;
  readonly labelKey: MessageKey;
  readonly icon: LucideIcon;
  /** What there is to see in it, when there is something real. */
  readonly newsOf?: (counts: RealCounts) => MessageKey | null;
}

export const MENU_ENTRIES: readonly MenuEntry[] = [
  { id: 'home', labelKey: 'menu.home', icon: House },
  { id: 'avatar', labelKey: 'menu.character', icon: Shirt },
  {
    id: 'jobs',
    labelKey: 'nav.jobs',
    icon: Briefcase,
    newsOf: ({ isJobless }) => (isJobless ? 'menu.news.jobless' : null),
  },
  { id: 'shop', labelKey: 'nav.shop', icon: ShoppingBag },
  { id: 'friends', labelKey: 'nav.friends', icon: Users },
  { id: 'map', labelKey: 'nav.map', icon: Map },
  { id: 'missions', labelKey: 'nav.missions', icon: Trophy },
  {
    id: 'notifications',
    labelKey: 'menu.notices',
    icon: Bell,
    newsOf: ({ hasDelivery }) => (hasDelivery ? 'menu.news.delivery' : null),
  },
  { id: 'account', labelKey: 'top.account', icon: UserRound },
  { id: 'settings', labelKey: 'top.settings', icon: Settings },
];

export function MenuPanel() {
  const { t } = useTranslation();
  const counts = useRealCounts();
  const closeMenu = usePanelClose();
  const openPanel = useGameStore((state) => state.openPanel);

  const open = (id: PanelId) => {
    if (id !== 'avatar') return openPanel(id);
    // The character is changed at a wardrobe (TASK-087): this walks there.
    closeMenu();
    requestWardrobe();
  };

  return (
    <div className="menu-panel">
      <ul className="menu-grid">
        {MENU_ENTRIES.map(({ id, labelKey, icon: Icon, newsOf }) => {
          const news = newsOf?.(counts) ?? null;
          return (
            <li key={id}>
              <button type="button" className="menu-entry" data-panel={id} onClick={() => open(id)}>
                <Icon size={24} aria-hidden="true" />
                <span>{t(labelKey)}</span>
                {news ? (
                  <>
                    <span className="hud-count" aria-hidden="true">
                      1
                    </span>
                    <span className="sr-only">{t(news)}</span>
                  </>
                ) : null}
              </button>
            </li>
          );
        })}
      </ul>
      <div className="menu-foot">
        <GemBalance />
        <CameraTools />
      </div>
    </div>
  );
}
