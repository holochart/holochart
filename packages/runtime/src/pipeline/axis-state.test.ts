// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import type { FullAxis } from '@mk7s/holochart-core';
import { drawnPipeline } from '../__testing__/pipeline.ts';
import { fixedRangeOf, refreshAxes, sortAxisCategories, syncAxes } from './axis-state.ts';
import { unmount } from './mount.ts';

const cleanups: (() => void)[] = [];
afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
  document.body.replaceChildren();
});

describe('axis state stage', () => {
  it('does not invent a range-break covering span for an invalid fixed range', () => {
    expect(
      fixedRangeOf(
        { autorange: false, range: ['not a date', 'also invalid'] } as unknown as FullAxis,
        'date',
      ),
    ).toEqual({});
  });

  it('ignores missing axis definitions and defaults short domains before building scales', () => {
    const { state } = drawnPipeline({ data: [{ type: 'dots', x: [0, 1], y: [0, 1] }] });
    cleanups.push(() => unmount(state));
    const full = state.full!.fullLayout;
    full._subplots.xaxis.push('x9');
    (full['xaxis'] as Record<string, unknown>)['domain'] = [];
    syncAxes(state, full, state.full!.fullData);
    expect(state.axes.has('x9')).toBe(false);
    expect(state.axes.get('x')!.domain).toEqual([0, 1]);
    const x = state.axes.get('x')!;
    refreshAxes(state, full);
    expect(state.axes.get('x')).toBe(x);
    delete (full as Record<string, unknown>)['xaxis'];
    refreshAxes(state, full);
    expect(state.axes.get('x')).toBe(x);
  });

  it('keeps value-ordered categories when no member recalculated or reported samples', () => {
    const { state } = drawnPipeline({
      data: [{ type: 'dots', x: ['a', 'b'], y: [1, 2] }],
      layout: { xaxis: { type: 'category', categoryorder: 'total descending' } },
    });
    cleanups.push(() => unmount(state));
    const data = state.full!.fullData;
    const axis = state.axes.get('x')!;
    const before = axis.scale;
    const plan = { calc: false, plot: false, style: false, transform: false };
    expect(sortAxisCategories(state, data, [plan], new Set())).toEqual(new Set());
    state.traces[0]!.module = { ...state.traces[0]!.module!, categoryValues: () => undefined };
    expect(sortAxisCategories(state, data, [{ ...plan, calc: true }], new Set())).toEqual(
      new Set(),
    );
    expect(axis.scale).toBe(before);
    expect(sortAxisCategories(state, [{ ...data[0]!, xaxis: 'x2' }], [plan], new Set())).toEqual(
      new Set(),
    );
  });
});
