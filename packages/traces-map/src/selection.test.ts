import { expect, it } from 'vitest';
import { regionCenter } from './selection.ts';

it('uses the largest net polygon and omits duplicated closing vertices from the selection center', () => {
  const square = (x: number, y: number, size: number) => [
    [x, y],
    [x + size, y],
    [x + size, y + size],
    [x, y + size],
    [x, y],
  ];
  const near = [square(0, 0, 10), square(0.1, 0.1, 9.8)];
  const far = [square(20, 0, 3)];
  expect(regionCenter([near, far])).toEqual([21.5, 1.5]);
});
