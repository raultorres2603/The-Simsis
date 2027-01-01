import type { HomeItem } from '@the-simsis/game-types';
import { useMemo, type ComponentType } from 'react';
import { openBoxes, type Assembling } from '../../home/homeAssembly';
import type { DeliveryView } from '../../home/homeDelivery';
import type { KitchenView } from '../../home/homeKitchen';
import type { BathroomViews } from '../../game/world/bathroom';
import { useGameStore } from '../../state/useGameStore';
import { useRoomStore } from '../../state/useRoomStore';
import { useWorldStore } from '../../state/useWorldStore';
import { AssemblyStatus } from './AssemblyStatus';
import { BathroomStatus } from './BathroomStatus';
import { DeliveryStatus } from './DeliveryStatus';
import { KitchenStatus } from './KitchenStatus';
import { kitchenMatter } from './kitchenMatter';

/** Why an activity is shown, from what matters most to what can wait. */
export const IMPORTANCE = ['doing', 'waits-for-player', 'others', 'chore'] as const;
export type Importance = (typeof IMPORTANCE)[number];

/** What the activities look at to know whether there is something to show. */
export interface ActivityFacts {
  readonly selfId: string | null;
  readonly delivery: DeliveryView | null;
  readonly assembling: Assembling | null;
  readonly items: readonly HomeItem[] | undefined;
  readonly kitchen: KitchenView | null;
  /** The character has the hands on something of the home, or food in them. */
  readonly isBusy: boolean;
  readonly bathrooms: BathroomViews;
}

interface OngoingActivity {
  readonly id: string;
  /** `null` while there is nothing to show. */
  readonly importanceOf: (facts: ActivityFacts) => Importance | null;
  /** One `Pill`, with how far it is and what can be done. */
  readonly Card: ComponentType;
}

/**
 * Everything that can go on at home. This is the only place to register a new one: the HUD shows the most
 * important and a counter for the rest, so one more does not fill the screen (TASK-106).
 */
export const ONGOING_ACTIVITIES: readonly OngoingActivity[] = [
  {
    id: 'bathroom',
    importanceOf: ({ bathrooms, selfId }) => {
      if (selfId && bathrooms[selfId]) return 'doing';
      const isOccupied = Object.values(bathrooms).some(({ closedRoom }) => closedRoom !== null);
      return isOccupied ? 'others' : null;
    },
    Card: BathroomStatus,
  },
  {
    id: 'kitchen',
    importanceOf: ({ kitchen, isBusy }) => {
      const matter = kitchenMatter(kitchen, isBusy);
      if (!matter) return null;
      if (matter.kind === 'plates') return 'chore';
      if (matter.kind === 'dish' || !matter.cooking.by) return 'waits-for-player';
      return matter.cooking.by === 'me' ? 'doing' : 'others';
    },
    Card: KitchenStatus,
  },
  {
    id: 'delivery',
    importanceOf: ({ delivery }) => {
      if (!delivery) return null;
      return delivery.stage === 'waiting' ? 'waits-for-player' : 'others';
    },
    Card: DeliveryStatus,
  },
  {
    id: 'assembly',
    importanceOf: ({ assembling, items, delivery }) => {
      if (!items) return null;
      if (assembling) return assembling.isMine ? 'doing' : 'others';
      return openBoxes(items, delivery?.missing).length > 0 ? 'chore' : null;
    },
    Card: AssemblyStatus,
  },
];

/** What goes on, the most important first. Those that matter the same keep the order of the list. */
export function rankActivities(facts: ActivityFacts): readonly OngoingActivity[] {
  return ONGOING_ACTIVITIES.flatMap((activity) => {
    const importance = activity.importanceOf(facts);
    return importance ? [{ activity, rank: IMPORTANCE.indexOf(importance) }] : [];
  })
    .sort((a, b) => a.rank - b.rank)
    .map(({ activity }) => activity);
}

export function useOngoingActivities(): readonly OngoingActivity[] {
  const atHome = useWorldStore((state) => state.mapId === 'house');
  const delivery = useWorldStore((state) => state.delivery);
  const assembling = useWorldStore((state) => state.assembling);
  const kitchen = useWorldStore((state) => state.kitchen);
  const isBusy = useWorldStore((state) => state.activity !== null || state.heldItem !== null);
  const bathrooms = useWorldStore((state) => state.bathrooms);
  const items = useGameStore((state) => state.home?.items);
  const selfId = useRoomStore((state) => state.selfId);
  return useMemo(
    () =>
      atHome
        ? rankActivities({ selfId, delivery, assembling, items, kitchen, isBusy, bathrooms })
        : [],
    [atHome, selfId, delivery, assembling, items, kitchen, isBusy, bathrooms],
  );
}
