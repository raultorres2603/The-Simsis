import {
  RESALE_PERCENT,
  formatMoney,
  getFurniture,
  type HomeTicket,
  type HomeTicketLine,
} from '@the-simsis/game-config';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { closeHomeEditor, patchHomeEditor, type HomeEditor } from '../../home/homeEditor';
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

/** What the changes cost, before paying them. */
export function HomeTicketDialog({ editor, ticket }: { editor: HomeEditor; ticket: HomeTicket }) {
  const { t, locale } = useTranslation();
  const coins = useGameStore((state) => state.coins);
  const { bought, sold, total } = ticket;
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
        <Lines title={t('editor.ticket.sold')} lines={sold} sign="−" />
        {sold.length > 0 ? (
          <p className="editor-ticket__note">
            {t('editor.ticket.soldNote', { percent: RESALE_PERCENT })}
          </p>
        ) : null}
        {bought.length + sold.length === 0 ? <p>{t('editor.ticket.onlyMoves')}</p> : null}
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
