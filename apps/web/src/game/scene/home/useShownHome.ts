import { STARTER_HOME, type HomeDesign } from '@the-simsis/game-config';
import { useMemo } from 'react';
import { useGameStore } from '../../../state/useGameStore';
import { useWorldStore } from '../../../state/useWorldStore';

/** The home on screen: the saved one, or the draft with what the tool in hand would do to it. */
export function useShownHome(): HomeDesign {
  const saved = useGameStore((state) => state.home);
  const draft = useWorldStore((state) => state.homeEditor?.draft);
  const walls = useWorldStore((state) => state.homeEditor?.structure);
  // A finish is tried on; a wall is only marked (`WorksScene`) until it is built.
  const tried = useWorldStore(({ homeEditor: editor }) =>
    editor?.tool?.kind === 'finish' ? editor.preview?.structure : null,
  );
  const items = draft ?? saved?.items ?? STARTER_HOME.items;
  const structure = tried ?? walls ?? saved?.structure ?? STARTER_HOME.structure;
  return useMemo(() => ({ items, structure }), [items, structure]);
}
