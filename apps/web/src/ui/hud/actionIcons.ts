import type { ActionIcon } from '@the-simsis/game-config';
import {
  Armchair,
  Bed,
  Coffee,
  Footprints,
  Hand,
  HandsFolded,
  MessageCircle,
  PartyPopper,
  Sandwich,
  Utensils,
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
