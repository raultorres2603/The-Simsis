import type { Performance } from '../assembly/AssemblyStage';

/**
 * What the character of this window does with the furniture (TASK-087). Mutable: the scene writes it once a frame
 * and the avatar reads it. The room is told where they walk, as with any other walk.
 */
export const activityPerformer: { performance: Performance | null } = { performance: null };
