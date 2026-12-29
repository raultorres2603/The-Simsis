import type { Performance } from '../assembly/AssemblyStage';

/**
 * What everybody in a bathroom does with the body (TASK-091), by the id of the player. Mutable: the scene writes it
 * once a frame and the avatars read it.
 */
export const bathers = new Map<string, Performance>();
