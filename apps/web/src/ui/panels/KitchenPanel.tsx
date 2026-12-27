import {
  RECIPES,
  SERVING_CHOICES,
  cookSeconds,
  formatMoney,
  getRecipe,
  missingFor,
  recipeCoins,
  recipeStations,
  type HomePieces,
  type KitchenStation,
  type RecipeDefinition,
  type RecipeId,
} from '@the-simsis/game-config';
import { ArrowLeft, ChefHat, Clock3, Drumstick, Refrigerator } from 'lucide-react';
import {
  useEffect,
  useId,
  useMemo,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import {
  discardCooking,
  discardDish,
  requestCooking,
  requestServing,
  requestStoring,
} from '../../game/world/homeActivity';
import {
  dishOnWorktop,
  hasGoneOff,
  payRecipe,
  usablePieces,
  type KitchenDish,
} from '../../home/homeKitchen';
import { getThumbnails, recipePictureKey, subscribeThumbnails } from '../../home/thumbnails';
import { roomClient } from '../../net/roomClient';
import { useGameStore, useTranslation } from '../../state/useGameStore';
import { useWorldStore } from '../../state/useWorldStore';
import { usePanelClose } from '../components/PanelShell';
import { durationText } from '../home/assemblyText';
import { keepsText, servingsText } from '../home/kitchenText';

type Tab = 'cook' | 'fridge';
const TABS: readonly Tab[] = ['cook', 'fridge'];

/** What the kitchen has now, worked out again when the furniture or the visit of the workers changes. */
function usePieces(): HomePieces {
  const items = useGameStore((state) => state.home?.items);
  const missing = useWorldStore((state) => state.delivery?.missing);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `usablePieces` reads both from the stores
  return useMemo(() => usablePieces(), [items, missing]);
}

/** `la encimera, el horno y la nevera`, in the language of the player. */
function useStationList(): (stations: readonly KitchenStation[]) => string {
  const { t, locale } = useTranslation();
  return (stations) =>
    new Intl.ListFormat(locale).format(stations.map((id) => t(`kitchen.station.${id}`)));
}

function RecipePicture({ recipeId }: { recipeId: RecipeId }) {
  const pictures = useSyncExternalStore(subscribeThumbnails, getThumbnails, getThumbnails);
  const url = pictures.get(recipePictureKey(recipeId));
  return (
    <span className="recipe-picture" aria-hidden="true">
      {url ? <img src={url} alt="" draggable={false} /> : <ChefHat size={34} />}
    </span>
  );
}

function RecipeCard({
  recipe,
  missing,
  isShown,
  onChoose,
}: {
  recipe: RecipeDefinition;
  missing: readonly KitchenStation[];
  isShown: boolean;
  onChoose: () => void;
}) {
  const { t, locale } = useTranslation();
  const list = useStationList();
  const name = t(recipe.nameKey);
  const price = formatMoney(recipe.priceCoins, locale);
  return (
    <li>
      <button
        type="button"
        className="recipe-card"
        data-missing={missing.length > 0}
        aria-pressed={isShown}
        onClick={onChoose}
      >
        <RecipePicture recipeId={recipe.id} />
        <span className="recipe-card__name">{name}</span>
        <span className="recipe-card__note">
          {missing.length > 0
            ? t('kitchen.missing', { things: list(missing) })
            : t('kitchen.perServing', { price })}
        </span>
      </button>
    </li>
  );
}

/** One recipe, for how many, and what it costs. */
function RecipeOrder({
  recipe,
  missing,
  isBusy,
  onBack,
}: {
  recipe: RecipeDefinition;
  missing: readonly KitchenStation[];
  /** Another dish is in the way. */
  isBusy: boolean;
  onBack: () => void;
}) {
  const { t, locale } = useTranslation();
  const list = useStationList();
  const labelId = useId();
  const coins = useGameStore((state) => state.coins);
  const order = useWorldStore((state) => state.cookOrder);
  const [servings, setServings] = useState<number>(1);
  const total = recipeCoins(recipe, servings);
  const short = total - coins;
  const own = order?.recipeId === recipe.id ? order : null;
  const facts: readonly (readonly [string, ReactNode])[] = [
    [t('kitchen.time', { time: durationText(t, cookSeconds(recipe)) }), <Clock3 size={17} />],
    [t('kitchen.hunger', { points: recipe.hunger }), <Drumstick size={17} />],
    [
      t('kitchen.keeps', { time: keepsText(t, recipe.keepsSeconds * 1000) }),
      <Refrigerator size={17} />,
    ],
    [t('kitchen.needs', { things: list(recipeStations(recipe)) }), <ChefHat size={17} />],
  ];
  return (
    <section className="recipe-order" aria-label={t(recipe.nameKey)}>
      <button type="button" className="button button--ghost recipe-order__back" onClick={onBack}>
        <ArrowLeft size={18} aria-hidden="true" />
        {t('kitchen.back')}
      </button>
      <RecipePicture recipeId={recipe.id} />
      <h3 className="recipe-order__name">{t(recipe.nameKey)}</h3>
      <ul className="recipe-order__facts">
        {facts.map(([text, icon]) => (
          <li key={text}>
            <span aria-hidden="true">{icon}</span>
            {text}
          </li>
        ))}
      </ul>
      <div>
        <p id={labelId} className="recipe-order__label">
          {t('kitchen.servings')}
        </p>
        <div className="segmented" role="group" aria-labelledby={labelId}>
          {SERVING_CHOICES.map((choice) => (
            <button
              key={choice}
              type="button"
              className="segmented__option"
              aria-label={servingsText(t, choice)}
              aria-pressed={servings === choice}
              onClick={() => setServings(choice)}
            >
              {choice}
            </button>
          ))}
        </div>
      </div>
      <button
        type="button"
        className="button button--primary"
        disabled={missing.length > 0 || isBusy || short > 0 || order?.isWaiting === true}
        onClick={() => payRecipe(recipe, servings, (request) => roomClient.sendCookStart(request))}
      >
        {own?.isWaiting
          ? t('kitchen.paying')
          : t('kitchen.cook', { price: formatMoney(total, locale) })}
      </button>
      {missing.length > 0 ? (
        <p className="box-card__error">{t('kitchen.missing', { things: list(missing) })}</p>
      ) : short > 0 ? (
        <p className="box-card__note">
          {t('kitchen.short', { amount: formatMoney(short, locale) })}
        </p>
      ) : null}
      {own?.error ? (
        <p className="box-card__error" role="alert">
          {t(own.error)}
        </p>
      ) : null}
    </section>
  );
}

/** A dish that is paid and not done yet, or one that waits on the worktop. */
function InTheWay() {
  const { t } = useTranslation();
  const close = usePanelClose();
  const cooking = useWorldStore((state) => state.kitchen?.cooking);
  const dish = useWorldStore((state) => dishOnWorktop(state.kitchen));
  if (cooking) {
    return (
      <div className="kitchen-notice" role="note">
        <p>{t('kitchen.unfinished', { name: t(getRecipe(cooking.recipeId)!.nameKey) })}</p>
        <div className="box-card__actions">
          <button
            type="button"
            className="button button--primary"
            onClick={() => {
              close();
              requestCooking();
            }}
          >
            {t('kitchen.resume')}
          </button>
          <button type="button" className="button button--ghost" onClick={discardCooking}>
            {t('kitchen.throwUnfinished')}
          </button>
        </div>
      </div>
    );
  }
  return dish ? (
    <div className="kitchen-notice" role="note">
      <p>{t('kitchen.waiting', { name: t(getRecipe(dish.recipeId)!.nameKey) })}</p>
    </div>
  ) : null;
}

function Recipes() {
  const { t } = useTranslation();
  const pieces = usePieces();
  const isBusy = useWorldStore(
    ({ kitchen }) => !kitchen || kitchen.cooking !== null || dishOnWorktop(kitchen) !== undefined,
  );
  const [chosen, setChosen] = useState<RecipeId | null>(null);
  const possible = RECIPES.find((recipe) => missingFor(recipe, pieces).length === 0);
  const shown = getRecipe(chosen ?? possible?.id ?? RECIPES[0]!.id)!;
  return (
    <>
      <InTheWay />
      {/* On a phone the recipe takes the place of the list once it is chosen. */}
      <div className="kitchen-recipes" data-chosen={chosen !== null}>
        <ul className="recipe-grid" aria-label={t('kitchen.tab.cook')}>
          {RECIPES.map((recipe) => (
            <RecipeCard
              key={recipe.id}
              recipe={recipe}
              missing={missingFor(recipe, pieces)}
              isShown={shown === recipe}
              onChoose={() => setChosen(recipe.id)}
            />
          ))}
        </ul>
        <RecipeOrder
          key={shown.id}
          recipe={shown}
          missing={missingFor(shown, pieces)}
          isBusy={isBusy}
          onBack={() => setChosen(null)}
        />
      </div>
    </>
  );
}

const CLOCK_MS = 20_000;

/** The time, now and then: what is left of the food is said in minutes. */
function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), CLOCK_MS);
    return () => clearInterval(timer);
  }, []);
  return now;
}

