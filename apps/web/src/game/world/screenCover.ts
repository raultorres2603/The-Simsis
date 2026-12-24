import { useWorldStore } from '../../state/useWorldStore';

export const FADE_MS = 350;

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/** Reduced motion is an instant cut: no fade time at all. */
export function fadeDurationMs(): number {
  return prefersReducedMotion() ? 0 : FADE_MS;
}

export const wait = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });

export async function coverScreen(): Promise<void> {
  useWorldStore.getState().setCover('black');
  await wait(fadeDurationMs());
}

export function uncoverScreen(): void {
  useWorldStore.getState().setCover('clear');
}
