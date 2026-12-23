/**
 * Resizing a WebGL canvas (a new pixel ratio from adaptive quality, or a new CSS size) clears it.
 * R3F resizes from a React commit, which can land after this frame was drawn and before the browser
 * paints it, so the player saw one black or sky-coloured frame. Drawing again in the same task means
 * a cleared canvas is never presented.
 *
 * R3F subscribes its own resize listener when the store is created, so the canvas already has its
 * new size when this one runs.
 */
import type { RootStore } from '@react-three/fiber';

export function redrawOnResize(
  store: Pick<RootStore, 'subscribe'>,
  isPaused: () => boolean,
): () => void {
  return store.subscribe((state, previous) => {
    if (state.size === previous.size && state.viewport.dpr === previous.viewport.dpr) return;
    // A paused canvas (the character creator is open) redraws when its loop resumes.
    if (isPaused()) return;
    // The same scene time: this frame replaces the one that was cleared.
    state.advance(state.clock.elapsedTime);
  });
}