function DishRow({ dish, now }: { dish: KitchenDish; now: number }) {
  const { t } = useTranslation();
  const close = usePanelClose();
  const name = t(getRecipe(dish.recipeId)!.nameKey);
  const isSpoiled = hasGoneOff(dish, now);
  const isOut = dish.place === 'worktop';
  const keeps = isSpoiled
    ? t('kitchen.goneOff')
    : t('kitchen.left', { time: keepsText(t, dish.goesOffAt - now) });
  const doIt = (what: (dish: KitchenDish) => void) => () => {
    close();
    what(dish);
  };
  return (
    <li className="dish-row" data-spoiled={isSpoiled}>
      <RecipePicture recipeId={dish.recipeId} />
      <div className="box-card__text">
        <h3 className="box-card__name">{name}</h3>
        <p className="box-card__progress">
          {servingsText(t, dish.servings)}
          {isOut ? <span className="badge badge--gold">{t('kitchen.onWorktop')}</span> : null}
        </p>
        <p className={isSpoiled ? 'box-card__error' : 'box-card__note'}>{keeps}</p>
      </div>
      <div className="box-card__actions">
        <button
          type="button"
          className="button button--primary"
          disabled={isSpoiled}
          aria-label={t('kitchen.serveOf', { name })}
          onClick={doIt(requestServing)}
        >
          {t('kitchen.serve')}
        </button>
        {isOut && !isSpoiled ? (
          <button
            type="button"
            className="button button--ghost"
            aria-label={t('kitchen.storeOf', { name })}
            onClick={doIt(requestStoring)}
          >
            {t('kitchen.store')}
          </button>
        ) : null}
        <button
          type="button"
          className="button button--ghost"
          aria-label={t('kitchen.discardOf', { name })}
          onClick={() => discardDish(dish)}
        >
          {t('kitchen.discard')}
        </button>
      </div>
    </li>
  );
}

