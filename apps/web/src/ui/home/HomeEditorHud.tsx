import {
  FURNITURE,
  FURNITURE_CATEGORIES,
  formatMoney,
  getFurniture,
  hasHomeChanges,
  isBoxed,
  resaleValue,
  type FurnitureCategory,
  type FurnitureDefinition,
  type HomeTicket,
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
import { applyToolHere, cancelTool, nudgeTool, setEditorMode } from '../../home/homeTools';
import { getThumbnails, subscribeThumbnails } from '../../home/thumbnails';
import { useGameStore, useTranslation } from '../../state/useGameStore';
import { useWorldStore } from '../../state/useWorldStore';
import { IconButton } from '../components/IconButton';
import { HomeDiscardDialog, HomeTicketDialog } from './HomeEditorDialogs';
import { Toast } from '../hud/Toast';
import { WallViewButton } from './WallViewButton';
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

/** On a button, Enter presses it. */
const isPress = (event: KeyboardEvent): boolean => event.target instanceof HTMLButtonElement;

/** Keys of one situation of the editor. True when the key was for it. */
type Shortcut = (event: KeyboardEvent, editor: HomeEditor) => boolean;

const historyKey: Shortcut = (event) => {
  const key = event.key.toLowerCase();
  if (key !== 'z' && key !== 'y') return false;
  stepHistory(key === 'y' || event.shiftKey ? 1 : -1);
  return true;
};

const toolKey: Shortcut = (event) => {
  const arrow = ARROWS[event.key];
  if (arrow) {
    nudgeTool(...arrow);
    // Enter has to use the tool now, not press again the card it came from.
    document.querySelector<HTMLElement>('.editor-tools')?.focus({ preventScroll: true });
    return true;
  }
  if (event.key === 'Escape') cancelTool();
  else if (event.key === 'Enter' && !isPress(event)) applyToolHere();
  else return false;
  return true;
};

const pieceKey: Shortcut = (event, editor) => {
  const arrow = ARROWS[event.key];
  if (arrow) {
    if (editor.selectedId) nudgePiece(...arrow);
    return editor.selectedId !== null;
  }
  switch (event.key) {
    case 'r':
    case 'R':
      turnPiece();
      return true;
    case 'Escape':
      if (editor.carry) cancelCarry();
      else if (editor.selectedId) selectPiece(null);
      else requestDiscard();
      return true;
    case 'Enter':
      if (!editor.carry || isPress(event)) return false;
      dropCarry();
      return true;
    case 'Delete':
    case 'Backspace':
      removePiece('store');
      return true;
    default:
      return false;
  }
};

/** Shortcuts of the editor, off while a dialog is on top. */
function onEditorKey(event: KeyboardEvent): void {
  const editor = getHomeEditor();
  if (editor?.step !== 'edit' || document.querySelector('dialog[open]')) return;
  const shortcut = event.ctrlKey || event.metaKey ? historyKey : editor.tool ? toolKey : pieceKey;
  if (shortcut(event, editor)) event.preventDefault();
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

  const onOrder = useWorldStore((state) => state.delivery?.missing);

  const ownNote = (item: HomeItem) => {
    if (onOrder?.has(item.id)) return t('editor.onOrder');
    if (isBoxed(item)) return t('editor.boxed');
    return item.paidCoins === null ? t('editor.landlord') : money(item.paidCoins);
  };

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

/** What the changes cost, or what the player receives for them. */
function useTotal(total: number): string {
  const { t, locale } = useTranslation();
  const amount = formatMoney(Math.abs(total), locale);
  if (total > 0) return t('editor.total.pay', { amount });
  return total < 0 ? t('editor.total.receive', { amount }) : t('editor.total.free');
}

/** Balance, undo, redo, the ways out and the total. */
function EditorBar({ editor, ticket }: { editor: HomeEditor; ticket: HomeTicket }) {
  const { t, locale } = useTranslation();
  const coins = useGameStore((state) => state.coins);
  const total = useTotal(ticket.total);
  const changed = hasHomeChanges(ticket.changes);
  const ready = !editor.carry && !firstIssue(editor) && !editor.structureIssue;
  return (
    <header className="editor-bar">
      <div className="editor-bar__text">
        <h1 className="editor-bar__title">{t('editor.title')}</h1>
        <p className="editor-bar__balance">
          {t('editor.ticket.balance')}: {formatMoney(coins, locale)}
        </p>
      </div>
      <div className="editor-bar__actions">
        {editor.mode === 'works' ? null : <WallViewButton />}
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
          disabled={!changed || !ready}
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
  );
}

/** What keeps the draft from being saved: the first piece badly placed, and the walls. */
function EditorProblems({ editor }: { editor: HomeEditor }) {
  const { t } = useTranslation();
  const problem = editor.carry ? null : firstIssue(editor);
  const piece = problem && getFurniture(problem.sku);
  return (
    <>
      {problem && piece ? (
        <button
          type="button"
          className="editor-problem"
          onClick={() => {
            if (editor.mode === 'works') setEditorMode('furniture');
            selectPiece(problem.id);
          }}
        >
          {t('editor.issues', {
            name: t(piece.nameKey),
            issue: t(`editor.issue.${problem.issue}`),
          })}
        </button>
      ) : null}
      {editor.structureIssue ? (
        <p className="editor-problem" role="status">
          {t(`editor.structure.${editor.structureIssue}`)}
        </p>
      ) : null}
    </>
  );
}

/** The piece or the tool in hand, or what can be done without one. */
function EditorHand({ editor }: { editor: HomeEditor }) {
  const { t } = useTranslation();
  if (editor.selectedId) return <PieceTools editor={editor} />;
  if (editor.tool) return <WorksTools tool={editor.tool} preview={editor.preview} />;
  const hint = editor.mode === 'works' ? 'editor.hint.works' : 'editor.hint';
  return <p className="editor-hint">{t(hint)}</p>;
}

/** The home editor over the scene (TASK-076). It takes the place of the usual HUD. */
export function HomeEditorHud() {
  const editor = useWorldStore((state) => state.homeEditor);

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

  const modes = <ModeSwitch mode={editor.mode} />;
  return (
    <div className="editor-hud">
      <div className="editor-top">
        <EditorBar editor={editor} ticket={ticket} />
        <Toast />
      </div>
      <div className="editor-bottom" data-busy={editor.selectedId !== null || editor.tool !== null}>
        <EditorProblems editor={editor} />
        <EditorHand editor={editor} />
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
