import { formatMoney, getJobLevel, type CareerId } from '@the-simsis/game-config';
import { TrendingUp } from 'lucide-react';
import { useEffect, useId, useRef } from 'react';
import { useGameStore, useTranslation } from '../state/useGameStore';

/** A completed month of work (TASK-071). Shown once per payslip. */
export function PayslipDialog() {
  const { t, locale } = useTranslation();
  const payslip = useGameStore((state) => state.payslip);
  const setPayslip = useGameStore((state) => state.setPayslip);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!payslip || !dialog || dialog.open) return;
    dialog.showModal();
    // It can open while the player types: with the button focused, a space would dismiss it.
    titleRef.current?.focus();
  }, [payslip]);

  if (!payslip) return null;

  const position = (level: number) => {
    const entry = getJobLevel(payslip.careerId as CareerId, level);
    return entry ? t(entry.titleKey) : '';
  };

  return (
    <dialog
      ref={dialogRef}
      className="panel-dialog payslip-dialog"
      aria-labelledby={titleId}
      onClose={() => setPayslip(null)}
    >
      <div className="panel-surface">
        <header className="panel-header">
          <h2 id={titleId} ref={titleRef} tabIndex={-1} className="panel-title">
            {t('payslip.title')}
          </h2>
        </header>
        <div className="panel-content">
          <p className="payslip-dialog__text">
            {t('payslip.body', { title: position(payslip.level) })}
          </p>
          <dl className="payslip-dialog__figures">
            <div>
              <dt>{t('payslip.net')}</dt>
              <dd className="payslip-dialog__net">+{formatMoney(payslip.netCoins, locale)}</dd>
            </div>
            <div>
              <dt>{t('payslip.balance')}</dt>
              <dd>{formatMoney(payslip.coinsAfter, locale)}</dd>
            </div>
          </dl>
          {payslip.newLevel ? (
            <p className="payslip-dialog__promotion">
              <TrendingUp size={20} aria-hidden="true" />
              {t('payslip.promoted', { title: position(payslip.newLevel) })}
            </p>
          ) : null}
        </div>
        <footer className="panel-footer">
          <button
            type="button"
            className="button button--primary"
            onClick={() => dialogRef.current?.close()}
          >
            {t('payslip.close')}
          </button>
        </footer>
      </div>
    </dialog>
  );
}
