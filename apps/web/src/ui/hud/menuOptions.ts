import {
  ACTIONS,
  getAnchoredExecution,
  type ActionIcon,
  type HomePieces,
  type MessageKey,
} from '@the-simsis/game-config';
import {
  isObjectFull,
  occupiedMessageKey,
  requestObjectAction,
} from '../../game/interactions/actionExecutor';
import { findInteractable } from '../../game/world/activeWorld';
import {
  discardDish,
  requestServing,
  requestStoring,
  requestWashing,
} from '../../game/world/homeActivity';
import { hasGoneOff, usablePieces } from '../../home/homeKitchen';
import { useGameStore, type MenuTarget } from '../../state/useGameStore';
import { useWorldStore } from '../../state/useWorldStore';

/** One choice of an action menu. */
export interface MenuOption {
  readonly id: string;
  readonly icon: ActionIcon | 'Refrigerator' | 'Trash' | 'Droplets' | 'WashingMachine';
  readonly label: MessageKey;
  /** Why it cannot be chosen now. */
  readonly blocked: MessageKey | null;
  readonly run: () => void;
}

/** Sitting, sleeping or eating somewhere. */
function seatOptions(objectId: string): MenuOption[] {
  const object = findInteractable(objectId);
  if (!object) return [];
  const held = useWorldStore.getState().heldItem;
  const heldKind = held?.status === 'held' ? held.kind : null;
  // State-aware (TASK-055): a full bed or bench says so before the player walks over. The room still
  // decides; this is only what the latest broadcasts show.
  const isFull = isObjectFull(objectId);
  return object.actions
    .filter((id) => id !== 'dine' || heldKind !== null)
    .map((id) => ({
      id,
      icon: ACTIONS[id].icon,
      label: id === 'dine' && heldKind === 'drink' ? 'actions.dineDrink' : ACTIONS[id].label,
      blocked: isFull && getAnchoredExecution(id) ? occupiedMessageKey(id) : null,
      run: () => requestObjectAction(objectId, id),
    }));
}

/** The dish on the worktop (TASK-087). */
function dishOptions(dishId: string): MenuOption[] {
  const dish = useWorldStore.getState().kitchen?.dishes.find((entry) => entry.id === dishId);
  if (!dish) return [];
  const spoiled = hasGoneOff(dish) ? ('kitchen.goneOff' as const) : null;
  return [
    {
      id: 'serve',
      icon: 'Utensils',
      label: 'kitchen.serve',
      blocked: spoiled,
      run: () => requestServing(dish),
    },
    {
      id: 'store',
      icon: 'Refrigerator',
      label: 'kitchen.store',
      blocked: spoiled ?? (usablePieces().fridge ? null : 'kitchen.error.missing-furniture'),
      run: () => requestStoring(dish),
    },
    {
      id: 'discard',
      icon: 'Trash',
      label: 'kitchen.discard',
      blocked: null,
      run: () => discardDish(dish),
    },
  ];
}

/** A dirty plate (TASK-087): by hand, or in the dishwasher when there is one. */
export function plateOptions(
  plateId: string,
  { sink, dishwasher }: HomePieces = usablePieces(),
): MenuOption[] {
  const plate = useWorldStore.getState().kitchen?.plates.find((entry) => entry.id === plateId);
  if (!plate) return [];
  return [
    {
      id: 'sink',
      icon: 'Droplets',
      label: 'kitchen.wash',
      blocked: sink ? null : 'kitchen.wash.needsSink',
      run: () => requestWashing(plate, 'sink'),
    },
    {
      id: 'dishwasher',
      icon: 'WashingMachine',
      label: 'kitchen.dishwasher',
      blocked: dishwasher ? null : 'kitchen.dishwasher.missing',
      run: () => requestWashing(plate, 'dishwasher'),
    },
  ];
}

const OPTIONS: Readonly<Record<MenuTarget['kind'], (id: string) => MenuOption[]>> = {
  object: seatOptions,
  dish: dishOptions,
  plate: (id) => plateOptions(id),
};

export function menuOptions({ kind, id }: MenuTarget): MenuOption[] {
  return OPTIONS[kind](id);
}

/** Does it, or says why not. */
export function chooseOption({ blocked, run }: MenuOption, say: (key: MessageKey) => string): void {
  const { showToast, closeActionMenu } = useGameStore.getState();
  if (blocked) {
    showToast(say(blocked));
    return;
  }
  closeActionMenu();
  run();
}
