import { Maximize, ZoomIn, ZoomOut } from 'lucide-react';
import { useGameStore, useTranslation } from '../../state/useGameStore';
import { IconButton } from '../components/IconButton';
import { EmoteButton } from './EmoteButton';

export function ZoomControls() {
  const { t } = useTranslation();
  const nudgeZoom = useGameStore((state) => state.nudgeZoom);
  const resetCamera = useGameStore((state) => state.resetCamera);

  return (
    <div className="hud-zoom">
      <EmoteButton />
      <div className="zoom-actions">
        <IconButton label={t('hud.zoomIn')} className="zoom-button" onClick={() => nudgeZoom(0.12)}>
          <ZoomIn size={20} aria-hidden="true" />
        </IconButton>
        <IconButton
          label={t('hud.zoomOut')}
          className="zoom-button"
          onClick={() => nudgeZoom(-0.12)}
        >
          <ZoomOut size={20} aria-hidden="true" />
        </IconButton>
        <IconButton label={t('hud.resetView')} className="zoom-button" onClick={resetCamera}>
          <Maximize size={20} aria-hidden="true" />
        </IconButton>
      </div>
      <p className="hud-hint">{t('hud.hint')}</p>
    </div>
  );
}
