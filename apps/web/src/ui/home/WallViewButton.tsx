import { WALL_VIEWS } from '@the-simsis/game-config';
import { BrickWall } from 'lucide-react';
import { useGameStore, useTranslation } from '../../state/useGameStore';
import { IconButton } from '../components/IconButton';
import { WALL_VIEW_LABEL_KEYS } from '../data';

/**
 * In the home editor, the next way of drawing the inner walls (TASK-074); the Home panel has all
 * three.
 */
export function WallViewButton() {
  const { t } = useTranslation();
  const wallView = useGameStore((state) => state.wallView);
  const change = () => {
    const next = WALL_VIEWS[(WALL_VIEWS.indexOf(wallView) + 1) % WALL_VIEWS.length]!;
    const { setWallView, showToast } = useGameStore.getState();
    setWallView(next);
    showToast(t('home.walls.changed', { view: t(WALL_VIEW_LABEL_KEYS[next]) }));
  };
  return (
    <IconButton
      label={t('home.walls.change', { view: t(WALL_VIEW_LABEL_KEYS[wallView]) })}
      onClick={change}
    >
      <BrickWall size={20} aria-hidden="true" />
    </IconButton>
  );
}
