import { formatMoney } from '@the-simsis/game-config';
import { Coins } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useGameStore, useTranslation } from '../../state/useGameStore';

/** How long what was just earned or spent stays beside the balance. */
const CHANGE_SHOWN_MS = 2_500;

/** What was earned or spent since the last time. Reading the balance of the account is neither. */
function useCoinChange(): number {
  const coins = useGameStore((state) => state.coins);
  const walletLoads = useGameStore((state) => state.walletLoads);
  const [seen, setSeen] = useState({ coins, walletLoads, change: 0 });
  if (coins !== seen.coins || walletLoads !== seen.walletLoads) {
    const isLoad = walletLoads !== seen.walletLoads;
    setSeen({ coins, walletLoads, change: isLoad ? 0 : coins - seen.coins });
  }
  useEffect(() => {
    if (seen.change === 0) return undefined;
    const timer = setTimeout(
      () => setSeen((now) => (now === seen ? { ...now, change: 0 } : now)),
      CHANGE_SHOWN_MS,
    );
    return () => clearTimeout(timer);
  }, [seen]);
  return seen.change;
}

/** The balance, and for a moment what changed it. */
export function MoneyReadout() {
  const { t, locale } = useTranslation();
  const coins = useGameStore((state) => state.coins);
  const change = useCoinChange();
  return (
    <div className="hud-money hud-surface" data-tip={t('top.coins')} data-changed={change !== 0}>
      <Coins size={20} aria-hidden="true" />
      <span className="sr-only">{t('top.coins')}</span>
      <span className="hud-money__value">{formatMoney(coins, locale)}</span>
      <span role="status">
        {change === 0 ? null : (
          <span className="hud-money__change" data-gain={change > 0}>
            {change > 0 ? '+' : '−'}
            {formatMoney(Math.abs(change), locale)}
          </span>
        )}
      </span>
    </div>
  );
}
