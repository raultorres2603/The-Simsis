import { SELECTABLE_AVATAR_OPTION_COUNT } from '@the-simsis/game-config';
import type { MessageKey, WallView } from '@the-simsis/game-config';
import type { AvatarAppearance, ConnectionStatus } from '@the-simsis/game-types';

export const WALL_VIEW_LABEL_KEYS: Record<WallView, MessageKey> = {
  baseboard: 'home.walls.baseboard',
  half: 'home.walls.half',
  full: 'home.walls.full',
};

export interface MissionReward {
  coins: number;
  xp: number;
  gems: number;
}

export interface MissionDefinition {
  id: 'greet' | 'garden' | 'coffee';
  titleKey: MessageKey;
  detailKey: MessageKey;
  current: number;
  total: number;
  rewards: MissionReward;
}

export const MISSIONS: readonly MissionDefinition[] = [
  {
    id: 'greet',
    titleKey: 'missions.greet.title',
    detailKey: 'missions.greet.detail',
    current: 2,
    total: 3,
    rewards: { coins: 1200, xp: 80, gems: 0 },
  },
  {
    id: 'garden',
    titleKey: 'missions.garden.title',
    detailKey: 'missions.garden.detail',
    current: 1,
    total: 1,
    rewards: { coins: 900, xp: 60, gems: 0 },
  },
  {
    id: 'coffee',
    titleKey: 'missions.coffee.title',
    detailKey: 'missions.coffee.detail',
    current: 0,
    total: 1,
    rewards: { coins: 0, xp: 40, gems: 1 },
  },
];

export type ShopCategory = 'clothing' | 'furniture' | 'accessories';

export type ShopIcon = 'hoodie' | 'sneakers' | 'plant' | 'lamp' | 'cap' | 'bag';

export interface ShopItem {
  id: ShopIcon;
  nameKey: MessageKey;
  category: ShopCategory;
  owned: boolean;
  icon: ShopIcon;
}

export const SHOP_ITEMS: readonly ShopItem[] = [
  {
    id: 'hoodie',
    nameKey: 'shop.item.hoodie',
    category: 'clothing',
    owned: true,
    icon: 'hoodie',
  },
  {
    id: 'sneakers',
    nameKey: 'shop.item.sneakers',
    category: 'clothing',
    owned: false,
    icon: 'sneakers',
  },
  {
    id: 'plant',
    nameKey: 'shop.item.plant',
    category: 'furniture',
    owned: true,
    icon: 'plant',
  },
  {
    id: 'lamp',
    nameKey: 'shop.item.lamp',
    category: 'furniture',
    owned: false,
    icon: 'lamp',
  },
  {
    id: 'cap',
    nameKey: 'shop.item.cap',
    category: 'accessories',
    owned: true,
    icon: 'cap',
  },
  {
    id: 'bag',
    nameKey: 'shop.item.bag',
    category: 'accessories',
    owned: false,
    icon: 'bag',
  },
];

export type FriendLocation = 'plaza' | 'cafe' | 'home';
export type FriendStatus = 'online' | 'away';

export interface FriendFixture {
  id: string;
  name: string;
  appearance: AvatarAppearance;
  location: FriendLocation;
  status: FriendStatus;
}

export const FRIEND_FIXTURES: readonly FriendFixture[] = [
  {
    id: 'laura',
    name: 'Laura',
    appearance: {
      characterModel: 'kate',
      skinTone: 1,
      hairStyle: 2,
      hairColor: 1,
      topColor: 0,
      bottomColor: 0,
      shoeColor: 0,
    },
    location: 'plaza',
    status: 'online',
  },
  {
    id: 'carlos',
    name: 'Carlos',
    appearance: {
      characterModel: 'remy',
      skinTone: 3,
      hairStyle: 1,
      hairColor: 0,
      topColor: 1,
      bottomColor: 3,
      shoeColor: 1,
    },
    location: 'plaza',
    status: 'online',
  },
  {
    id: 'marta',
    name: 'Marta',
    appearance: {
      characterModel: 'kate',
      skinTone: 2,
      hairStyle: 4,
      hairColor: 2,
      topColor: 3,
      bottomColor: 1,
      shoeColor: 3,
    },
    location: 'cafe',
    status: 'away',
  },
  {
    id: 'sofia',
    name: 'Sofía',
    appearance: {
      characterModel: 'kate',
      skinTone: 4,
      hairStyle: 0,
      hairColor: 5,
      topColor: 4,
      bottomColor: 2,
      shoeColor: 2,
    },
    location: 'home',
    status: 'away',
  },
  {
    id: 'diego',
    name: 'Diego',
    appearance: {
      characterModel: 'remy',
      skinTone: 5,
      hairStyle: 0,
      hairColor: 0,
      topColor: 6,
      bottomColor: 4,
      shoeColor: 4,
    },
    location: 'plaza',
    status: 'online',
  },
];

export const MISSION_BADGE_COUNT = 3;
export const NOTIFICATION_COUNT = 3;

/** Two character presets, the hair and facial hair styles and the five color controls (42 total). */
export const UNLOCKED_STYLE_COUNT = SELECTABLE_AVATAR_OPTION_COUNT;

/**
 * Shared textual status mapping for the HUD. `online` intentionally resolves to
 * the chat label because the top bar composes its own player-count variant.
 */
export function connectionLabelKey(status: ConnectionStatus, lastError: string | null): MessageKey {
  switch (status) {
    case 'offline':
      return 'chat.connection.offline';
    case 'connecting':
      return 'chat.connection.connecting';
    case 'online':
      return 'chat.connection.online';
    case 'reconnecting':
      return 'chat.connection.reconnecting';
    case 'error':
      return lastError === 'room-full' ? 'chat.connection.full' : 'chat.connection.error';
  }
}

export function isLocalDemoStatus(status: ConnectionStatus): boolean {
  return status === 'offline' || status === 'connecting' || status === 'reconnecting';
}
