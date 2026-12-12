import type { MessageKey } from '@the-simsis/game-config';
import { useEffect, useState } from 'react';
import { useTranslation } from '../state/useGameStore';
import { bootProgress, useBootStore } from './bootStore';

/** The overlay only appears if the boot takes longer than a quick repaint. */
const REVEAL_DELAY_MS = 250;

/**
 * Real-progress loading screen. It owns the first paint together with the
 * plaza canvas, so the login panel never flashes for a stored session and the
 * HUD never appears over an uncompiled scene.
 *
 * It contains no focusable element: keyboard focus stays on the document until
 * the gate decides which interactive screen mounts.
 */
export function BootScreen({ mapLabelKey }: { mapLabelKey: MessageKey }) {
  const { t } = useTranslation();
  const assetRatio = useBootStore((state) => state.assetRatio);
  const sceneRatio = useBootStore((state) => state.sceneRatio);
  const progress = bootProgress(assetRatio, sceneRatio);
  const percent = Math.round(progress * 100);
  const label = assetRatio < 1 ? mapLabelKey : 'boot.graphics';

  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setVisible(true), REVEAL_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <div className={`boot-screen${visible ? ' boot-screen--visible' : ''}`} data-ui-layer="true">
      <div className="boot-screen__inner">
        <p className="boot-screen__brand">
          {t('brand.name')}
          <span>{t('brand.area')}</span>
        </p>
        <div
          className="boot-screen__bar"
          role="progressbar"
          aria-label={t(label)}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          aria-valuetext={t('boot.progress', { percent })}
        >
          <span
            className="boot-screen__fill"
            style={{ transform: `scaleX(${progress.toFixed(3)})` }}
          />
        </div>
        <p className="boot-screen__status" role="status" aria-live="polite">
          {t(label)}
          <span className="boot-screen__percent" aria-hidden="true">
            {percent}%
          </span>
        </p>
      </div>
    </div>
  );
}
