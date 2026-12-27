import type { FullTrace } from '@mk7s/holochart-core';
import { describe, expect, it } from 'vitest';
import { dropFillOpacity } from './fill-opacity.ts';

const trace = (fill?: string, xaxis = 'x', type = 'scatter'): FullTrace =>
  ({ type, fill, xaxis, yaxis: 'y', opacity: 0.5 }) as unknown as FullTrace;

const kept = (traces: FullTrace[]): boolean[] => {
  dropFillOpacity(traces);
  return traces.map((t) => t['opacity'] === 0.5);
};

describe('dropFillOpacity', () => {
  it('drops the opacity of open areas and keeps that of closed ones and lines', () => {
    expect(kept([trace(), trace('tozeroy')])).toEqual([true, false]);
    expect(kept([trace('none'), trace('toself')])).toEqual([true, true]);
  });

  it('drops the opacity of the scatter before a tonext area on the same subplot', () => {
    const traces = [trace(), trace('none', 'x2'), trace(undefined, 'x', 'bar'), trace('tonexty')];
    expect(kept(traces)).toEqual([false, true, true, false]);
  });
});
