import { getRecipe } from '@the-simsis/game-config';
import { ChefHat, Droplets } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import {
  requestCooking,
  requestServing,
  requestStoring,
  stopActivity,
} from '../../game/world/homeActivity';
import {
  cookingStep,
  dishOnWorktop,
  hasGoneOff,
  type CookingView,
  type KitchenDish,
} from '../../home/homeKitchen';
import { useTranslation } from '../../state/useGameStore';
import { useWorldStore } from '../../state/useWorldStore';
import { ProgressBar } from '../components/ProgressBar';
import { chooseOption, plateOptions } from '../hud/menuOptions';
import { servingsText } from './kitchenText';
import { usePieces } from './usePieces';

const LOOK_MS = 400;

/** The step of the recipe. React hears about it when it changes. */
function useStep(cooking: CookingView) {
  const [index, setIndex] = useState(() => cookingStep(cooking).index);
  useEffect(() => {
    if (!cooking.by) return undefined;
    const timer = setInterval(() => setIndex(cookingStep(cooking).index), LOOK_MS);
    return () => clearInterval(timer);
  }, [cooking]);
  const { steps } = getRecipe(cooking.recipeId)!;
  return { step: steps[index]!, number: index + 1, count: steps.length };
}

function Pill({
  label,
  icon,
  text,
  children,
}: {
  label: string;
  icon: ReactNode;
  text: ReactNode;
  children?: ReactNode;
}) {
  return (
    <section className="home-status__pill" aria-label={label}>
      <span className="home-status__icon" aria-hidden="true">
        {icon}
      </span>
      <div className="home-status__text">{text}</div>
      {children}
    </section>
  );
}

/** How far the dish is, with a way to stop or to go on. */
function Cooking({ cooking }: { cooking: CookingView }) {
  const { t } = useTranslation();
  const { step, number, count } = useStep(cooking);
  const name = t(getRecipe(cooking.recipeId)!.nameKey);
  const title = t('kitchen.working.title', { name, step: number, steps: count });
  if (!cooking.by) {
    return (
      <Pill
        label={t('kitchen.title')}
        icon={<ChefHat size={20} />}
        text={<p role="status">{t('kitchen.halfDone', { name })}</p>}
      >
        <button type="button" className="button button--primary" onClick={requestCooking}>
          {t('kitchen.resume')}
        </button>
      </Pill>
    );
  }
  return (
    <Pill
      label={title}
      icon={<ChefHat size={20} />}
      text={
        <>
          <p role="status">{t(`kitchen.working.${step}`)}</p>
          <p className="home-status__detail">
            <ProgressBar value={number} max={count} label={title} />
            <span aria-hidden="true">{name}</span>
          </p>
        </>
      }
    >
      {cooking.by === 'me' ? (
        <button
          type="button"
          className="button button--ghost"
          aria-label={t('kitchen.stopOf', { name })}
          onClick={stopActivity}
        >
          {t('kitchen.stop')}
        </button>
      ) : null}
    </Pill>
  );
}

/** The dish on the worktop: the same as with a right click on it. */
function Ready({ dish }: { dish: KitchenDish }) {
  const { t } = useTranslation();
  const name = t(getRecipe(dish.recipeId)!.nameKey);
  return (
    <Pill
      label={t('kitchen.onWorktop')}
      icon={<ChefHat size={20} />}
      text={
        <>
          <p>{name}</p>
          <p className="home-status__detail">{servingsText(t, dish.servings)}</p>
        </>
      }
    >
      <button type="button" className="button button--primary" onClick={() => requestServing(dish)}>
        {t('kitchen.serve')}
      </button>
      <button type="button" className="button button--ghost" onClick={() => requestStoring(dish)}>
        {t('kitchen.store')}
      </button>
    </Pill>
  );
}

/** The dirty plates: washes the first one. The menu of a plate says why there is no dishwasher. */
function DirtyPlates({ plateId, count }: { plateId: string; count: number }) {
  const { t } = useTranslation();
  // The home may be read after the kitchen, and a dishwasher can arrive at any time.
  const pieces = usePieces();
  return (
    <Pill
      label={t('kitchen.plates.actions')}
      icon={<Droplets size={20} />}
      text={<p>{count === 1 ? t('kitchen.plates.one') : t('kitchen.plates.many', { count })}</p>}
    >
      {plateOptions(plateId, pieces)
        .filter((option) => option.blocked === null)
        .map((option, index) => (
          <button
            key={option.id}
            type="button"
            className={index === 0 ? 'button button--primary' : 'button button--ghost'}
            onClick={() => chooseOption(option, t)}
          >
            {t(option.label)}
          </button>
        ))}
    </Pill>
  );
}

/** At home, what the kitchen waits for (TASK-087): one thing at a time, the most urgent first. */
export function KitchenStatus() {
  const kitchen = useWorldStore((state) => state.kitchen);
  const activity = useWorldStore((state) => state.activity);
  const isEating = useWorldStore((state) => state.heldItem !== null);
  if (!kitchen) return null;
  const { cooking, plates } = kitchen;
  if (cooking) return <Cooking cooking={cooking} />;
  if (activity || isEating) return null;
  const dish = dishOnWorktop(kitchen);
  if (dish && !hasGoneOff(dish)) return <Ready dish={dish} />;
  const [plate] = plates;
  return plate ? <DirtyPlates plateId={plate.id} count={plates.length} /> : null;
}