function FridgeContents() {
  const { t } = useTranslation();
  const dishes = useWorldStore((state) => state.kitchen?.dishes) ?? [];
  const now = useNow();
  if (dishes.length === 0) return <p>{t('kitchen.empty')}</p>;
  return (
    <ul className="box-list">
      {dishes.map((dish) => (
        <DishRow key={dish.id} dish={dish} now={now} />
      ))}
    </ul>
  );
}

/** What opens from the fridge (TASK-087): the recipes, and what is inside. */
export function KitchenPanel() {
  const { t } = useTranslation();
  const id = useId();
  const [tab, setTab] = useState<Tab>('cook');
  const count = useWorldStore((state) => state.kitchen?.dishes.length ?? 0);
  const labels: Readonly<Record<Tab, string>> = {
    cook: t('kitchen.tab.cook'),
    fridge: count > 0 ? t('kitchen.tab.fridgeCount', { count }) : t('kitchen.tab.fridge'),
  };
  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>): void => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    const next = tab === 'cook' ? 'fridge' : 'cook';
    setTab(next);
    document.getElementById(`${id}-${next}`)?.focus();
  };
  return (
    <div className="kitchen-panel">
      <div className="segmented" role="tablist" aria-label={t('kitchen.title')}>
        {TABS.map((entry) => (
          <button
            key={entry}
            type="button"
            role="tab"
            id={`${id}-${entry}`}
            className="segmented__option"
            aria-selected={tab === entry}
            aria-controls={`${id}-panel`}
            tabIndex={tab === entry ? 0 : -1}
            onKeyDown={onKeyDown}
            onClick={() => setTab(entry)}
          >
            {labels[entry]}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-${tab}`}>
        {tab === 'cook' ? <Recipes /> : <FridgeContents />}
      </div>
    </div>
  );
}
