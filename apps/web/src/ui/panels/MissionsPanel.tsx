import { formatMoney } from '@the-simsis/game-config';
import { useTranslation } from '../../state/useGameStore';
import { DemoNotice } from '../components/DemoNotice';
import { ProgressBar } from '../components/ProgressBar';
import { MISSIONS } from '../data';

export function MissionsPanel() {
  const { t, locale } = useTranslation();

  return (
    <>
      <DemoNotice textKey="missions.demo" />
      <div className="mission-grid">
        {MISSIONS.map((mission) => {
          const title = t(mission.titleKey);

          return (
            <article key={mission.id} className="mission-card">
              <header className="mission-card__header">
                <h3 className="mission-card__title">{title}</h3>
                <span className="mission-card__progress">
                  {t('missions.progress', {
                    current: mission.current,
                    total: mission.total,
                  })}
                </span>
              </header>

              <p className="mission-card__detail">{t(mission.detailKey)}</p>

              <ProgressBar value={mission.current} max={mission.total} label={title} />

              <div className="reward-row">
                {mission.rewards.coins > 0 ? (
                  <span className="reward-chip reward-chip--coins">
                    {t('missions.rewardCoins', {
                      amount: formatMoney(mission.rewards.coins, locale),
                    })}
                  </span>
                ) : null}
                <span className="reward-chip reward-chip--xp">
                  {t('missions.rewardXp', { amount: mission.rewards.xp })}
                </span>
                {mission.rewards.gems > 0 ? (
                  <span className="reward-chip reward-chip--gems">
                    {t('missions.rewardGem', { amount: mission.rewards.gems })}
                  </span>
                ) : null}
              </div>

              <footer className="mission-card__footer">
                <button type="button" className="button button--primary" disabled>
                  {t('missions.claim')}
                </button>
                <span className="badge">{t('panel.comingSoon')}</span>
              </footer>
            </article>
          );
        })}
      </div>
    </>
  );
}
