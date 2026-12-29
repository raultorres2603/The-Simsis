import type { ActionIcon } from '@the-simsis/game-config';
import {
  Armchair,
  Bath,
  Bed,
  Coffee,
  Droplets,
  Footprints,
  Hand,
  HandsFolded,
  MessageCircle,
  PartyPopper,
  Refrigerator,
  Sandwich,
  ShowerHead,
  Toilet,
  Trash2,
  Utensils,
  WashingMachine,
  type LucideIcon,
} from 'lucide-react';

/** One lucide component per catalog icon, shared by the action menu and the head indicator. */
export const ACTION_ICON_COMPONENTS: Record<ActionIcon, LucideIcon> = {
  Armchair,
  MessageCircle,
  Hand,
  PartyPopper,
  Hands: HandsFolded,
  Footprints,
  Bed,
  Coffee,
  Sandwich,
  Utensils,
};

/** What is done only at home (TASK-087): no other player sees it over a head. */
export const HOME_ICON_COMPONENTS = {
  Refrigerator,
  Trash: Trash2,
  Droplets,
  WashingMachine,
  Toilet,
  ShowerHead,
  Bath,
};
