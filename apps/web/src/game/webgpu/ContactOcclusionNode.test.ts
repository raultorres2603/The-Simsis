import { describe, expect, it } from 'vitest';
import { orderedCell } from './ContactOcclusionNode';

describe('orderedCell', () => {
  it('gives the numbers of the table that the GLSL uses', () => {
    const cells = Array.from({ length: 16 }, (_, index) => orderedCell(index % 4, index >> 2));
    expect(cells).toEqual([0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]);
  });
});
