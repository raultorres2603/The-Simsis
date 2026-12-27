import type { useTranslation } from '../../state/useGameStore';

type Translate = ReturnType<typeof useTranslation>['t'];

/** A length of time as people say it: `45 segundos`, `1 min` or `2 min 30 s`. */
export function durationText(t: Translate, total: number): string {
  const [minutes, seconds] = [Math.floor(total / 60), Math.round(total % 60)];
  if (minutes === 0) return t('assembly.seconds', { count: seconds });
  if (seconds === 0) return t('assembly.minutes', { count: minutes });
  return t('assembly.minutesSeconds', { minutes, seconds });
}
