import { describe, expect, it } from 'vitest';
import { intersect, scissorFor } from './scissor-clip.ts';

describe('clip rects', () => {
  it('maps container px to a GL scissor through the drawn viewport', () => {
    const size = { width: 400, height: 300 };
    expect(scissorFor({ x: 10, y: 20, width: 100, height: 50 }, size, [0, 0, 400, 300])).toEqual([
      10, 230, 100, 50,
    ]);
    // An export at twice the size scales the rect.
    expect(scissorFor({ x: 10, y: 20, width: 100, height: 50 }, size, [0, 0, 800, 600])).toEqual([
      20, 460, 200, 100,
    ]);
    expect(intersect([0, 0, 10, 10], [5, 5, 10, 10])).toEqual([5, 5, 5, 5]);
    expect(intersect([0, 0, 10, 10], [20, 20, 5, 5])).toEqual([20, 20, 0, 0]);
  });
});
