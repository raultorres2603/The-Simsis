import type { ComponentType } from 'react';
import type { MessageKey } from '@the-simsis/game-config';
import type { PanelId } from '../../state/useGameStore';
import { useGameStore, useTranslation } from '../../state/useGameStore';
import { PanelShell, type PanelShellProps } from '../components/PanelShell';
import { AccountPanel } from '../../auth/AccountPanel';
import { AvatarPanel } from './AvatarPanel';
import { BoxesPanel } from './BoxesPanel';
import { FriendsPanel } from './FriendsPanel';
import { HomePanel } from './HomePanel';
import { JobsPanel } from './JobsPanel';
import { KitchenPanel } from './KitchenPanel';
import { MapPanel } from './MapPanel';
import { MenuPanel } from './MenuPanel';
import { MissionsPanel } from './MissionsPanel';
import { NotificationsPanel } from './NotificationsPanel';
import { SettingsPanel } from './SettingsPanel';
import { ShopPanel } from './ShopPanel';

interface PanelMeta {
  titleKey: MessageKey;
  subtitleKey?: MessageKey;
}

const PANEL_META: Record<PanelId, PanelMeta> = {
  menu: { titleKey: 'menu.title' },
  missions: { titleKey: 'missions.title', subtitleKey: 'missions.subtitle' },
  friends: { titleKey: 'friends.title', subtitleKey: 'friends.subtitle' },
  jobs: { titleKey: 'job.title', subtitleKey: 'job.subtitle' },
  shop: { titleKey: 'shop.title', subtitleKey: 'shop.subtitle' },
  map: { titleKey: 'map.title', subtitleKey: 'map.subtitle' },
  home: { titleKey: 'home.title', subtitleKey: 'home.subtitle' },
  avatar: { titleKey: 'avatar.title', subtitleKey: 'avatar.subtitle' },
  settings: { titleKey: 'settings.title' },
  notifications: {
    titleKey: 'notifications.title',
    subtitleKey: 'notifications.subtitle',
  },
  boxes: { titleKey: 'assembly.title', subtitleKey: 'assembly.subtitle' },
  kitchen: { titleKey: 'kitchen.title', subtitleKey: 'kitchen.subtitle' },
  account: { titleKey: 'account.title', subtitleKey: 'account.subtitle' },
};

const PANEL_COMPONENTS: Record<PanelId, ComponentType> = {
  menu: MenuPanel,
  missions: MissionsPanel,
  friends: FriendsPanel,
  jobs: JobsPanel,
  shop: ShopPanel,
  map: MapPanel,
  home: HomePanel,
  avatar: AvatarPanel,
  settings: SettingsPanel,
  notifications: NotificationsPanel,
  boxes: BoxesPanel,
  kitchen: KitchenPanel,
  account: AccountPanel,
};

const PANEL_SIZES: Partial<Record<PanelId, PanelShellProps['size']>> = {
  menu: 'menu',
  avatar: 'creator',
  map: 'wide',
  shop: 'wide',
  home: 'wide',
  kitchen: 'wide',
};

export function PanelHost() {
  const { t } = useTranslation();
  const panel = useGameStore((state) => state.panel);

  if (!panel) return null;

  const meta = PANEL_META[panel];
  const PanelContent = PANEL_COMPONENTS[panel];

  return (
    <PanelShell
      title={t(meta.titleKey)}
      subtitle={meta.subtitleKey ? t(meta.subtitleKey) : undefined}
      size={PANEL_SIZES[panel]}
    >
      <PanelContent />
    </PanelShell>
  );
}
