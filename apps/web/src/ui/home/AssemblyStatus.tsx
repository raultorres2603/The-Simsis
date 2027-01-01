import { PLAYER_STEP_SECONDS, getFurniture } from '@the-simsis/game-config';
import { Package } from 'lucide-react';
import { useEffect, useState } from 'react';
import { stopAssembly } from '../../game/world/assembleFurniture';
import { openBoxes, stepsOf, type Assembling } from '../../home/homeAssembly';
import { useGameStore, useTranslation } from '../../state/useGameStore';
import { useWorldStore } from '../../state/useWorldStore';
import { ProgressBar } from '../components/ProgressBar';
import { Pill } from './Pill';

const STEP_MS = PLAYER_STEP_SECONDS * 1000;

/** The step a player is at, from 1. React hears about it once a step; new work is a new component. */
function useStep({ done, startedAt }: Assembling, steps: number): number {
  const now = () => Math.min(steps, done + 1 + Math.floor((Date.now() - startedAt) / STEP_MS));
  const [step, setStep] = useState(now);
  useEffect(() => {
    const rest = STEP_MS - ((Date.now() - startedAt) % STEP_MS);
    let every: ReturnType<typeof setInterval> | undefined;
    const first = setTimeout(() => {
      setStep(now());
      every = setInterval(() => setStep(now()), STEP_MS);
    }, rest + 20);
    return () => {
      clearTimeout(first);
      clearInterval(every);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `now` is made of these
  }, [done, startedAt, steps]);
  return step;
}

function Working({ work }: { work: Assembling }) {
  const { t } = useTranslation();
  const item = useGameStore((state) => state.home?.items.find((entry) => entry.id === work.itemId));
  const piece = item && getFurniture(item.sku);
  const steps = item ? stepsOf(item) : 0;
  const step = useStep(work, steps);
  if (!piece) return null;
  const name = t(piece.nameKey);
  const progress = t('assembly.progress', { step, steps });
  return (
    <Pill
      label={t('assembly.working', { name })}
      icon={<Package size={20} />}
      text={
        <>
          <p>{t('assembly.working', { name })}</p>
          <p className="home-status__detail">
            <ProgressBar value={step} max={steps} label={progress} />
            <span aria-hidden="true">{progress}</span>
          </p>
        </>
      }
    >
      {work.isMine ? (
        <button
          type="button"
          className="button button--ghost"
          aria-label={t('assembly.stopOf', { name })}
          onClick={stopAssembly}
        >
          {t('assembly.stop')}
        </button>
      ) : null}
    </Pill>
  );
}

/** At home, the boxes to put together, or how far the one in hand is (TASK-084). */
export function AssemblyStatus() {
  const { t } = useTranslation();
  const atHome = useWorldStore((state) => state.mapId === 'house');
  const work = useWorldStore((state) => state.assembling);
  const missing = useWorldStore((state) => state.delivery?.missing);
  const items = useGameStore((state) => state.home?.items);
  const openPanel = useGameStore((state) => state.openPanel);
  if (!atHome || !items) return null;
  if (work) return <Working key={`${work.itemId}${work.startedAt}`} work={work} />;
  const count = openBoxes(items, missing).length;
  if (count === 0) return null;
  const text = count === 1 ? t('assembly.count.one') : t('assembly.count.many', { count });
  return (
    <Pill
      label={t('assembly.title')}
      icon={<Package size={20} />}
      text={<p role="status">{text}</p>}
    >
      <button type="button" className="button button--primary" onClick={() => openPanel('boxes')}>
        {t('assembly.see')}
      </button>
    </Pill>
  );
}
