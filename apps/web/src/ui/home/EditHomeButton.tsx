import { Sofa } from 'lucide-react';
import { openHomeEditor } from '../../home/homeEditor';
import { useTranslation } from '../../state/useGameStore';
import { useWorldStore } from '../../state/useWorldStore';
import { IconButton } from '../components/IconButton';

/** At home, the way into the home editor (TASK-076); the Home panel has it too. */
export function EditHomeButton() {
  const { t } = useTranslation();
  const atHome = useWorldStore((state) => state.mapId === 'house');
  if (!atHome) return null;
  return (
    <IconButton label={t('home.edit')} className="hud-control" onClick={openHomeEditor}>
      <Sofa size={20} aria-hidden="true" />
    </IconButton>
  );
}
