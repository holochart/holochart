import { describe, expect, it } from 'vitest';
import { offsetGroupsOf, recordOffsetGroups } from './offset-groups.ts';
import type { FullLayout, FullTrace } from './types.ts';

const trace = (xaxis: string, offsetgroup?: string): FullTrace =>
  ({ xaxis, yaxis: 'y', orientation: 'v', offsetgroup }) as unknown as FullTrace;

describe('offset groups', () => {
  it('are shared by the axes that match', () => {
    const layout = { _axisMatchGroups: [{ x: 1, x2: 1 }] } as unknown as FullLayout;
    recordOffsetGroups(layout, [trace('x', 'a'), trace('x2', 'b')], true);
    recordOffsetGroups(layout, [trace('x2', 'a'), trace('x3', 'c')], true);
    expect(offsetGroupsOf(layout, 'x', 'v', '')).toEqual(['a', 'b']);
    expect(offsetGroupsOf(layout, 'x2', 'v', '')).toEqual(['a', 'b']);
    expect(offsetGroupsOf(layout, 'x3', 'v', '')).toEqual(['c']);
    expect(offsetGroupsOf(layout, 'x', 'h', '')).toEqual([]);
  });

  it('count the traces without one only when they stack or overlay', () => {
    const grouped = {} as FullLayout;
    recordOffsetGroups(grouped, [trace('x', 'a'), trace('x')], true);
    expect(offsetGroupsOf(grouped, 'x', 'v', '')).toEqual(['a']);
    const stacked = {} as FullLayout;
    recordOffsetGroups(stacked, [trace('x', 'a'), trace('x')], false);
    expect(offsetGroupsOf(stacked, 'x', 'v', '')).toEqual(['a', '']);
  });
});
