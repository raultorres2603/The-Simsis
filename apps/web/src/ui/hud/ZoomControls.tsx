import { Maximize, Maximize2, Minimize2, ZoomIn, ZoomOut } from 'lucide-react';
import { useRef } from 'react';
import { useGameStore, useTranslation } from '../../state/useGameStore';
import { IconButton } from '../components/IconButton';
import { CareButtons } from './CareButtons';
import { EmoteButton } from './EmoteButton';
import { NeedsHud } from './NeedsHud';
import { fullscreenUnavailableMessageKey, useFullscreen } from './useFullscreen';

export function ZoomControls() {
  const { t } = useTranslation();
  const nudgeZoom = useGameStore((state) => state.nudgeZoom);
  const resetCamera = useGameStore((state) => state.resetCamera);
  const showToast = useGameStore((state) => state.showToast);
  const { isFullscreen, toggleFullscreen } = useFullscreen();
  const togglePending = useRef(false);

  const handleToggleFullscreen = () => {
    // The hook shares one in-flight request; this guard also keeps repeated
    // activations from mapping the same failure to a second toast.
    if (togglePending.current) return;
    togglePending.current = true;

    void toggleFullscreen()
      .then((result) => {
        const messageKey = fullscreenUnavailableMessageKey(result);
        if (messageKey) showToast(t(messageKey));
      })
      .finally(() => {
        togglePending.current = false;
      });
  };

  return (
    <div className="hud-zoom">
      <NeedsHud />
      <CareButtons />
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
        <IconButton
          label={isFullscreen ? t('hud.exitFullscreen') : t('hud.fullscreen')}
          className="zoom-button"
          onClick={handleToggleFullscreen}
        >
          {isFullscreen ? (
            <Minimize2 size={20} aria-hidden="true" />
          ) : (
            <Maximize2 size={20} aria-hidden="true" />
          )}
        </IconButton>
      </div>
      <p className="hud-hint">{t('hud.hint')}</p>
    </div>
  );
}
