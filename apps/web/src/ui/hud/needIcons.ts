import type { NeedId } from '@the-simsis/game-config';
import { Droplet, ShowerHead, Toilet, Utensils, Zap, type LucideIcon } from 'lucide-react';

export const NEED_ICONS: Record<NeedId, LucideIcon> = {
  hunger: Utensils,
  thirst: Droplet,
  energy: Zap,
  bladder: Toilet,
  hygiene: ShowerHead,
};
