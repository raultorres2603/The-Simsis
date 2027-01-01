import { useGameStore } from '../../state/useGameStore';
import { useWorldStore } from '../../state/useWorldStore';

export interface RealCounts {
  /** Without a job: `undefined` is not read yet, which is not the same. */
  readonly isJobless: boolean;
  readonly hasDelivery: boolean;
}

/** The only things of the menu that carry a number. Nothing of a demonstration does (TASK-106). */
export function useRealCounts(): RealCounts {
  const isJobless = useGameStore((state) => state.job === null);
  const hasDelivery = useWorldStore((state) => state.delivery !== null);
  return { isJobless, hasDelivery };
}
