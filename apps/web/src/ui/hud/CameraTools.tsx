import { Maximize, Maximize2, Minimize2, ZoomIn, ZoomOut } from 'lucide-react';
import { useRef } from 'react';
import { useGameStore, useTranslation } from '../../state/useGameStore';
import { IconButton } from '../components/IconButton';
import { usePanelClose } from '../components/PanelShell';
import { ZOOM_STEP } from './hudKeys';
import { fullscreenUnavailableMessageKey, useFullscreen } from './useFullscreen';

/**
 * The camera and the full screen, at the foot of the menu. Zooming leaves it open, to do it again.
 */
export function CameraTools() {
  const { t } = useTranslation();
  const closeMenu = usePanelClose();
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
    closeMenu();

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
    <div className="menu-camera" role="group" aria-label={t('settings.camera')}>
      <IconButton label={t('hud.zoomIn')} onClick={() => nudgeZoom(ZOOM_STEP)}>
        <ZoomIn size={20} aria-hidden="true" />
      </IconButton>
      <IconButton label={t('hud.zoomOut')} onClick={() => nudgeZoom(-ZOOM_STEP)}>
        <ZoomOut size={20} aria-hidden="true" />
      </IconButton>
      <IconButton
        label={t('hud.resetView')}
        onClick={() => {
          closeMenu();
          resetCamera();
        }}
      >
        <Maximize size={20} aria-hidden="true" />
      </IconButton>
      <IconButton
        label={t(isFullscreen ? 'hud.exitFullscreen' : 'hud.fullscreen')}
        onClick={handleToggleFullscreen}
      >
        {isFullscreen ? (
          <Minimize2 size={20} aria-hidden="true" />
        ) : (
          <Maximize2 size={20} aria-hidden="true" />
        )}
      </IconButton>
    </div>
  );
}
