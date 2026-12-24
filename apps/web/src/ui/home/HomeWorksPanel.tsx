import {
  FINISH_KINDS,
  WORK_PRICES,
  finishKindKey,
  finishVariantKey,
  finishesOf,
  formatMoney,
  isPaint,
  type FinishDefinition,
  type FinishSurface,
  type WorkKind,
} from '@the-simsis/game-config';
import {
  BrickWall,
  DoorOpen,
  Grid2x2,
  Hammer,
  LampCeiling,
  PaintRoller,
  Ruler,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useState, useSyncExternalStore, type ReactNode } from 'react';
import type { HomeTool, ToolPreview } from '../../home/homeBrush';
import type { HomeEditor } from '../../home/homeEditor';
import { changeFinish, selectTool, setLookUp } from '../../home/homeTools';
import { finishPictureKey, getThumbnails, subscribeThumbnails } from '../../home/thumbnails';
import { useTranslation } from '../../state/useGameStore';
import { IconButton } from '../components/IconButton';

/** Tabs of the works (TASK-077): the walls themselves, and what covers each surface. */
type Tab = 'structure' | FinishSurface;
const TABS: readonly (readonly [Tab, LucideIcon])[] = [
  ['structure', Ruler],
  ['wall', PaintRoller],
  ['floor', Grid2x2],
  ['ceiling', LampCeiling],
];

const WORK_TOOLS = [
  ['build', BrickWall],
  ['door', DoorOpen],
  ['demolish', Hammer],
] as const satisfies readonly (readonly [WorkKind, LucideIcon])[];

/** Edges of a wall in a metre: the prices are for each one. */
const EDGES_PER_METRE = 4;

function useMeasure() {
  const { t, locale } = useTranslation();
  const money = (coins: number) => formatMoney(coins, locale);
  const number = (amount: number) =>
    new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(amount);
  return {
    money,
    workPrice: (work: WorkKind): string =>
      work === 'door'
        ? money(WORK_PRICES.door)
        : t('editor.perMetre', { price: money(WORK_PRICES[work] * EDGES_PER_METRE) }),
    finishPrice: ({ priceCoins }: FinishDefinition): string =>
      t('editor.perSquareMetre', { price: money(priceCoins) }),
    metres: (amount: number) => t('editor.measure.metres', { amount: number(amount) }),
    squareMetres: (amount: number) => t('editor.measure.squareMetres', { amount: number(amount) }),
  };
}

function usePictures(): ReadonlyMap<string, string> {
  return useSyncExternalStore(subscribeThumbnails, getThumbnails);
}

function Card({
  name,
  note,
  label,
  pressed,
  onClick,
  children,
}: {
  name: string;
  note: string;
  label: string;
  pressed: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      className="editor-card"
      aria-label={label}
      aria-pressed={pressed}
      onClick={onClick}
    >
      <span className="editor-card__art" aria-hidden="true">
        {children}
      </span>
      <span className="editor-card__name">{name}</span>
      <span className="editor-card__note">{note}</span>
    </button>
  );
}

/** The tabs and cards of the works. `modes` is the switch back to the furniture. */
export function WorksCatalog({ editor, modes }: { editor: HomeEditor; modes: ReactNode }) {
  const { t } = useTranslation();
  const { workPrice, finishPrice, money } = useMeasure();
  const pictures = usePictures();
  const [tab, setTab] = useState<Tab>('structure');
  const { tool } = editor;

  const openTab = (next: Tab) => {
    setTab(next);
    selectTool(null);
    setLookUp(next === 'ceiling');
  };

  return (
    <section className="editor-catalog" aria-label={t('editor.mode.works')}>
      <div className="editor-tabs">
        {modes}
        <div className="editor-tabs__group" role="group" aria-label={t('editor.category')}>
          {TABS.map(([id, Icon]) => (
            <button
              key={id}
              type="button"
              className="editor-tab"
              aria-pressed={tab === id}
              onClick={() => openTab(id)}
            >
              <Icon size={18} aria-hidden="true" />
              {t(`editor.works.${id}`)}
            </button>
          ))}
        </div>
      </div>
      <div className="editor-cards" key={tab}>
        {tab === 'structure'
          ? WORK_TOOLS.map(([kind, Icon]) => {
              const name = t(`editor.tool.${kind}`);
              return (
                <Card
                  key={kind}
                  name={name}
                  note={workPrice(kind)}
                  label={t('editor.pickTool', { name, price: workPrice(kind) })}
                  pressed={tool?.kind === kind}
                  onClick={() => selectTool({ kind })}
                >
                  <Icon size={34} strokeWidth={1.6} />
                </Card>
              );
            })
          : FINISH_KINDS[tab].map((kind) => {
              const [first] = finishesOf(kind);
              const chosen = tool?.kind === 'finish' && tool.finish.kind === kind;
              const finish = chosen ? tool.finish : first!;
              const picture =
                pictures.get(finishPictureKey(finish)) ?? pictures.get(finishPictureKey(first!));
              const name = t(finishKindKey(kind));
              return (
                <Card
                  key={kind}
                  name={name}
                  note={finishPrice(finish)}
                  label={t('editor.pickFinish', { name, price: money(finish.priceCoins) })}
                  pressed={chosen}
                  onClick={() =>
                    selectTool({
                      kind: 'finish',
                      finish,
                      scope: tool?.kind === 'finish' ? tool.scope : 'room',
                    })
                  }
                >
                  {picture ? (
                    <img src={picture} alt="" draggable={false} />
                  ) : (
                    <span className="editor-swatch" style={{ background: finish.colour }} />
                  )}
                </Card>
              );
            })}
      </div>
    </section>
  );
}

