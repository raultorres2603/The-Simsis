import { describe, expect, it } from 'vitest';
import { postureFor } from './posture';

const reaching = (y: number, z: number) => postureFor([{ y, z }], y);

describe('bending to reach (TASK-090)', () => {
  it('stands straight for what is before the chest', () => {
    expect(reaching(1.05, 0.3)).toEqual({ lean: 0, crouch: 0 });
  });

  it('leans over a worktop with straight knees, and more for what is at its back', () => {
    const near = reaching(0.95, 0.42);
    const far = reaching(0.95, 0.65);
    expect(near.crouch).toBeLessThan(0.05);
    expect(far.lean).toBeGreaterThan(near.lean + 0.2);
  });

  it('goes down with the knees for a low shelf, with the back less bent than its limit', () => {
    const { lean, crouch } = reaching(0.4, 0.45);
    expect(crouch).toBeGreaterThan(0.45);
    expect(lean).toBeLessThan(0.7);
  });

  it('changes little by little with the height', () => {
    let last = reaching(1.1, 0.45);
    for (let y = 1.09; y > 0.1; y -= 0.01) {
      const now = reaching(y, 0.45);
      expect(Math.abs(now.lean - last.lean), `${y}`).toBeLessThan(0.09);
      expect(Math.abs(now.crouch - last.crouch), `${y}`).toBeLessThan(0.03);
      last = now;
    }
  });
});
