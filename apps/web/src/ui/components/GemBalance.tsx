import { Gem } from 'lucide-react';
import { useGameStore, useTranslation } from '../../state/useGameStore';

/** The gems of the account, in the places where they matter: the menu, the shop and the job. */
export function GemBalance() {
  const { t, locale } = useTranslation();
  const gems = useGameStore((state) => state.gems);
  return (
    <p className="gem-balance">
      <Gem size={18} aria-hidden="true" />
      <span>{t('top.gems')}</span>
      <strong>{new Intl.NumberFormat(locale).format(gems)}</strong>
    </p>
  );
}
