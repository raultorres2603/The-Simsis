import {
  CAREERS,
  GAME_MONTH_SECONDS,
  MAX_ABSENCE_SECONDS,
  formatMoney,
  getJobLevel,
  type CareerDefinition,
  type CareerId,
  type JobLevelDefinition,
  type MessageKey,
} from '@the-simsis/game-config';
import { Gem } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { getSupabaseClient } from '../../auth/client';
import { useAuthStore } from '../../auth/useAuthStore';
import {
  loadPayslips,
  promoteJob,
  refreshJob,
  takeJob,
  type CharacterJob,
  type PayslipRow,
} from '../../jobs/jobsApi';
import { useGameStore, useTranslation } from '../../state/useGameStore';
import { GemBalance } from '../components/GemBalance';
import { ProgressBar } from '../components/ProgressBar';

const HOUR = 3600;

function Progress({
  title,
  text,
  value,
  max,
}: Record<'title' | 'text', string> & { value: number; max: number }) {
  return (
    <div>
      <p className="job-current__next">
        <span>{title}</span>
        <span>{text}</span>
      </p>
      <ProgressBar value={value} max={max} label={`${title}: ${text}`} />
    </div>
  );
}

/** The next position and its price in gems, the only way to be promoted (TASK-072). */
function Promotion({
  job,
  next,
  price,
}: {
  job: CharacterJob;
  next: JobLevelDefinition;
  price: number;
}) {
  const { t, locale } = useTranslation();
  const gems = useGameStore((state) => state.gems);
  const showToast = useGameStore((state) => state.showToast);
  const [step, setStep] = useState<'idle' | 'confirming' | 'paying'>('idle');
  const [error, setError] = useState<MessageKey | null>(null);
  const title = t(next.titleKey);
  const missing = price - gems;

  const buy = async () => {
    setStep('paying');
    setError(null);
    const result = await promoteJob(getSupabaseClient(), job, price);
    setStep('idle');
    if (result.ok) showToast(t('job.promoted', { title }));
    else {
      setError(
        result.code === 'insufficient_gems' ? 'job.promotion.noGems' : 'job.promotion.error',
      );
    }
  };

  return (
    <section className="job-promotion" aria-labelledby="job-promotion-title">
      <div className="job-row__text">
        <h4 id="job-promotion-title" className="job-row__name">
          {t('job.promotion', { title })}
        </h4>
        <span className="job-row__salary">
          {t('job.salary', { amount: formatMoney(next.netMonthCoins, locale) })}
        </span>
      </div>
      {step === 'confirming' ? (
        <div className="job-row__confirm" role="group" aria-label={title}>
          <p>{t('job.promotion.confirm', { gems: price, left: gems - price })}</p>
          <button
            type="button"
            className="button button--ghost"
            autoFocus
            onClick={() => setStep('idle')}
          >
            {t('job.switch.cancel')}
          </button>
          <button type="button" className="button button--primary" onClick={() => void buy()}>
            {t('job.promotion.pay')}
          </button>
        </div>
      ) : (
        <button
          type="button"
          className="button button--primary job-promotion__buy"
          disabled={missing > 0 || step === 'paying'}
          aria-label={t('job.promotion.buyLabel', { title, gems: price })}
          aria-describedby="job-promotion-note"
          onClick={() => setStep('confirming')}
        >
          <Gem size={18} aria-hidden="true" />
          {step === 'paying' ? t('job.taking') : t('job.promotion.buy', { gems: price })}
        </button>
      )}
      <p id="job-promotion-note" className="job-promotion__note">
        {missing > 0 ? t('job.promotion.missing', { gems: missing }) : t('job.promotion.onlyGems')}
      </p>
      {error ? (
        <p className="job-panel__error" role="alert">
          {t(error)}
        </p>
      ) : null}
    </section>
  );
}

function CurrentJob({ job }: { job: CharacterJob }) {
  const { t, locale } = useTranslation();
  const position = getJobLevel(job.careerId, job.level)!;
  const next = getJobLevel(job.careerId, job.level + 1);

  return (
    <section className="job-current" aria-labelledby="job-current-title">
      <p className="job-current__label">{t('job.current')}</p>
      <h3 id="job-current-title" className="job-current__title">
        {t(position.titleKey)}
      </h3>
      <p className="job-current__salary">
        {t('job.salary', { amount: formatMoney(position.netMonthCoins, locale) })}
      </p>
      <Progress
        title={t('job.payday')}
        text={t('job.paydayProgress', {
          done: Math.floor(job.monthSeconds / HOUR),
          total: GAME_MONTH_SECONDS / HOUR,
        })}
        value={job.monthSeconds}
        max={GAME_MONTH_SECONDS}
      />
      {next && position.promotionGems ? (
        <Promotion
          key={`${job.careerId}-${job.level}`}
          job={job}
          next={next}
          price={position.promotionGems}
        />
      ) : (
        <p className="job-current__next">{t('job.top')}</p>
      )}
    </section>
  );
}

