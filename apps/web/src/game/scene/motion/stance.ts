import type { PlantOptions } from './characterMotion';

const LYING: ReadonlySet<string> = new Set(['LieDown', 'Sleeping', 'WakeUp']);
const ONTO_OR_OFF_A_BED: ReadonlySet<string> = new Set(['LieDown', 'WakeUp']);
const SEATED = /^Sit|^StandUp$/;

/** How the feet meet the floor while an action clip plays, or while none does (`null`). */
export function bodyStance(clip: string | null): PlantOptions['stance'] {
  if (clip === null) return 'standing';
  if (LYING.has(clip)) return 'none';
  return SEATED.test(clip) ? 'seated' : 'standing';
}

/**
 * Whether the body is on its way to lying or back. Its legs push then against more of a skirt than
 * there is, and the cloth would open over a knee: it follows the bones meanwhile (TASK-096).
 */
export function isLyingDownOrUp(clip: string | null): boolean {
  return clip !== null && ONTO_OR_OFF_A_BED.has(clip);
}
