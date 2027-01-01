import { MessageCircle, Move, ZoomIn } from 'lucide-react';
import { SUPPORTED_LOCALES, type MessageKey } from '@the-simsis/game-config';
import {
  GRAPHICS_ADAPTER_PREFERENCES,
  GRAPHICS_SETTINGS,
  type GraphicsAdapterPreference,
  type GraphicsSetting,
} from '../../game/settings/GraphicsConfig';
import { useRendererLabel } from '../../game/settings/rendererInfo';
import { MAKEHUMAN_CREDITS_PATH } from '../../game/makehuman/wornCatalog';
import { useGameStore, useTranslation } from '../../state/useGameStore';
import { useRoomStore } from '../../state/useRoomStore';
import { connectionLabelKey } from '../data';
import type { ControlMode } from '../../state/useGameStore';

const GRAPHICS_LABEL_KEYS: Record<GraphicsSetting, MessageKey> = {
  low: 'settings.graphics.low',
  medium: 'settings.graphics.medium',
  high: 'settings.graphics.high',
  ultra: 'settings.graphics.ultra',
};

const ADAPTER_LABEL_KEYS: Record<GraphicsAdapterPreference, MessageKey> = {
  auto: 'settings.graphics.adapter.auto',
  discrete: 'settings.graphics.adapter.discrete',
  integrated: 'settings.graphics.adapter.integrated',
};

const CONTROL_MODE_OPTIONS: readonly ControlMode[] = ['click', 'keyboard'];

const CONTROL_MODE_LABEL_KEYS: Record<ControlMode, MessageKey> = {
  click: 'settings.controls.click',
  keyboard: 'settings.controls.keyboard',
};

export function SettingsPanel() {
  const { t } = useTranslation();
  const locale = useGameStore((state) => state.locale);
  const setLocale = useGameStore((state) => state.setLocale);
  const graphics = useGameStore((state) => state.graphics);
  const setGraphics = useGameStore((state) => state.setGraphics);
  const graphicsAdapter = useGameStore((state) => state.graphicsAdapter);
  const setGraphicsAdapter = useGameStore((state) => state.setGraphicsAdapter);
  const adaptiveQuality = useGameStore((state) => state.adaptiveQuality);
  const setAdaptiveQuality = useGameStore((state) => state.setAdaptiveQuality);
  const controlMode = useGameStore((state) => state.controlMode);
  const setControlMode = useGameStore((state) => state.setControlMode);
  const resetCamera = useGameStore((state) => state.resetCamera);
  const status = useRoomStore((state) => state.status);
  const playerCount = useRoomStore((state) => state.players.length);
  const latencyMs = useRoomStore((state) => state.latencyMs);
  const lastError = useRoomStore((state) => state.lastError);
  const rendererLabel = useRendererLabel();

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

      <section className="settings-section settings-section--wide">
        <h3 className="panel-section-title">{t('settings.graphics.adaptive')}</h3>
        <div
          className="segmented segmented--wrap"
          role="group"
          aria-label={t('settings.graphics.adaptive')}
        >
          {([true, false] as const).map((enabled) => (
            <button
              key={String(enabled)}
              type="button"
              className="segmented__button"
              aria-pressed={adaptiveQuality === enabled}
              onClick={() => setAdaptiveQuality(enabled)}
            >
              {t(enabled ? 'settings.graphics.adaptive.on' : 'settings.graphics.adaptive.off')}
            </button>
          ))}
        </div>
        <p className="settings-hint">{t('settings.graphics.adaptive.description')}</p>
      </section>

      <section className="settings-section settings-section--wide">
        <h3 className="panel-section-title">{t('settings.graphics.adapter')}</h3>
        <div
          className="segmented segmented--wrap"
          role="group"
          aria-label={t('settings.graphics.adapter')}
        >
          {GRAPHICS_ADAPTER_PREFERENCES.map((preference) => (
            <button
              key={preference}
              type="button"
              className="segmented__button"
              aria-pressed={graphicsAdapter === preference}
              onClick={() => setGraphicsAdapter(preference)}
            >
              {t(ADAPTER_LABEL_KEYS[preference])}
            </button>
          ))}
        </div>
        <p className="settings-hint settings-hint--renderer" aria-live="polite">
          {rendererLabel
            ? t('settings.graphics.adapter.detected', { renderer: rendererLabel })
            : t('settings.graphics.adapter.unknown')}
        </p>
        <p className="settings-hint">{t('settings.graphics.adapter.description')}</p>
        <p className="settings-hint">{t('settings.graphics.adapter.note')}</p>
      </section>

      <section className="settings-section settings-section--wide">
        <h3 className="panel-section-title">{t('settings.controls.mode')}</h3>
        <div
          className="segmented segmented--wrap"
          role="group"
          aria-label={t('settings.controls.mode')}
        >
          {CONTROL_MODE_OPTIONS.map((mode) => (
            <button
              key={mode}
              type="button"
              className="segmented__button"
              aria-pressed={controlMode === mode}
              onClick={() => setControlMode(mode)}
            >
              {t(CONTROL_MODE_LABEL_KEYS[mode])}
            </button>
          ))}
        </div>
        <p className="settings-hint">{t('settings.controls.hint')}</p>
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
          <span className="status-chip__text">
            {status === 'online'
              ? t('top.online', { count: playerCount })
              : t(connectionLabelKey(status, lastError))}
          </span>
        </span>
        {latencyMs !== null ? (
          <span className="latency-chip">{t('top.latency', { ms: Math.round(latencyMs) })}</span>
        ) : null}
      </section>

      <section className="settings-section settings-section--wide">
        <h3 className="panel-section-title">{t('settings.about')}</h3>
        <p className="settings-legal">{t('settings.legal')}</p>
        <p className="settings-legal">
          <a href={MAKEHUMAN_CREDITS_PATH} target="_blank" rel="noreferrer">
            {t('settings.credits')}
          </a>
        </p>
      </section>
    </div>
  );
}
