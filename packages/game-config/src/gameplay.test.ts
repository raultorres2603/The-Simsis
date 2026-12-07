import { describe, expect, it } from 'vitest';
import {
  PLAYER_SPEED,
  ROOM_LIMITS,
  RUN_SPEED,
  canSendEmote,
  clampMoveStep,
  moveBudgetSeconds,
} from './gameplay';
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
      // West along the plaza is clear of the fountain, benches, and beds.
      const desired = { x: position.x - PLAYER_SPEED * 0.1, z: position.z };
      const elapsed = moveBudgetSeconds(lastMoveAt, now);
      const target = clampMoveStep(position, desired, elapsed);
      position = moveWithCollision(position, target.x - position.x, target.z - position.z);
      lastMoveAt = now;
    }

    expect(position.x).toBeCloseTo(START.x - PLAYER_SPEED, 6);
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

  it('clamps to RUN_SPEED when running', () => {
    const start = { x: 0, z: 0 };
    const target = { x: 10, z: 0 }; // 10 units away
    const elapsed = 0.1; // 100ms
    const result = clampMoveStep(start, target, elapsed, RUN_SPEED);
    // Expected: distance capped at RUN_SPEED * elapsed = 5.8 * 0.1 = 0.58
    const distance = Math.hypot(result.x - start.x, result.z - start.z);
    expect(distance).toBeCloseTo(0.58, 2);
  });

  it('RUN_SPEED is greater than PLAYER_SPEED', () => {
    expect(RUN_SPEED).toBeGreaterThan(PLAYER_SPEED);
  });
});

describe('emote cooldown', () => {
  it('exposes a 2000 ms emote cooldown', () => {
    expect(ROOM_LIMITS.emoteCooldownMs).toBe(2000);
  });

  it('allows the first emote when lastEmoteAt is zero', () => {
    expect(canSendEmote(0, 1_000_000)).toBe(true);
  });

  it('rejects a second emote inside the cooldown window', () => {
    expect(canSendEmote(1_000_000, 1_001_999)).toBe(false);
  });

  it('allows an emote at the exact cooldown boundary', () => {
    expect(canSendEmote(1_000_000, 1_002_000)).toBe(true);
  });

  it('allows an emote well after the cooldown', () => {
    expect(canSendEmote(1_000_000, 1_005_000)).toBe(true);
  });

  it('rejects non-finite timestamps', () => {
    expect(canSendEmote(NaN, 1_000_000)).toBe(false);
    expect(canSendEmote(1_000_000, NaN)).toBe(false);
    expect(canSendEmote(Infinity, 1_000_000)).toBe(false);
  });

  it('rejects backwards clock (now < lastEmoteAt)', () => {
    expect(canSendEmote(1_000_000, 999_999)).toBe(false);
  });
});
