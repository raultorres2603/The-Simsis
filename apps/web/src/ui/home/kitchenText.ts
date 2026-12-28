import type { useTranslation } from '../../state/useGameStore';

type Translate = ReturnType<typeof useTranslation>['t'];

export function servingsText(t: Translate, count: number): string {
  return count === 1 ? t('kitchen.servings.one') : t('kitchen.servings.many', { count });
}

/** How long food keeps, to the minute: `25 min`, `4 h` or `3 h 20 min`. */
export function keepsText(t: Translate, milliseconds: number): string {
  const total = Math.max(1, Math.round(milliseconds / 60_000));
  const [hours, minutes] = [Math.floor(total / 60), total % 60];
  if (hours === 0) return t('kitchen.minutes', { count: minutes });
  if (minutes === 0) return t('kitchen.hours', { hours });
  return t('kitchen.hoursMinutes', { hours, minutes });
}
