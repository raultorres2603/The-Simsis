import type { Equipment } from '@the-simsis/game-config';
import type { AvatarAppearance } from '@the-simsis/game-types';
import { useEffect, useMemo, useState } from 'react';
import { useGameStore } from '../../state/useGameStore';
import { bodyTexturePaths } from './bodyTextures';
import { clothDetailOf, getWardrobeQuality } from '../wardrobe/wardrobeQuality';
import { bodySex, texturePath } from './wornCatalog';
import { clothFiles, useResources, wornFiles } from './wornLoader';
import { PYJAMA_LOOKS, resolveWornLooks, type WornLook } from './wornLooks';

export interface CharacterLook {
  readonly appearance: AvatarAppearance;
  readonly equipment: Equipment;
  readonly fitted: readonly WornLook[];
  /** Every file of this look has loaded or failed. */
  readonly complete: boolean;
  /** The files of its cloth are among them. */
  readonly hasCloth: boolean;
}

type Files = Pick<CharacterLook, 'appearance' | 'fitted' | 'hasCloth'>;

function lookFiles(look: Files): string[] {
  const assets = look.fitted.map((item) => item.asset);
  const sex = bodySex(look.appearance.characterModel);
  return [
    ...bodyTexturePaths(look.appearance),
    ...wornFiles(assets, sex),
    ...look.fitted.flatMap(({ texture }) => (texture ? texturePath(texture) : [])),
    ...(look.hasCloth ? clothFiles(assets, sex) : []),
  ];
}

/**
 * The look a character should draw now. A change of clothes keeps the previous
 * look on screen until every file of the new one is here, so nobody flashes
 * half dressed; only the first look and a change of body start in the default
 * outfit. A change without new files (a colour) applies in the same render.
 */
export function useCharacterLook(
  appearance: AvatarAppearance,
  equipment: Equipment,
  isLocal: boolean,
  /** Dev gallery only: fitted items to show instead of the equipped ones. */
  override?: readonly WornLook[],
  /** The pyjama is at hand: its files load before anything comes off (TASK-098). */
  hasPyjama = false,
): CharacterLook {
  const fitted = useMemo(() => {
    const own = override ?? resolveWornLooks(appearance, equipment);
    return hasPyjama ? [...own, ...PYJAMA_LOOKS] : own;
  }, [appearance, equipment, hasPyjama, override]);
  const hasCloth = useGameStore(
    (state) => clothDetailOf(getWardrobeQuality(state.graphics), isLocal) !== null,
  );
  const wanted = useMemo(
    () => lookFiles({ appearance, fitted, hasCloth }),
    [appearance, fitted, hasCloth],
  );
  const [shown, setShown] = useState<CharacterLook>({
    appearance,
    equipment,
    fitted,
    complete: false,
    hasCloth,
  });
  // The files on screen stay in memory while the next look loads.
  const ready = useResources(wanted);
  useResources(useMemo(() => lookFiles(shown), [shown]));

  const current =
    shown.complete &&
    shown.appearance === appearance &&
    shown.equipment === equipment &&
    shown.fitted === fitted &&
    shown.hasCloth === hasCloth;
  if (ready && !current) {
    const next = { appearance, equipment, fitted, complete: true, hasCloth };
    setShown(next);
    return next;
  }
  if (!ready && shown.appearance.characterModel !== appearance.characterModel) {
    const next = { appearance, equipment, fitted, complete: false, hasCloth };
    setShown(next);
    return next;
  }
  return shown;
}

/** Longest wait for the first look; after it the character shows whatever has loaded. */
const FIRST_LOOK_WAIT_MS = 6000;

/**
 * True while a character that has never been drawn still waits for its skin, hair
 * and clothes. The caller shows the loading figure meanwhile, not a bald mannequin.
 */
export function useAwaitingFirstLook(complete: boolean): boolean {
  const [waiting, setWaiting] = useState(!complete);
  if (waiting && complete) setWaiting(false);
  useEffect(() => {
    if (!waiting) return;
    const timer = window.setTimeout(() => setWaiting(false), FIRST_LOOK_WAIT_MS);
    return () => window.clearTimeout(timer);
  }, [waiting]);
  return waiting && !complete;
}
