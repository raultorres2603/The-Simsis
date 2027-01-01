import { formatMoney } from '@the-simsis/game-config';
import { Coins } from 'lucide-react';
import { useEffect } from 'react';
import { useGameStore, useTranslation } from '../../state/useGameStore';

/** How long what was just earned or spent stays beside the balance. */
const CHANGE_SHOWN_MS = 2_500;

/** What was earned or spent, also while the HUD was not there, as in the home editor. */
function useCoinChange(): number {
  const coins = useGameStore((state) => state.coins);
  const change = useGameStore((state) => state.coinChange);
  const clear = useGameStore((state) => state.clearCoinChange);
  useEffect(() => {
    if (change === 0) return undefined;
    const timer = setTimeout(clear, CHANGE_SHOWN_MS);
    return () => clearTimeout(timer);
  }, [change, coins, clear]);
  return change;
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
