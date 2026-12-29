import type { BathroomPlan } from '@the-simsis/game-config';
import type { BathroomAct, BathroomVisit, Vec2 } from '@the-simsis/game-types';

/**
 * Somebody in the bathroom (TASK-091), kept in the socket so that it survives hibernation. The room counts the
 * time: the browser only shows it.
 */
export interface Bathing {
  readonly itemId: string;
  readonly act: BathroomAct;
  /** Where they were when they asked: every browser works the visit out from there. */
  readonly from: Vec2;
  readonly heading: number;
  readonly askedAt: number;
  /** Null while the others are still in the room. */
  readonly startedAt: number | null;
  readonly seconds: number;
  /** The part that counts for the need, in seconds. */
  readonly main: { readonly from: number; readonly to: number };
  readonly end: { readonly position: Vec2; readonly heading: number };
  /** The room nobody else may be in. */
  readonly closedRoom: number | null;
  readonly isGivenBack: boolean;
}

export function beginBathing(
  itemId: string,
  { act, seconds, main, end }: BathroomPlan,
  { position, rotation }: { readonly position: Vec2; readonly rotation: number },
  closedRoom: number | null,
  now: number,
): Bathing {
  return {
    itemId,
    act,
    from: position,
    heading: rotation,
    askedAt: now,
    startedAt: null,
    seconds,
    main,
    end,
    closedRoom,
    isGivenBack: false,
  };
}

export const isWaiting = ({ startedAt }: Bathing): boolean => startedAt === null;

/** Seconds since it began, and none while waiting. */
export const secondsOf = ({ startedAt }: Bathing, now: number): number =>
  startedAt === null ? 0 : Math.max(0, now - startedAt) / 1000;

/** How much of what counts is done, from 0 to 1. */
export function mainShare(bathing: Bathing, now: number): number {
  const { from, to } = bathing.main;
  return Math.min(1, Math.max(0, (secondsOf(bathing, now) - from) / (to - from)));
}

/** Goes straight to what comes after the washing. */
export const cutShort = (bathing: Bathing, now: number): Bathing => ({
  ...bathing,
  startedAt: now - bathing.main.to * 1000,
});

export function visitOf(bathing: Bathing, now: number): BathroomVisit {
  const { itemId, act, from, heading, startedAt } = bathing;
  const elapsedMs = startedAt === null ? null : Math.round(now - startedAt);
  return { itemId, act, from, heading, elapsedMs };
}
