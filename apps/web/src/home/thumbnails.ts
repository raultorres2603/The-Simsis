/**
 * Pictures of the products of the home editor (TASK-076), by sku. The scene takes them with its own
 * models and materials, so they cost no download and always look like what is bought.
 */
let pictures: ReadonlyMap<string, string> = new Map();
const listeners = new Set<() => void>();

export function getThumbnails(): ReadonlyMap<string, string> {
  return pictures;
}

export function addThumbnail(sku: string, url: string): void {
  pictures = new Map(pictures).set(sku, url);
  for (const listener of listeners) listener();
}

/** Pictures whose pixels are on their way. */
const waiting = new Set<string>();
const failures = new Map<string, number>();
/** A change of the engine may cut one short, so it is asked for again. */
const MAX_TRIES = 3;

/** Whether nobody has asked for this picture yet. */
export const isThumbnailMissing = (key: string): boolean => !pictures.has(key) && !waiting.has(key);

/** Adds the picture when its pixels arrive. One that keeps failing stays empty: the card shows its icon. */
export async function awaitThumbnail(key: string, picture: Promise<string | null>): Promise<void> {
  waiting.add(key);
  try {
    addThumbnail(key, (await picture) ?? '');
  } catch {
    const tries = (failures.get(key) ?? 0) + 1;
    failures.set(key, tries);
    if (tries >= MAX_TRIES) addThumbnail(key, '');
  } finally {
    waiting.delete(key);
  }
}

export function subscribeThumbnails(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Key of the picture of a finish (TASK-077), beside the skus of the furniture. */
export function finishPictureKey(finish: { surface: string; code: string }): string {
  return `finish:${finish.surface}:${finish.code}`;
}

/** Key of the picture of a recipe (TASK-087). */
export const recipePictureKey = (recipeId: string): string => `recipe:${recipeId}`;
