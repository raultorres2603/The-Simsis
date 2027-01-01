import type { MessageKey } from '@the-simsis/game-config';
import { useTranslation } from '../../state/useGameStore';

/** Says that what comes after it is an example and not the game of the player (TASK-106). */
export function DemoNotice({ textKey }: { textKey: MessageKey }) {
  const { t } = useTranslation();
  return (
    <p className="demo-notice" role="note">
      <span className="badge badge--gold">{t('brand.demo')}</span>
      {t(textKey)}
    </p>
  );
}