function CareerRow({
  career,
  job,
  pending,
  onTake,
}: {
  career: CareerDefinition;
  job: CharacterJob | null;
  pending: CareerId | null;
  onTake: (careerId: CareerId) => void;
}) {
  const { t, locale } = useTranslation();
  const [confirming, setConfirming] = useState(false);
  const salary = t('job.salaryRange', {
    from: formatMoney(career.levels[0]!.netMonthCoins, locale),
    to: formatMoney(career.levels[career.levels.length - 1]!.netMonthCoins, locale),
  });
  const mine = job?.careerId === career.id;
  const name = t(career.nameKey);

  return (
    <li className="job-row">
      <div className="job-row__text">
        <span className="job-row__name">{name}</span>
        <span className="job-row__first">{t(career.levels[0]!.titleKey)}</span>
        <span className="job-row__salary">{salary}</span>
      </div>
      {mine ? (
        <span className="badge badge--gold">{t('job.yours')}</span>
      ) : confirming ? null : (
        <button
          type="button"
          className={`button ${job ? 'button--ghost' : 'button--primary'}`}
          disabled={pending !== null}
          aria-label={t(job ? 'job.switchLabel' : 'job.takeLabel', { career: name })}
          onClick={() => (job ? setConfirming(true) : onTake(career.id))}
        >
          {pending === career.id ? t('job.taking') : t(job ? 'job.switch' : 'job.take')}
        </button>
      )}
      {confirming && !mine ? (
        <div className="job-row__confirm" role="group" aria-label={name}>
          <p>{t('job.switch.warning')}</p>
          <button
            type="button"
            className="button button--ghost"
            autoFocus
            disabled={pending !== null}
            onClick={() => setConfirming(false)}
          >
            {t('job.switch.cancel')}
          </button>
          <button
            type="button"
            className="button button--primary"
            disabled={pending !== null}
            onClick={() => {
              setConfirming(false);
              onTake(career.id);
            }}
          >
            {t('job.switch.confirm')}
          </button>
        </div>
      ) : null}
    </li>
  );
}

/** Refreshes the job in the store and returns the payslips; `null` when either read failed. */
async function readJobData(userId: string): Promise<PayslipRow[] | null> {
  try {
    const [jobRead, rows] = await Promise.all([
      refreshJob(),
      loadPayslips(getSupabaseClient(), userId),
    ]);
    return jobRead ? rows : null;
  } catch {
    return null;
  }
}

export function JobsPanel() {
  const { t, locale } = useTranslation();
  const job = useGameStore((state) => state.job);
  const setJob = useGameStore((state) => state.setJob);
  const showToast = useGameStore((state) => state.showToast);
  const userId = useAuthStore((state) => state.userId);
  const [payslips, setPayslips] = useState<PayslipRow[]>([]);
  const [failed, setFailed] = useState(false);
  const [pending, setPending] = useState<CareerId | null>(null);
  const [error, setError] = useState(false);

  const load = useCallback(() => {
    if (!userId) return;
    void readJobData(userId).then((rows) => {
      setFailed(rows === null);
      if (rows) setPayslips(rows);
    });
  }, [userId]);

  useEffect(load, [load]);

  const take = async (careerId: CareerId) => {
    setPending(careerId);
    setError(false);
    const taken = await takeJob(getSupabaseClient(), careerId);
    setPending(null);
    if (!taken) {
      setError(true);
      return;
    }
    setJob(taken);
    showToast(t('job.hired', { title: t(getJobLevel(taken.careerId, taken.level)!.titleKey) }));
  };

  if (failed) {
    return (
      <div className="panel-notice" role="alert">
        <p>{t('job.loadError')}</p>
        <button type="button" className="button button--ghost" onClick={load}>
          {t('job.retry')}
        </button>
      </div>
    );
  }
  if (job === undefined) return <p role="status">{t('job.loading')}</p>;

  return (
    <div className="job-panel">
      <GemBalance />
      {job ? <CurrentJob job={job} /> : <p className="job-panel__none">{t('job.none')}</p>}

      <p className="panel-notice" role="note">
        {t('job.rules', {
          month: GAME_MONTH_SECONDS / HOUR,
          max: MAX_ABSENCE_SECONDS / HOUR,
        })}
      </p>

      <section aria-labelledby="job-careers-title">
        <h3 id="job-careers-title" className="job-panel__heading">
          {t('job.careers')}
        </h3>
        {error ? (
          <p className="job-panel__error" role="alert">
            {t('job.error.generic')}
          </p>
        ) : null}
        <ul className="job-list">
          {CAREERS.map((career) => (
            <CareerRow
              key={career.id}
              career={career}
              job={job}
              pending={pending}
              onTake={(careerId) => void take(careerId)}
            />
          ))}
        </ul>
      </section>

      <section aria-labelledby="job-payslips-title">
        <h3 id="job-payslips-title" className="job-panel__heading">
          {t('job.payslips')}
        </h3>
        {payslips.length === 0 ? (
          <p className="job-panel__empty">{t('job.payslips.none')}</p>
        ) : (
          <ul className="job-list">
            {payslips.map((row) => (
              <li key={row.id} className="job-row">
                <div className="job-row__text">
                  <span className="job-row__name">
                    {t(getJobLevel(row.careerId, row.level)!.titleKey)}
                  </span>
                  <span className="job-row__salary">
                    {new Date(row.createdAt).toLocaleDateString(locale)}
                  </span>
                  {row.rentCoins > 0 ? (
                    <span className="job-row__salary">
                      {t('job.payslips.rent', { amount: formatMoney(row.rentCoins, locale) })}
                    </span>
                  ) : null}
                </div>
                <strong className="job-row__net">+{formatMoney(row.netCoins, locale)}</strong>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
