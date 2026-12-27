import {
  PLAYER_STEP_SECONDS,
  assemblyCoins,
  formatMoney,
  getFurniture,
} from '@the-simsis/game-config';
import type { HomeItem } from '@the-simsis/game-types';
import { requestAssembly } from '../../game/world/assembleFurniture';
import { callWorkers, openBoxes, stepsOf } from '../../home/homeAssembly';
import { roomClient } from '../../net/roomClient';
import { useGameStore, useTranslation } from '../../state/useGameStore';
import { useWorldStore } from '../../state/useWorldStore';
import { usePanelClose } from '../components/PanelShell';
import { ProgressBar } from '../components/ProgressBar';
import { durationText } from '../home/assemblyText';

/** A box, how much is left, and the two ways of finishing it. */
function Box({ item }: { item: HomeItem }) {
  const { t, locale } = useTranslation();
  const close = usePanelClose();
  const coins = useGameStore((state) => state.coins);
  const call = useWorldStore((state) => state.assemblyCall);
  const piece = getFurniture(item.sku)!;
  const name = t(piece.nameKey);
  const steps = stepsOf(item);
  const done = item.assembly?.done ?? 0;
  const fee = assemblyCoins(piece);
  const price = formatMoney(fee, locale);
  const time = durationText(t, (steps - done) * PLAYER_STEP_SECONDS);
  const progress =
    done === 0
      ? t('assembly.untouched', { steps, time })
      : t('assembly.left', { done, steps, time });
  const own = call?.itemId === item.id ? call : null;
  const short = fee - coins;

  return (
    <li className="box-card">
      <div className="box-card__text">
        <h3 className="box-card__name">{name}</h3>
        <p className="box-card__progress">{progress}</p>
        {done > 0 ? <ProgressBar value={done} max={steps} label={progress} /> : null}
      </div>
      <div className="box-card__actions">
        <button
          type="button"
          className="button button--primary"
          aria-label={t(done > 0 ? 'assembly.continueOf' : 'assembly.startOf', { name })}
          onClick={() => {
            close();
            requestAssembly(item.id);
          }}
        >
          {t(done > 0 ? 'assembly.continue' : 'assembly.start')}
        </button>
        <button
          type="button"
          className="button button--ghost"
          aria-label={t('assembly.callOf', { name, price })}
          disabled={short > 0 || call?.isWaiting === true}
          onClick={() => callWorkers(item, (request) => roomClient.sendAssemblyCall(request))}
        >
          {own?.isWaiting ? t('assembly.calling') : t('assembly.call', { price })}
        </button>
      </div>
      {short > 0 ? (
        <p className="box-card__note">
          {t('assembly.short', { amount: formatMoney(short, locale) })}
        </p>
      ) : null}
      {own?.error ? (
        <p className="box-card__error" role="alert">
          {t(own.error)}
        </p>
      ) : null}
    </li>
  );
}

/** The boxes that are at home (TASK-084): to put together, or to pay workers for it. */
export function BoxesPanel() {
  const { t } = useTranslation();
  const items = useGameStore((state) => state.home?.items);
  const missing = useWorldStore((state) => state.delivery?.missing);
  const boxes = items ? openBoxes(items, missing) : [];
  if (boxes.length === 0) return <p>{t('assembly.empty')}</p>;
  return (
    <ul className="box-list">
      {boxes.map((item) => (
        <Box key={item.id} item={item} />
      ))}
    </ul>
  );
}
