// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import type { FullAxis } from '@mk7s/holochart-core';
import { drawnPipeline } from '../__testing__/pipeline.ts';
import { sortAxisCategories } from './axis-sort.ts';
import { fixedRangeOf, refreshAxes, syncAxes } from './axis-state.ts';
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

  it('gives matching axes the categories of all of them, in trace order', () => {
    const { state } = drawnPipeline({
      data: [
        { type: 'dots', x: ['b', 'c'], y: [1, 2] },
        { type: 'dots', x: ['a', 'b'], y: [1, 2], xaxis: 'x2', yaxis: 'y2' },
      ],
    });
    cleanups.push(() => unmount(state));
    const { fullData, fullLayout } = state.full!;
    fullLayout._axisMatchGroups = [{ x2: 1, x: 1 }];
    syncAxes(state, fullLayout, fullData);
    expect(state.axes.get('x')!.state.categories).toEqual(['b', 'c', 'a']);
    expect(state.axes.get('x2')!.state.categories).toEqual(['b', 'c', 'a']);
  });

  it('orders matching axes by the values on the first of them', () => {
    const { state } = drawnPipeline({
      data: [
        { type: 'dots', x: ['a', 'b'], y: [5, 1] },
        { type: 'dots', x: ['a', 'b'], y: [1, 5], xaxis: 'x2', yaxis: 'y2' },
      ],
    });
    cleanups.push(() => unmount(state));
    const { fullData, fullLayout } = state.full!;
    fullLayout._axisMatchGroups = [{ x2: 1, x: 1 }];
    syncAxes(state, fullLayout, fullData);
    for (const [i, slot] of state.traces.entries()) {
      const value = i === 0 ? [5, 1] : [1, 5];
      slot!.module = { ...slot!.module!, categoryValues: () => ({ index: [0, 1], value }) };
    }
    for (const axis of state.axes.values()) {
      if (axis.letter !== 'x') continue;
      axis.full.categoryorder = 'total ascending';
      axis.traceOrder = ['a', 'b'];
    }
    const plan = { calc: true, plot: true, style: true, transform: false };
    const changed = sortAxisCategories(state, fullData, [plan, plan], new Set());
    expect([...changed]).toEqual(['x', 'x2']);
    expect(state.axes.get('x2')!.state.categories).toEqual(['b', 'a']);
  });

  it('keeps value-ordered categories when no member recalculated or reported samples', () => {
    const { state } = drawnPipeline({
      data: [{ type: 'dots', x: ['a', 'b'], y: [1, 2] }],
      layout: { xaxis: { type: 'category' } },
    });
    cleanups.push(() => unmount(state));
    const data = state.full!.fullData;
    const axis = state.axes.get('x')!;
    axis.full.categoryorder = 'total descending';
    axis.traceOrder = ['a', 'b'];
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
