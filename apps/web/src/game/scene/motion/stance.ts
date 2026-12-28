import type { PlantOptions } from './characterMotion';

const LYING: ReadonlySet<string> = new Set(['LieDown', 'Sleeping', 'WakeUp']);
const SEATED = /^Sit|^StandUp$/;

/** How the feet meet the floor while an action clip plays, or while none does (`null`). */
export function bodyStance(clip: string | null): PlantOptions['stance'] {
  if (clip === null) return 'standing';
  if (LYING.has(clip)) return 'none';
  return SEATED.test(clip) ? 'seated' : 'standing';
}
