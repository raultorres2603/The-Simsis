import { PROFILE_XP, formatMoney } from '@the-simsis/game-config';
import { Bell, Coins, Gem, Mail, Settings, UserRound } from 'lucide-react';
import { useMemo } from 'react';
import { requestWardrobe } from '../../game/world/homeActivity';
import { useGameStore, useTranslation } from '../../state/useGameStore';
import { useRoomStore } from '../../state/useRoomStore';
import { useWorldStore } from '../../state/useWorldStore';
import { AvatarPortrait } from '../components/AvatarPortrait';
import { IconButton } from '../components/IconButton';
import { ProgressBar } from '../components/ProgressBar';
import { NOTIFICATION_COUNT, connectionLabelKey } from '../data';

export function TopBar() {
  const { t, locale } = useTranslation();
  const playerName = useGameStore((state) => state.playerName);
  const appearance = useGameStore((state) => state.appearance);
  const coins = useGameStore((state) => state.coins);
  const gems = useGameStore((state) => state.gems);
  const panel = useGameStore((state) => state.panel);
  const chatOpen = useGameStore((state) => state.chatOpen);
  const openPanel = useGameStore((state) => state.openPanel);
  const toggleChat = useGameStore((state) => state.toggleChat);

  const status = useRoomStore((state) => state.status);
  const players = useRoomStore((state) => state.players);
  const latencyMs = useRoomStore((state) => state.latencyMs);
  const lastError = useRoomStore((state) => state.lastError);

  const expecting = useWorldStore((state) => state.delivery !== null);
  const notifications = NOTIFICATION_COUNT + (expecting ? 1 : 0);

  const numberFormatter = useMemo(() => new Intl.NumberFormat(locale), [locale]);
  const xpText = t('profile.xp', {
    current: PROFILE_XP.current,
    total: PROFILE_XP.total,
  });
  const statusLabel =
    status === 'online'
      ? t('top.online', { count: players.length })
      : t(connectionLabelKey(status, lastError));

  return (
    <header className="hud-topbar">
      <button
        type="button"
        className="profile-chip"
        aria-pressed={panel === 'avatar'}
        onClick={() => requestWardrobe()}
      >
        <AvatarPortrait appearance={appearance} className="profile-chip__portrait" />
        <span className="profile-chip__body">
          <span className="profile-chip__line">
            <span className="profile-chip__name">{playerName}</span>
            <span className="profile-chip__badge">{t('brand.demo')}</span>
          </span>
          <span className="profile-chip__meta">
            {t('profile.level', { level: PROFILE_XP.level })}
          </span>
          <span className="profile-chip__xp">
            <span className="profile-chip__xpbar">
              <ProgressBar value={PROFILE_XP.current} max={PROFILE_XP.total} label={xpText} />
            </span>
            <span className="profile-chip__xpvalue">{xpText}</span>
          </span>
        </span>
      </button>

      <div className="hud-currencies">
        <div className="currency-chip currency-chip--coins">
          <Coins size={20} aria-hidden="true" />
          <span className="currency-chip__label">{t('top.coins')}</span>
          <span className="currency-chip__value">{formatMoney(coins, locale)}</span>
        </div>
        <div className="currency-chip currency-chip--gems">
          <Gem size={20} aria-hidden="true" />
          <span className="currency-chip__label">{t('top.gems')}</span>
          <span className="currency-chip__value">{numberFormatter.format(gems)}</span>
        </div>
      </div>

      <div className="hud-utility">
        <span className="status-chip" data-status={status}>
          <span className="status-chip__dot" aria-hidden="true" />
          <span className="status-chip__text">{statusLabel}</span>
        </span>

        {status === 'online' && latencyMs !== null ? (
          <span className="latency-chip">{t('top.latency', { ms: Math.round(latencyMs) })}</span>
        ) : null}

        <div className="hud-utility__buttons">
          <IconButton
            label={`${t('top.notifications')} ${notifications}`}
            className="utility-button"
            pressed={panel === 'notifications'}
            onClick={() => openPanel('notifications')}
          >
            <Bell size={20} aria-hidden="true" />
            <span className="utility-button__badge" aria-hidden="true">
              {notifications}
            </span>
          </IconButton>

          <IconButton
            label={t('top.messages')}
            className="utility-button"
            pressed={chatOpen}
            onClick={toggleChat}
          >
            <Mail size={20} aria-hidden="true" />
          </IconButton>

          <IconButton
            label={t('top.account')}
            className="utility-button"
            pressed={panel === 'account'}
            onClick={() => openPanel('account')}
          >
            <UserRound size={20} aria-hidden="true" />
          </IconButton>

          <IconButton
            label={t('top.settings')}
            className="utility-button"
            pressed={panel === 'settings'}
            onClick={() => openPanel('settings')}
          >
            <Settings size={20} aria-hidden="true" />
          </IconButton>
        </div>
      </div>
    </header>
  );
}
