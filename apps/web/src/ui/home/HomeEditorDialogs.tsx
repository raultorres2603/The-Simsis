import {
  FINISH_UNIT_AREA,
  HOME_CELL,
  RESALE_PERCENT,
  finishKindKey,
  finishVariantKey,
  formatMoney,
  getFurniture,
  type HomeAssemblyLine,
  type HomeTicket,
  type HomeTicketLine,
  type HomeWorkLine,
} from '@the-simsis/game-config';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import {
  closeHomeEditor,
  orderAssembly,
  patchHomeEditor,
  type HomeEditor,
} from '../../home/homeEditor';
import { payTicket } from '../../home/homeSave';
import { roomClient } from '../../net/roomClient';
import { useGameStore, useTranslation } from '../../state/useGameStore';

/** A native modal dialog over the editor. Escape goes back to editing unless `locked`. */
function EditorDialog({
  title,
  subtitle,
  locked = false,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  locked?: boolean;
  children?: ReactNode;
  footer: ReactNode;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [titleId, textId] = [useId(), useId()];
  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);
  return (
    <dialog
      ref={dialogRef}
      className="panel-dialog editor-dialog"
      aria-labelledby={titleId}
      aria-describedby={textId}
      onCancel={(event) => {
        event.preventDefault();
        if (!locked) patchHomeEditor({ step: 'edit' });
      }}
      // A browser may refuse only the first Escape and close the dialog on the second.
      onClose={(event) => {
        if (locked) event.currentTarget.showModal();
        else patchHomeEditor({ step: 'edit' });
      }}
    >
      <div className="panel-surface">
        <header className="panel-header">
          <div className="panel-header__text">
            <h2 id={titleId} className="panel-title">
              {title}
            </h2>
            <p id={textId} className="panel-subtitle">
              {subtitle}
            </p>
          </div>
        </header>
        {children ? <div className="panel-content">{children}</div> : null}
        <footer className="panel-footer editor-dialog__actions">{footer}</footer>
      </div>
    </dialog>
  );
}

