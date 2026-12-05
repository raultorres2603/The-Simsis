import { describe, expect, it } from 'vitest';
import { PLAYER_SPEED, ROOM_LIMITS, clampMoveStep, moveBudgetSeconds } from './gameplay';
import { moveWithCollision } from './world';

const START = { x: 0.8, z: 5.4 } as const;
const FAR_TARGET = { x: 200, z: 200 } as const;

describe('time-authoritative movement', () => {
  it('cannot spend more than the elapsed-time budget across rapid messages', () => {
    let position: { x: number; z: number } = { ...START };
    let lastMoveAt = 1_000_000;

    for (let message = 0; message < 20; message += 1) {
      const now = lastMoveAt + 1;
      const elapsed = moveBudgetSeconds(lastMoveAt, now);
      const target = clampMoveStep(position, FAR_TARGET, elapsed);
      position = moveWithCollision(position, target.x - position.x, target.z - position.z);
      lastMoveAt = now;
    }

    const allowedDistance = PLAYER_SPEED * (20 / 1000);
    const travelled = Math.hypot(position.x - START.x, position.z - START.z);

    expect(travelled).toBeGreaterThan(0);
    expect(travelled).toBeLessThanOrEqual(allowedDistance + 1e-9);
  });

  it('accepts normal 10 Hz snapshots at the player speed', () => {
    let position: { x: number; z: number } = { ...START };
    let lastMoveAt = 1_000_000;

    for (let snapshot = 0; snapshot < 10; snapshot += 1) {
      const now = lastMoveAt + 100;
      const desired = { x: position.x + PLAYER_SPEED * 0.1, z: position.z };
      const elapsed = moveBudgetSeconds(lastMoveAt, now);
      const target = clampMoveStep(position, desired, elapsed);
      position = moveWithCollision(position, target.x - position.x, target.z - position.z);
      lastMoveAt = now;
    }

    expect(position.x).toBeCloseTo(START.x + PLAYER_SPEED, 6);
    expect(position.z).toBeCloseTo(START.z, 6);
  });

  it('caps the catch-up distance after a long pause', () => {
    const elapsed = moveBudgetSeconds(1_000, 31_000);
    expect(elapsed).toBe(ROOM_LIMITS.maxMoveElapsedSeconds);

    const target = clampMoveStep(START, { x: 100, z: START.z }, elapsed);
    expect(target.x - START.x).toBeCloseTo(PLAYER_SPEED * ROOM_LIMITS.maxMoveElapsedSeconds, 6);
    expect(target.z).toBe(START.z);
  });

  it('returns the requested position when it fits inside the budget', () => {
    const desired = { x: START.x + 0.2, z: START.z - 0.1 };
    expect(clampMoveStep(START, desired, 0.2)).toEqual(desired);
  });
});
