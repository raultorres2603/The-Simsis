import { MessageCircle, Move, ZoomIn } from 'lucide-react';
import { SUPPORTED_LOCALES, type MessageKey } from '@the-simsis/game-config';
import { GRAPHICS_SETTINGS, type GraphicsSetting } from '../../game/settings/GraphicsConfig';
import { useGameStore, useTranslation } from '../../state/useGameStore';
import { useRoomStore } from '../../state/useRoomStore';
import { connectionLabelKey } from '../data';

const GRAPHICS_LABEL_KEYS: Record<GraphicsSetting, MessageKey> = {
  low: 'settings.graphics.low',
  medium: 'settings.graphics.medium',
  high: 'settings.graphics.high',
  ultra: 'settings.graphics.ultra',
};

export function SettingsPanel() {
  const { t } = useTranslation();
  const locale = useGameStore((state) => state.locale);
  const setLocale = useGameStore((state) => state.setLocale);
  const graphics = useGameStore((state) => state.graphics);
  const setGraphics = useGameStore((state) => state.setGraphics);
  const resetCamera = useGameStore((state) => state.resetCamera);
  const status = useRoomStore((state) => state.status);
  const latencyMs = useRoomStore((state) => state.latencyMs);
  const lastError = useRoomStore((state) => state.lastError);

  const controls = [
    { key: 'settings.controls.move' as const, icon: <Move size={18} aria-hidden="true" /> },
    { key: 'settings.controls.zoom' as const, icon: <ZoomIn size={18} aria-hidden="true" /> },
    {
      key: 'settings.controls.chat' as const,
      icon: <MessageCircle size={18} aria-hidden="true" />,
    },
  ];

  return (
    <div className="settings-grid">
      <section className="settings-section">
        <h3 className="panel-section-title">{t('settings.language')}</h3>
        <div className="segmented">
          {SUPPORTED_LOCALES.map((code) => (
            <button
              key={code}
              type="button"
              className="segmented__button"
              lang={code}
              aria-pressed={locale === code}
              onClick={() => setLocale(code)}
            >
              {code.toUpperCase()}
            </button>
          ))}
        </div>
      </section>

      <section className="settings-section settings-section--wide">
        <h3 className="panel-section-title">{t('settings.graphics')}</h3>
        <div className="segmented segmented--wrap" role="group" aria-label={t('settings.graphics')}>
          {GRAPHICS_SETTINGS.map((setting) => (
            <button
              key={setting}
              type="button"
              className="segmented__button"
              aria-pressed={graphics === setting}
              onClick={() => setGraphics(setting)}
            >
              {t(GRAPHICS_LABEL_KEYS[setting])}
            </button>
          ))}
        </div>
        <p className="settings-hint">{t('settings.graphics.description')}</p>
      </section>

      <section className="settings-section">
        <h3 className="panel-section-title">{t('settings.controls')}</h3>
        <ul className="control-list">
          {controls.map((control) => (
            <li key={control.key} className="control-row">
              {control.icon}
              <span>{t(control.key)}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="settings-section">
        <h3 className="panel-section-title">{t('settings.camera')}</h3>
        <button type="button" className="button button--ghost" onClick={resetCamera}>
          {t('settings.resetCamera')}
        </button>
      </section>

      <section className="settings-section">
        <h3 className="panel-section-title">{t('settings.connection')}</h3>
        <span className="status-chip" data-status={status}>
          <span className="status-chip__dot" aria-hidden="true" />
          <span className="status-chip__text">{t(connectionLabelKey(status, lastError))}</span>
        </span>
        {latencyMs !== null ? (
          <span className="latency-chip">{t('top.latency', { ms: Math.round(latencyMs) })}</span>
        ) : null}
      </section>

      <section className="settings-section settings-section--wide">
        <h3 className="panel-section-title">{t('settings.about')}</h3>
        <p className="settings-legal">{t('settings.legal')}</p>
      </section>
    </div>
  );
}
