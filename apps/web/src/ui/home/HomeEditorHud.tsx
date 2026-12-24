import {
  FURNITURE,
  FURNITURE_CATEGORIES,
  formatMoney,
  getFurniture,
  hasHomeChanges,
  resaleValue,
  type FurnitureCategory,
  type FurnitureDefinition,
} from '@the-simsis/game-config';
import type { HomeItem } from '@the-simsis/game-types';
import {
  Archive,
  Bath,
  BedDouble,
  Check,
  CookingPot,
  Flower2,
  House,
  Package,
  Redo2,
  Refrigerator,
  RotateCw,
  Save,
  Sofa,
  Tag,
  Undo2,
  X,
  LampCeiling,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import {
  buyPiece,
  cancelCarry,
  dropCarry,
  editorTicket,
  firstIssue,
  getHomeEditor,
  isNewPiece,
  nudgePiece,
  patchHomeEditor,
  removePiece,
  requestDiscard,
  selectPiece,
  selectedPiece,
  stepHistory,
  takeOutPiece,
  turnPiece,
  type HomeEditor,
} from '../../home/homeEditor';
import {
  applyToolHere,
  cancelTool,
  nudgeTool,
  setEditorMode,
  setLookUp,
} from '../../home/homeTools';
import { getThumbnails, subscribeThumbnails } from '../../home/thumbnails';
import { useGameStore, useTranslation } from '../../state/useGameStore';
import { useWorldStore } from '../../state/useWorldStore';
import { IconButton } from '../components/IconButton';
import { HomeDiscardDialog, HomeTicketDialog } from './HomeEditorDialogs';
import { WorksCatalog, WorksTools } from './HomeWorksPanel';

type Tab = FurnitureCategory | 'placed' | 'stored';

const CATEGORY_ICONS: Record<Tab, LucideIcon> = {
  living: Sofa,
  bedroom: BedDouble,
  kitchen: CookingPot,
  appliances: Refrigerator,
  bathroom: Bath,
  decor: Flower2,
  placed: House,
  stored: Package,
};

const TABS: readonly Tab[] = [...FURNITURE_CATEGORIES, 'stored', 'placed'];

const ARROWS: Readonly<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

/** Shortcuts of the editor, off while a dialog is on top or the focus needs the key itself. */
function onEditorKey(event: KeyboardEvent): void {
  const editor = getHomeEditor();
  if (!editor || editor.step !== 'edit' || document.querySelector('dialog[open]')) return;
  if (event.ctrlKey || event.metaKey) {
    const key = event.key.toLowerCase();
    if (key !== 'z' && key !== 'y') return;
    event.preventDefault();
    stepHistory(key === 'y' || event.shiftKey ? 1 : -1);
    return;
  }
  const arrow = ARROWS[event.key];
  if (editor.tool) {
    if (arrow) {
      nudgeTool(...arrow);
      // Enter has to use the tool now, not press again the card it came from.
      document.querySelector<HTMLElement>('.editor-tools')?.focus({ preventScroll: true });
    } else if (event.key === 'Escape') cancelTool();
    // On a button, Enter presses it.
    else if (event.key === 'Enter' && !(event.target instanceof HTMLButtonElement)) {
      applyToolHere();
    } else return;
    event.preventDefault();
    return;
  }
  if (arrow && editor.selectedId) {
    event.preventDefault();
    nudgePiece(...arrow);
    return;
  }
  switch (event.key) {
    case 'r':
    case 'R':
      turnPiece();
      break;
    case 'Escape':
      if (editor.carry) cancelCarry();
      else if (editor.selectedId) selectPiece(null);
      else requestDiscard();
      break;
    case 'Enter':
      // On a button, Enter presses it.
      if (!editor.carry || event.target instanceof HTMLButtonElement) return;
      dropCarry();
      break;
    case 'Delete':
    case 'Backspace':
      removePiece('store');
      break;
    default:
      return;
  }
  event.preventDefault();
}

function Card({
  piece,
  label,
  note,
  pressed,
  onClick,
}: {
  piece: FurnitureDefinition;
  label: string;
  note: string;
  pressed?: boolean;
  onClick: () => void;
}) {
  const { t } = useTranslation();
  const picture = useSyncExternalStore(subscribeThumbnails, getThumbnails).get(piece.sku);
  const Icon = CATEGORY_ICONS[piece.category];
  return (
    <button
      type="button"
      className="editor-card"
      aria-label={label}
      aria-pressed={pressed}
      onClick={onClick}
    >
      <span className="editor-card__art" aria-hidden="true">
        {picture ? <img src={picture} alt="" draggable={false} /> : <Icon size={30} />}
      </span>
      <span className="editor-card__name">{t(piece.nameKey)}</span>
      <span className="editor-card__note">{note}</span>
    </button>
  );
}

/** Furniture, or the works on the flat itself (TASK-077). */
function ModeSwitch({ mode }: { mode: HomeEditor['mode'] }) {
  const { t } = useTranslation();
  return (
    <div className="segmented editor-modes" role="group" aria-label={t('editor.mode')}>
      {(['furniture', 'works'] as const).map((id) => (
        <button
          key={id}
          type="button"
          className="segmented__button"
          aria-pressed={mode === id}
          onClick={() => setEditorMode(id)}
        >
          {t(`editor.mode.${id}`)}
        </button>
      ))}
    </div>
  );
}

function Catalog({ editor, modes }: { editor: HomeEditor; modes: ReactNode }) {
  const { t, locale } = useTranslation();
  const [tab, setTab] = useState<Tab>('living');
  const money = (coins: number) => formatMoney(coins, locale);
  const mine = (at: 'placed' | 'stored') =>
    editor.draft.filter((item) => (item.at !== null) === (at === 'placed'));
  const own = tab === 'placed' || tab === 'stored' ? mine(tab) : null;

  const ownNote = (item: HomeItem) =>
    item.paidCoins === null ? t('editor.landlord') : money(item.paidCoins);

  return (
    <section className="editor-catalog" aria-label={t('editor.category')}>
      <div className="editor-tabs">
        {modes}
        <div className="editor-tabs__group" role="group" aria-label={t('editor.category')}>
          {TABS.map((id) => {
            const Icon = CATEGORY_ICONS[id];
            const count =
              id === 'placed' || id === 'stored' ? { count: mine(id).length } : undefined;
            return (
              <button
                key={id}
                type="button"
                className="editor-tab"
                aria-pressed={tab === id}
                onClick={() => setTab(id)}
              >
                <Icon size={18} aria-hidden="true" />
                {t(`editor.category.${id}`, count)}
              </button>
            );
          })}
        </div>
      </div>
      <div className="editor-cards" key={tab}>
        {own
          ? own.map((item) => {
              const piece = getFurniture(item.sku);
              if (!piece) return null;
              const name = t(piece.nameKey);
              return (
                <Card
                  key={item.id}
                  piece={piece}
                  label={t(item.at ? 'editor.pick' : 'editor.takeOut', { name })}
                  note={ownNote(item)}
                  pressed={item.at ? editor.selectedId === item.id : undefined}
                  onClick={() => (item.at ? selectPiece(item.id) : takeOutPiece(item.id))}
                />
              );
            })
          : FURNITURE.filter((piece) => piece.category === tab).map((piece) => (
              <Card
                key={piece.sku}
                piece={piece}
                label={t('editor.buy', {
                  name: t(piece.nameKey),
                  price: money(piece.priceCoins),
                })}
                note={money(piece.priceCoins)}
                onClick={() => buyPiece(piece.sku)}
              />
            ))}
        {tab === 'stored' && own?.length === 0 ? (
          <p className="editor-empty">{t('editor.stored.empty')}</p>
        ) : null}
      </div>
    </section>
  );
}

/** What can be done with the chosen piece, and why it does not fit. */
function PieceTools({ editor }: { editor: HomeEditor }) {
  const { t, locale } = useTranslation();
  const touch = window.matchMedia('(pointer: coarse)').matches;
  const toolsRef = useRef<HTMLElement>(null);
  const placeRef = useRef<HTMLButtonElement>(null);
  const held = editor.carry?.sticky ? editor.carry.id : null;
  // Enter has to put the piece down, not press again the card it came from.
  useEffect(() => {
    if (held) placeRef.current?.focus({ preventScroll: true });
    else if (document.activeElement === document.body) {
      toolsRef.current?.focus({ preventScroll: true });
    }
  }, [held]);

  const item = selectedPiece(editor);
  const piece = item && getFurniture(item.sku);
  if (!item || !piece) return null;
  const issue = editor.carry ? editor.carry.issue : editor.issues.get(item.id);
  const isNew = isNewPiece(item);
  const value = resaleValue(item.paidCoins);
  return (
    <section
      ref={toolsRef}
      tabIndex={-1}
      className="editor-tools"
      aria-label={t('editor.selected')}
    >
      <div className="editor-tools__text">
        <h2 className="editor-tools__name">{t(piece.nameKey)}</h2>
        <p className={issue ? 'editor-tools__issue' : 'editor-tools__hint'} role="status">
          {issue
            ? t(`editor.issue.${issue}`)
            : t(`editor.hint.${editor.carry ? 'carry' : 'selected'}${touch ? 'Touch' : ''}`)}
        </p>
      </div>
      <div className="editor-tools__actions">
        {editor.carry ? (
          <button
            ref={placeRef}
            type="button"
            className="button button--primary"
            // Not `disabled`: it would lose the focus every time the piece passes over another.
            aria-disabled={issue ? true : undefined}
            onClick={dropCarry}
          >
            <Check size={18} aria-hidden="true" />
            {t('editor.place')}
          </button>
        ) : null}
        <button type="button" className="button button--ghost" onClick={turnPiece}>
          <RotateCw size={18} aria-hidden="true" />
          {t('editor.rotate')}
        </button>
        {isNew ? null : (
          <button
            type="button"
            className="button button--ghost"
            onClick={() => removePiece('store')}
          >
            <Archive size={18} aria-hidden="true" />
            {t('editor.store')}
          </button>
        )}
        {value === null ? (
          <p className="editor-tools__note">{t('editor.notSellable')}</p>
        ) : (
          <button
            type="button"
            className="button button--ghost"
            onClick={() => removePiece('sell')}
          >
            <Tag size={18} aria-hidden="true" />
            {isNew ? t('editor.return') : t('editor.sell', { price: formatMoney(value, locale) })}
          </button>
        )}
        <IconButton
          label={t('editor.deselect')}
          onClick={() => (editor.carry ? cancelCarry() : selectPiece(null))}
        >
          <X size={18} aria-hidden="true" />
        </IconButton>
      </div>
    </section>
  );
}

/** The home editor over the scene (TASK-076). It takes the place of the usual HUD. */
export function HomeEditorHud() {
  const { t, locale } = useTranslation();
  const editor = useWorldStore((state) => state.homeEditor);
  const coins = useGameStore((state) => state.coins);

  useEffect(() => {
    window.addEventListener('keydown', onEditorKey);
    return () => window.removeEventListener('keydown', onEditorKey);
  }, []);

  const ticket = useMemo(
    () => (editor ? editorTicket(editor) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the ticket depends on nothing else
    [editor?.before, editor?.draft, editor?.structure],
  );
  if (!editor || !ticket) return null;

  const changed = hasHomeChanges(ticket.changes);
  const problem = firstIssue(editor);
  const problemPiece = problem && getFurniture(problem.sku);
  const amount = formatMoney(Math.abs(ticket.total), locale);
  const total =
    ticket.total > 0
      ? t('editor.total.pay', { amount })
      : ticket.total < 0
        ? t('editor.total.receive', { amount })
        : t('editor.total.free');

  const modes = <ModeSwitch mode={editor.mode} />;

  return (
    <div className="editor-hud">
      <header className="editor-bar">
        <div className="editor-bar__text">
          <h1 className="editor-bar__title">{t('editor.title')}</h1>
          <p className="editor-bar__balance">
            {t('editor.ticket.balance')}: {formatMoney(coins, locale)}
          </p>
        </div>
        <IconButton
          label={t(editor.lookUp ? 'editor.lookDown' : 'editor.lookUp')}
          className="editor-bar__look"
          pressed={editor.lookUp}
          onClick={() => setLookUp(!editor.lookUp)}
        >
          <LampCeiling size={20} aria-hidden="true" />
        </IconButton>
        <div className="editor-bar__actions">
          <IconButton
            label={t('editor.undo')}
            disabled={editor.past.length === 0 && !editor.carry}
            onClick={() => stepHistory(-1)}
          >
            <Undo2 size={20} aria-hidden="true" />
          </IconButton>
          <IconButton
            label={t('editor.redo')}
            disabled={editor.future.length === 0 || editor.carry !== null}
            onClick={() => stepHistory(1)}
          >
            <Redo2 size={20} aria-hidden="true" />
          </IconButton>
          <button type="button" className="button button--ghost" onClick={requestDiscard}>
            {t(changed ? 'editor.discard' : 'editor.exit')}
          </button>
          <button
            type="button"
            className="button button--primary"
            disabled={
              !changed ||
              editor.carry !== null ||
              problem !== null ||
              editor.structureIssue !== null
            }
            onClick={() => patchHomeEditor({ step: 'ticket' })}
          >
            <Save size={18} aria-hidden="true" />
            {t('editor.save')}
          </button>
        </div>
        {changed ? (
          <p className="editor-bar__total" aria-live="polite">
            {total}
          </p>
        ) : null}
      </header>

      <div className="editor-bottom" data-busy={editor.selectedId !== null || editor.tool !== null}>
        {problem && problemPiece && !editor.carry ? (
          <button
            type="button"
            className="editor-problem"
            onClick={() => {
              if (editor.mode === 'works') setEditorMode('furniture');
              setLookUp(false);
              selectPiece(problem.id);
            }}
          >
            {t('editor.issues', {
              name: t(problemPiece.nameKey),
              issue: t(`editor.issue.${problem.issue}`),
            })}
          </button>
        ) : null}
        {editor.structureIssue ? (
          <p className="editor-problem" role="status">
            {t(`editor.structure.${editor.structureIssue}`)}
          </p>
        ) : null}
        {editor.selectedId ? (
          <PieceTools editor={editor} />
        ) : editor.tool ? (
          <WorksTools tool={editor.tool} preview={editor.preview} />
        ) : (
          <p className="editor-hint">
            {t(
              editor.mode === 'works'
                ? 'editor.hint.works'
                : editor.lookUp
                  ? 'editor.lookUp.hint'
                  : 'editor.hint',
            )}
          </p>
        )}
        {editor.mode === 'works' ? (
          <WorksCatalog editor={editor} modes={modes} />
        ) : (
          <Catalog editor={editor} modes={modes} />
        )}
      </div>

      {editor.step === 'ticket' ? <HomeTicketDialog editor={editor} ticket={ticket} /> : null}
      {editor.step === 'discard' ? <HomeDiscardDialog /> : null}
    </div>
  );
}
