import type { WorkPose } from './workLayer';

/** What the character of the player does with the hands: the handle of the door, or a part of a table. */
export const playerHands: { current: WorkPose | null } = { current: null };
