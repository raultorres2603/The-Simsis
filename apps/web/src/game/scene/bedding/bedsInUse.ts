import type { BedViews } from '../../world/bed';

/** The beds that are drawn apart, because somebody moves their blanket. As one text, to draw again when it changes. */
export const bedsInUse = (all: BedViews): string =>
  Object.values(all)
    .map(({ objectId }) => objectId)
    .sort()
    .join(' ');
