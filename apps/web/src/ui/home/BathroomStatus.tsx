import type { BathroomAct } from '@the-simsis/game-types';
import type { BathroomStepId, MessageKey } from '@the-simsis/game-config';
import { Bath, DoorClosed, ShowerHead, Toilet, type LucideIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { cancelBathroom, finishBathroom, type BathroomView } from '../../game/world/bathroom';
import { useTranslation } from '../../state/useGameStore';
import { useRoomStore } from '../../state/useRoomStore';
import { useWorldStore } from '../../state/useWorldStore';
import { ProgressBar } from '../components/ProgressBar';
import { Pill } from './Pill';

const LOOK_MS = 400;

const DOING: Readonly<
  Record<BathroomAct, { readonly icon: LucideIcon; readonly text: MessageKey }>
> = {
  'pee-standing': { icon: Toilet, text: 'bathroom.doing.pee' },
  'pee-seated': { icon: Toilet, text: 'bathroom.doing.pee' },
  poo: { icon: Toilet, text: 'bathroom.doing.poo' },
  shower: { icon: ShowerHead, text: 'bathroom.doing.shower' },
  bath: { icon: Bath, text: 'bathroom.doing.bath' },
};

const UNDRESSING: ReadonlySet<BathroomStepId> = new Set([
  'shoes-off',
  'top-off',
  'top-down',
  'bottom-off',
  'bottom-down',
]);
const DRESSING: ReadonlySet<BathroomStepId> = new Set(['bottom-on', 'top-on', 'shoes-on']);

/** What is done `seconds` after the beginning, the step it is, and whether it may be cut short. */
export function bathroomDoing(
  { act, plan }: Pick<BathroomView, 'act' | 'plan'>,
  seconds: number,
): { text: MessageKey; canFinish: boolean; step: number } {
  const found = plan.steps.findIndex(({ to }) => seconds < to);
  const index = found < 0 ? plan.steps.length - 1 : found;
  const { id } = plan.steps[index]!;
  const step = index + 1;
  const canFinish = seconds >= plan.main.from && seconds < plan.main.to;
  if (UNDRESSING.has(id)) return { text: 'bathroom.doing.undress', canFinish, step };
  if (DRESSING.has(id)) return { text: 'bathroom.doing.dress', canFinish, step };
  return { text: DOING[act].text, canFinish, step };
}

/** The visit of the player: React hears about it when what they do changes. */
function Own({ view, startedAt }: { view: BathroomView; startedAt: number }) {
  const { t } = useTranslation();
  const now = () => bathroomDoing(view, (Date.now() - startedAt) / 1000);
  const [doing, setDoing] = useState(now);
  useEffect(() => {
    const look = () =>
      setDoing((before) => {
        const next = bathroomDoing(view, (Date.now() - startedAt) / 1000);
        return next.step === before.step && next.canFinish === before.canFinish ? before : next;
      });
    look();
    const timer = setInterval(look, LOOK_MS);
    return () => clearInterval(timer);
  }, [view, startedAt]);
  const { icon: Icon } = DOING[view.act];
  return (
    <Pill
      label={t('bathroom.title')}
      icon={<Icon size={20} />}
      text={
        <>
          <p role="status">{t(doing.text)}</p>
          <p className="home-status__detail">
            <ProgressBar value={doing.step} max={view.plan.steps.length} label={t(doing.text)} />
          </p>
        </>
      }
    >
      {doing.canFinish ? (
        <button type="button" className="button button--ghost" onClick={finishBathroom}>
          {t('bathroom.finish')}
        </button>
      ) : null}
    </Pill>
  );
}

function Waiting() {
  const { t } = useTranslation();
  return (
    <Pill
      label={t('bathroom.title')}
      icon={<DoorClosed size={20} />}
      text={<p role="status">{t('bathroom.waiting')}</p>}
    >
      <button type="button" className="button button--ghost" onClick={cancelBathroom}>
        {t('bathroom.cancel')}
      </button>
    </Pill>
  );
}

/** At home, what the player does in the bathroom, or that somebody else has closed it (TASK-091). */
export function BathroomStatus() {
  const { t } = useTranslation();
  const all = useWorldStore((state) => state.bathrooms);
  const selfId = useRoomStore((state) => state.selfId);
  const own = selfId ? all[selfId] : undefined;
  if (own) {
    return own.startedAt === null ? <Waiting /> : <Own view={own} startedAt={own.startedAt} />;
  }
  if (!Object.values(all).some(({ closedRoom }) => closedRoom !== null)) return null;
  return (
    <Pill
      label={t('bathroom.title')}
      icon={<DoorClosed size={20} />}
      text={<p role="status">{t('bathroom.occupied')}</p>}
    />
  );
}
