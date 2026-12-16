import { describe, expect, it } from 'vitest';
import { IDENTITY_TRANSFORM } from '@mk7s/holochart-render';
import type { FullLayout } from '@mk7s/holochart-core';
import type { CoordinateFrame, HoverContext, HoverQuery, SelectionQuery } from '../contracts.ts';
import {
  coordinateSelectionContains,
  framedSelection,
  mapHoverFrame,
  withCoordinateFrame,
} from './coordinate-frame.ts';

const frame: CoordinateFrame = {
  id: 'triangle',
  kind: 'ternary',
  dimensions: ['a', 'b', 'c'],
  toCoordinates(x, y, out) {
    if (x < 0 || y < 0 || x + y > 100) return false;
    out.a = x / 100;
    out.b = y / 100;
    out.c = 1 - out.a - out.b;
    return true;
  },
  toContainer(value, out) {
    if (!(value.a! >= 0 && value.b! >= 0 && value.c! >= 0)) return false;
    out[0] = value.a! * 100;
    out[1] = value.b! * 100;
    return true;
  },
};
const context: HoverContext = {
  fullLayout: {} as FullLayout,
  xaxis: undefined,
  yaxis: undefined,
  transform: IDENTITY_TRANSFORM,
};

it('maps a three-component hover frame and clears it before a different trace is queried', () => {
  const q: HoverQuery = { px: 0, py: 0, xl: 0, yl: 0, mode: 'closest', distance: 20 };
  const out = { stale: 5 };
  const ctx = withCoordinateFrame(context, frame);
  expect(mapHoverFrame(q, ctx, 20, 30, out)).toBe(true);
  expect(q.frame).toBe(frame);
  expect(q.coordinates).toEqual({ a: 0.2, b: 0.3, c: 0.5 });
  expect(mapHoverFrame(q, ctx, 80, 50, out)).toBe(false);
  expect(q.coordinates).toBeUndefined();
  expect(mapHoverFrame(q, context, 20, 30, out)).toBe(true);
  expect(q.frame).toBeUndefined();
  expect(withCoordinateFrame(context, undefined)).toBe(context);
});

describe('selection in an arbitrary frame', () => {
  const base: SelectionQuery = { kind: 'rect', x: [0, 1], y: [0, 1] };
  it('uses projected pixels instead of treating three components as a two-axis rectangle', () => {
    const q = framedSelection(base, frame, { kind: 'rect', x: [10, 30], y: [20, 40] });
    expect(coordinateSelectionContains(q, { a: 0.2, b: 0.3, c: 0.5 })).toBe(true);
    expect(coordinateSelectionContains(q, { a: 0.5, b: 0.3, c: 0.2 })).toBe(false);
    expect(coordinateSelectionContains(q, { a: -1, b: 0.3, c: 1.7 })).toBe(false);
    expect(coordinateSelectionContains(base, { a: 0.2, b: 0.3, c: 0.5 })).toBe(false);
    expect(framedSelection(base, undefined, { kind: 'rect', x: [0, 1], y: [0, 1] })).toBe(base);
  });
  it('tests the actual lasso after projection', () => {
    const q = framedSelection(base, frame, {
      kind: 'lasso',
      x: [0, 100],
      y: [0, 100],
      polygon: [
        [0, 0],
        [100, 0],
        [0, 100],
      ],
    });
    expect(coordinateSelectionContains(q, { a: 0.2, b: 0.3, c: 0.5 })).toBe(true);
    expect(coordinateSelectionContains(q, { a: 0.8, b: 0.8, c: 0.1 })).toBe(false);
  });
});
