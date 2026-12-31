import { describe, expect, it } from 'vitest';
import { BlanketCloth } from './BlanketCloth';
import { BlanketShape, blanketSize, closedEdge, openEdge } from './blanketShape';

const FRAME = 1 / 30;

describe('a blanket of cloth (TASK-098)', () => {
  it('is only solved while it is pulled, and lies still on its shape afterwards', () => {
    const size = blanketSize('bed', 'medium');
    const shape = new BlanketShape(size);
    const cloth = new BlanketCloth(shape);
    const [open, closed] = [openEdge(size), closedEdge(size)];
    shape.update(null, () => open);
    expect(cloth.update(FRAME, false)).toBe(shape.places);

    let farthest = 0;
    for (let frame = 0; frame <= 40; frame += 1) {
      shape.update(null, () => open + ((closed - open) * frame) / 40);
      const shown = cloth.update(FRAME, true);
      for (const [i, value] of shown.entries()) {
        expect(Number.isFinite(value)).toBe(true);
        farthest = Math.max(farthest, Math.abs(value - shape.places[i]!));
      }
    }
    expect(farthest).toBeGreaterThan(0.002);
    // Its reach, and no further, so what the shape clears the cloth clears too.
    expect(farthest).toBeLessThan(0.09);

    for (let frame = 0; frame < 60; frame += 1) cloth.update(FRAME, false);
    expect(cloth.update(FRAME, false)).toBe(shape.places);
  });
});
