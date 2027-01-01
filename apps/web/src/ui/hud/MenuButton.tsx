import { Menu } from 'lucide-react';
import { useGameStore, useTranslation } from '../../state/useGameStore';
import { IconButton } from '../components/IconButton';
import { useRealCounts } from './realCounts';

/** The way to everything that is not on the screen. */
export function MenuButton() {
  const { t } = useTranslation();
  const openPanel = useGameStore((state) => state.openPanel);
  const { isJobless, hasDelivery } = useRealCounts();
  const count = Number(isJobless) + Number(hasDelivery);
  return (
    <IconButton
      label={count > 0 ? t('menu.openWith', { count }) : t('menu.open')}
      className="hud-control hud-menu-button"
      onClick={() => openPanel('menu')}
    >
      <Menu size={22} aria-hidden="true" />
      {count > 0 ? (
        <span className="hud-count" aria-hidden="true">
          {count}
        </span>
      ) : null}
    </IconButton>
  );
}
