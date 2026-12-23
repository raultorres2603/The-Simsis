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

export function subscribeThumbnails(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
