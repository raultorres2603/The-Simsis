import { WALL_VIEWS } from '@the-simsis/game-config';
import { BrickWall, Maximize, Maximize2, Minimize2, Sofa, ZoomIn, ZoomOut } from 'lucide-react';
import { useRef } from 'react';
import { openHomeEditor } from '../../home/homeEditor';
import { useGameStore, useTranslation } from '../../state/useGameStore';
import { useWorldStore } from '../../state/useWorldStore';
import { IconButton } from '../components/IconButton';
import { WALL_VIEW_LABEL_KEYS } from '../data';
import { CareButtons } from './CareButtons';
import { EmoteButton } from './EmoteButton';
import { NeedsHud } from './NeedsHud';
import { fullscreenUnavailableMessageKey, useFullscreen } from './useFullscreen';

/** At home, the next way of drawing the inner walls (TASK-074); the Home panel has all three. */
function WallViewButton() {
  const { t } = useTranslation();
  const wallView = useGameStore((state) => state.wallView);
  const atHome = useWorldStore((state) => state.mapId === 'house');
  if (!atHome) return null;
  const change = () => {
    const next = WALL_VIEWS[(WALL_VIEWS.indexOf(wallView) + 1) % WALL_VIEWS.length]!;
    const { setWallView, showToast } = useGameStore.getState();
    setWallView(next);
    showToast(t('home.walls.changed', { view: t(WALL_VIEW_LABEL_KEYS[next]) }));
  };
  return (
    <IconButton
      label={t('home.walls.change', { view: t(WALL_VIEW_LABEL_KEYS[wallView]) })}
      className="zoom-button"
      onClick={change}
    >
      <BrickWall size={20} aria-hidden="true" />
    </IconButton>
  );
}

/** At home, the way into the home editor (TASK-076); the Home panel has it too. */
function EditHomeButton() {
  const { t } = useTranslation();
  const atHome = useWorldStore((state) => state.mapId === 'house');
  if (!atHome) return null;
  return (
    <IconButton label={t('home.edit')} className="zoom-button" onClick={openHomeEditor}>
      <Sofa size={20} aria-hidden="true" />
    </IconButton>
  );
}

export function ZoomControls() {
  const { t } = useTranslation();
  const controlMode = useGameStore((state) => state.controlMode);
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
      <div className="hud-zoom__row">
        <EditHomeButton />
        <WallViewButton />
        <EmoteButton />
      </div>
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
      <p className="hud-hint">{t(controlMode === 'click' ? 'hud.hint.click' : 'hud.hint')}</p>
    </div>
  );
}
