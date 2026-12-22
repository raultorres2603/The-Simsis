import {
  buildingSlot,
  streetDoorId,
  type MapId,
  type MessageKey,
  type TranslationParams,
  type WorldPortal,
} from '@the-simsis/game-config';
import type { HomeState } from '../../home/homeApi';

export type PortalDestination =
  | { readonly map: MapId; readonly entry: string }
  | { readonly refused: MessageKey; readonly params?: TranslationParams };

/**
 * Where a door leads for this player (TASK-073). Every door of the shared catalog is the same for
 * everyone except the ones of the street: a building opens to the people who live there, and
 * leaving home puts the player in front of their own building.
 */
export function portalDestination(
  portal: WorldPortal,
  from: MapId,
  home: HomeState | null | undefined,
): PortalDestination {
  const { map, entry } = portal.target;
  if (map !== 'street' && map !== 'house') return { map, entry };
  if (!home) return { refused: 'home.loadError' };
  const ownDoor = streetDoorId(buildingSlot(home.building));
  if (map === 'street') return { map, entry: from === 'house' ? ownDoor : entry };
  return portal.id === ownDoor
    ? { map, entry }
    : { refused: 'street.notYours', params: { building: home.building } };
}
