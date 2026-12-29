import { describe, expect, it } from 'vitest';
import type { ComponentLayoutContext } from '@mk7s/holochart-runtime';
import { pushPieMargins } from './margins.ts';
import { pie } from './index.ts';
import { build } from './__testing__/build.ts';

/** What the pies ask for on a 600 × 400 figure with these margins. */
function pushes(trace: Record<string, unknown>, margin = { l: 0, r: 0, t: 0, b: 0 }) {
  const { fullLayout, traces, calcs } = build([{ values: [3, 2, 1], ...trace }], { margin });
  return pushPieMargins({
    fullLayout,
    fullData: traces,
    calcdata: (i: number) => calcs[i],
    width: 600,
    height: 400,
    plotArea: {
      x: margin.l,
      y: margin.t,
      width: 600 - margin.l - margin.r,
      height: 400 - margin.t - margin.b,
    },
  } as unknown as ComponentLayoutContext);
}

describe('pie automargin', () => {
  const outside = {
    labels: ['a long label', 'another long label', 'c'],
    textinfo: 'label',
    textposition: 'outside',
  };

  it('asks for the room its outside labels need', () => {
    const [push, ...rest] = pushes({ ...outside, automargin: true });
    expect(rest).toEqual([]);
    expect(push!.t! + push!.b!).toBeGreaterThan(0);
    for (const side of ['l', 'r', 't', 'b'] as const)
      expect(push![side]!).toBeGreaterThanOrEqual(0);
  });

  it('asks for nothing without automargin or without outside labels', () => {
    expect(pushes(outside)).toEqual([]);
    expect(pushes({ ...outside, automargin: true, textposition: 'inside' })).toEqual([]);
    expect(pushes({ ...outside, automargin: true, textinfo: 'none' })).toEqual([]);
  });
});

describe('legends per slice', () => {
  it('reads showlegend, legend and legendrank as lists', () => {
    const b = build([
      {
        labels: ['a', 'b', 'c'],
        values: [3, 2, 1],
        showlegend: [true, false, true],
        legend: ['legend', 'legend2', 'legend2'],
        legendrank: [3, 2, 1],
      },
    ]);
    const items = pie.legendItems!(b.calcs[0]!, b.traces[0]!, { fullLayout: b.fullLayout })!;
    expect(items.map(({ name, legend, rank }) => [name, legend, rank])).toEqual([
      ['a', 'legend', 3],
      ['c', 'legend2', 1],
    ]);
  });
});
