import { useEffect, useState } from 'react';
import { useGameStore, useTranslation } from '../../state/useGameStore';
import { noteControlsUsed, shouldShowControlsHint } from './controlsHint';

/** How far the character walks before the help has done its job. */
const WALKED_ENOUGH = 1.5;
/** A longer step between two samples is a door or a seat, not a walk. */
const LONGEST_STEP = 1;

/** The help with the controls, until the player has walked (TASK-106). It is always in Settings. */
export function ControlsHint() {
  const { t } = useTranslation();
  const controlMode = useGameStore((state) => state.controlMode);
  const [isShown, setIsShown] = useState(() => shouldShowControlsHint());

  useEffect(() => {
    if (!isShown) return undefined;
    let walked = 0;
    return useGameStore.subscribe(({ localPosition: now }, { localPosition: before }) => {
      const step = Math.hypot(now.x - before.x, now.z - before.z);
      if (step < LONGEST_STEP) walked += step;
      if (walked < WALKED_ENOUGH) return;
      noteControlsUsed();
      setIsShown(false);
    });
  }, [isShown]);

  if (!isShown) return null;
  const isTouch = window.matchMedia('(pointer: coarse)').matches;
  if (isTouch) return <p className="hud-hint hud-card">{t('hud.hint.touch')}</p>;
  return (
    <p className="hud-hint hud-card">
      {t(controlMode === 'click' ? 'hud.hint.click' : 'hud.hint')}
    </p>
  );
}