function Lines({
  title,
  lines,
  sign,
}: {
  title: string;
  lines: readonly HomeTicketLine[];
  sign: '' | '−';
}) {
  const { t, locale } = useTranslation();
  if (lines.length === 0) return null;
  return (
    <section className="editor-ticket__section">
      <h3 className="editor-ticket__title">{title}</h3>
      <ul className="editor-ticket__lines">
        {lines.map(({ sku, count, coins }) => {
          const piece = getFurniture(sku);
          return (
            <li key={sku}>
              <span>
                {piece ? t(piece.nameKey) : sku}
                {count > 1 ? ` × ${count}` : ''}
              </span>
              <span>
                {sign}
                {formatMoney(coins, locale)}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Names of pieces that repeat get a number: `Silla (2 de 4)`. */
function numbered(lines: readonly HomeAssemblyLine[]) {
  const counts = new Map<string, number>();
  for (const { sku } of lines) counts.set(sku, (counts.get(sku) ?? 0) + 1);
  const seen = new Map<string, number>();
  return lines.map((line) => {
    const number = (seen.get(line.sku) ?? 0) + 1;
    seen.set(line.sku, number);
    return { ...line, number, count: counts.get(line.sku)! };
  });
}

/** Which pieces the workers put together, one by one (TASK-084). */
function AssemblyService({
  lines,
  isLocked,
}: {
  lines: readonly HomeAssemblyLine[];
  isLocked: boolean;
}) {
  const { t, locale } = useTranslation();
  if (lines.length === 0) return null;
  return (
    <fieldset className="editor-assembly" disabled={isLocked}>
      <legend className="editor-ticket__title">{t('editor.ticket.assembly')}</legend>
      {numbered(lines).map(({ id, sku, coins, isOrdered, number, count }) => {
        const piece = getFurniture(sku);
        if (!piece) return null;
        const name = t(piece.nameKey);
        return (
          <label key={id} className="editor-assembly__line">
            <input
              type="checkbox"
              checked={isOrdered}
              onChange={(event) => orderAssembly(id, event.target.checked)}
            />
            <span className="editor-assembly__name">
              {count > 1 ? t('editor.ticket.numbered', { name, number, count }) : name}
            </span>
            <span>{formatMoney(coins, locale)}</span>
          </label>
        );
      })}
      <p className="editor-ticket__note">{t('editor.ticket.assemblyNote')}</p>
    </fieldset>
  );
}

/** What is done to the flat: each work with its metres, and each finish with its area. */
function Works({ lines }: { lines: readonly HomeWorkLine[] }) {
  const { t, locale } = useTranslation();
  if (lines.length === 0) return null;
  const number = (amount: number) =>
    new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(amount);
  return (
    <section className="editor-ticket__section">
      <h3 className="editor-ticket__title">{t('editor.ticket.works')}</h3>
      <ul className="editor-ticket__lines">
        {lines.map((line) => {
          const name =
            'work' in line
              ? t(`editor.ticket.${line.work}`)
              : t('editor.ticket.finish', {
                  kind: t(finishKindKey(line.finish.kind)),
                  variant: t(finishVariantKey(line.finish)),
                });
          const measure =
            'work' in line
              ? line.work === 'door'
                ? `× ${line.units}`
                : t('editor.measure.metres', { amount: number(line.units * HOME_CELL) })
              : t('editor.measure.squareMetres', {
                  amount: number((line.units * FINISH_UNIT_AREA[line.finish.surface]) / 1000),
                });
          return (
            <li key={'work' in line ? line.work : `${line.finish.surface}${line.finish.code}`}>
              <span>
                {name} <span className="editor-ticket__measure">{measure}</span>
              </span>
              <span>{formatMoney(line.coins, locale)}</span>
            </li>
          );
        })}
      </ul>
      <p className="editor-ticket__note">{t('editor.ticket.worksNote')}</p>
    </section>
  );
}

/** What the changes cost, before paying them. */
export function HomeTicketDialog({ editor, ticket }: { editor: HomeEditor; ticket: HomeTicket }) {
  const { t, locale } = useTranslation();
  const coins = useGameStore((state) => state.coins);
  const { bought, assembly, sold, works, total } = ticket;
  const money = (amount: number) => formatMoney(amount, locale);
  const saving = editor.save?.saving === true;
  const short = total - coins;

  return (
    <EditorDialog
      title={t('editor.ticket')}
      subtitle={t('editor.ticket.subtitle')}
      locked={saving}
      footer={
        <>
          <button
            type="button"
            className="button button--ghost"
            disabled={saving}
            onClick={() => patchHomeEditor({ step: 'edit' })}
          >
            {t('editor.ticket.back')}
          </button>
          <button
            type="button"
            className="button button--primary"
            disabled={saving || short > 0}
            onClick={() => payTicket((request) => roomClient.sendHomeSave(request))}
          >
            {saving
              ? t('editor.ticket.saving')
              : total > 0
                ? t('editor.ticket.pay', { amount: money(total) })
                : t('editor.ticket.confirm')}
          </button>
        </>
      }
    >
      <div className="editor-ticket">
        <Lines title={t('editor.ticket.bought')} lines={bought} sign="" />
        {bought.length > 0 ? (
          <p className="editor-ticket__note">{t('editor.ticket.deliveryNote')}</p>
        ) : null}
        <AssemblyService lines={assembly} isLocked={saving} />
        <Works lines={works} />
        <Lines title={t('editor.ticket.sold')} lines={sold} sign="−" />
        {sold.length > 0 ? (
          <p className="editor-ticket__note">
            {t('editor.ticket.soldNote', { percent: RESALE_PERCENT })}
          </p>
        ) : null}
        {bought.length + sold.length + works.length === 0 ? (
          <p>{t('editor.ticket.onlyMoves')}</p>
        ) : null}
        <dl className="editor-ticket__sums">
          <div className="editor-ticket__total">
            <dt>{t(total < 0 ? 'editor.ticket.youReceive' : 'editor.ticket.total')}</dt>
            <dd>{money(Math.abs(total))}</dd>
          </div>
          <div>
            <dt>{t('editor.ticket.balance')}</dt>
            <dd>{money(coins)}</dd>
          </div>
          {short > 0 ? null : (
            <div>
              <dt>{t('editor.ticket.after')}</dt>
              <dd>{money(coins - total)}</dd>
            </div>
          )}
        </dl>
        {short > 0 ? (
          <p className="editor-ticket__error" role="alert">
            {t('editor.ticket.short', { amount: money(short) })}
          </p>
        ) : null}
        {editor.save?.error ? (
          <p className="editor-ticket__error" role="alert">
            {t(editor.save.error)}
          </p>
        ) : null}
      </div>
    </EditorDialog>
  );
}

export function HomeDiscardDialog() {
  const { t } = useTranslation();
  return (
    <EditorDialog
      title={t('editor.discard.title')}
      subtitle={t('editor.discard.text')}
      footer={
        <>
          <button
            type="button"
            className="button button--ghost"
            onClick={() => patchHomeEditor({ step: 'edit' })}
          >
            {t('editor.discard.keep')}
          </button>
          <button type="button" className="button button--primary" onClick={closeHomeEditor}>
            {t('editor.discard.confirm')}
          </button>
        </>
      }
    />
  );
}
