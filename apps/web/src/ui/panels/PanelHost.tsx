import type { ComponentType } from 'react';
import type { MessageKey } from '@the-simsis/game-config';
import type { PanelId } from '../../state/useGameStore';
import { useGameStore, useTranslation } from '../../state/useGameStore';
import { PanelShell } from '../components/PanelShell';
import { AccountPanel } from '../../auth/AccountPanel';
import { AvatarPanel } from './AvatarPanel';
import { BoxesPanel } from './BoxesPanel';
import { FriendsPanel } from './FriendsPanel';
import { HomePanel } from './HomePanel';
import { JobsPanel } from './JobsPanel';
import { KitchenPanel } from './KitchenPanel';
import { MapPanel } from './MapPanel';
import { MissionsPanel } from './MissionsPanel';
import { NotificationsPanel } from './NotificationsPanel';
import { SettingsPanel } from './SettingsPanel';
import { ShopPanel } from './ShopPanel';

interface PanelMeta {
  titleKey: MessageKey;
  subtitleKey?: MessageKey;
}

const PANEL_META: Record<PanelId, PanelMeta> = {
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

const CREATOR_PANELS: ReadonlySet<PanelId> = new Set(['avatar']);
const WIDE_PANELS: ReadonlySet<PanelId> = new Set(['map', 'shop', 'home', 'kitchen']);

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
      size={CREATOR_PANELS.has(panel) ? 'creator' : WIDE_PANELS.has(panel) ? 'wide' : 'default'}
    >
      <PanelContent />
    </PanelShell>
  );
}