/** The colours or designs of the kind in hand. */
function Swatches({ finish }: { finish: FinishDefinition }) {
  const { t } = useTranslation();
  const pictures = usePictures();
  const variants = finishesOf(finish.kind);
  if (variants.length < 2) return null;
  return (
    <div className="editor-swatches" role="group" aria-label={t('editor.colour')}>
      {variants.map((variant) => {
        const picture = isPaint(variant) ? undefined : pictures.get(finishPictureKey(variant));
        const name = t(finishVariantKey(variant));
        return (
          <button
            key={variant.code}
            type="button"
            className="editor-swatch-button"
            aria-label={name}
            title={name}
            aria-pressed={variant === finish}
            onClick={() => changeFinish({ finish: variant })}
          >
            <span className="editor-swatch" style={{ background: variant.colour }}>
              {picture ? <img src={picture} alt="" draggable={false} /> : null}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function hintOf(tool: HomeTool): WorkKind | 'finish' | 'finishArea' {
  if (tool.kind !== 'finish') return tool.kind;
  return tool.scope === 'part' && tool.finish.surface !== 'wall' ? 'finishArea' : 'finish';
}

/** What the tool in hand would do where it points, or how to use it. */
function useToolText(tool: HomeTool, preview: ToolPreview | null): string {
  const { t } = useTranslation();
  const { money, metres, squareMetres } = useMeasure();
  const touch = window.matchMedia('(pointer: coarse)').matches;
  if (preview?.issue) return t(`editor.structure.${preview.issue}`);
  if (!preview) {
    const hint = t(`editor.hint.${hintOf(tool)}${touch ? 'Touch' : ''}`);
    return touch ? hint : `${hint} ${t('editor.hint.keys')}`;
  }
  const price = preview.coins > 0 ? money(preview.coins) : t('editor.total.free');
  if (preview.unit === 'door') return price;
  const measure = preview.unit === 'metres' ? metres(preview.amount) : squareMetres(preview.amount);
  return preview.room
    ? t('editor.measure.room', { room: t(`editor.room.${preview.room}`), measure, price })
    : t('editor.measure.price', { measure, price });
}

/** The tool in hand: its colours, how far it reaches, and what it would cost. */
export function WorksTools({ tool, preview }: { tool: HomeTool; preview: ToolPreview | null }) {
  const { t } = useTranslation();
  const text = useToolText(tool, preview);
  const finish = tool.kind === 'finish' ? tool.finish : null;
  const name = finish
    ? t('editor.ticket.finish', {
        kind: t(finishKindKey(finish.kind)),
        variant: t(finishVariantKey(finish)),
      })
    : t(`editor.tool.${(tool as { kind: WorkKind }).kind}`);
  return (
    <section tabIndex={-1} className="editor-tools editor-tools--works" aria-label={name}>
      <div className="editor-tools__text">
        <h2 className="editor-tools__name">{name}</h2>
        <p className={preview?.issue ? 'editor-tools__issue' : 'editor-tools__hint'} role="status">
          {text}
        </p>
      </div>
      <div className="editor-tools__actions">
        {finish ? <Swatches finish={finish} /> : null}
        {finish && tool.kind === 'finish' ? (
          <div className="segmented" role="group" aria-label={t('editor.scope')}>
            {(['room', 'part'] as const).map((scope) => (
              <button
                key={scope}
                type="button"
                className="segmented__button"
                aria-pressed={tool.scope === scope}
                onClick={() => changeFinish({ scope })}
              >
                {t(
                  scope === 'room'
                    ? 'editor.scope.room'
                    : finish.surface === 'wall'
                      ? 'editor.scope.wall'
                      : 'editor.scope.area',
                )}
              </button>
            ))}
          </div>
        ) : null}
        <IconButton label={t('editor.deselect')} onClick={() => selectTool(null)}>
          <X size={18} aria-hidden="true" />
        </IconButton>
      </div>
    </section>
  );
}
