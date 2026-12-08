// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import type { FullLayout } from '@mk7s/holochart-core';
import type { Primitive } from '@mk7s/holochart-render';
import { drawnPipeline, pipeline } from '../__testing__/pipeline.ts';
import {
  autorange,
  componentExtremes,
  constrain,
  constraintGroupsOf,
  prepareAxisConstraints,
  coverRange,
  linked,
  mainSubplotIds,
  matchGroupsOf,
  placeSubplots,
} from './axis-layout.ts';
import { unmount } from './mount.ts';

const cleanups: (() => void)[] = [];
afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
  document.body.replaceChildren();
});

describe('axis layout stage', () => {
  it('covers linked ranges in their original direction and handles empty or nonfinite ranges', () => {
    expect(
      coverRange([
        [4, 1],
        [9, 3],
      ]),
    ).toEqual([9, 1]);
    expect(coverRange([])).toEqual([0, 1]);
    expect(coverRange([[NaN, 1]])).toEqual([NaN, 1]);
    expect(matchGroupsOf(undefined)).toEqual([]);
    expect(constraintGroupsOf(undefined)).toEqual([]);
    expect(matchGroupsOf({} as FullLayout)).toEqual([]);
    expect(constraintGroupsOf({} as FullLayout)).toEqual([]);
  });

  it('has no axis or component contributions before defaults', () => {
    const { state } = pipeline();
    expect(componentExtremes(state, [])).toEqual([]);
    expect(linked(state, new Map([['x', [0, 10]]])).get('x')).toEqual([0, 10]);
    expect(mainSubplotIds(['invalid'], state.axes)).toEqual(new Map());
  });

  it('ignores stale linked-axis groups and applies default constraint alignment on both axes', async () => {
    const { state } = drawnPipeline({ data: [{ type: 'dots', x: [0, 10], y: [0, 100] }] });
    cleanups.push(() => unmount(state));
    const full = state.full!.fullLayout;
    full['_axisMatchGroups'] = [{ missing: 1 }];
    full['_axisConstraintGroups'] = [{ x: 1, y: 1, missing: 1 }];
    await prepareAxisConstraints(full);
    delete (state.axes.get('x')!.full as Record<string, unknown>)['constraintoward'];
    delete (state.axes.get('y')!.full as Record<string, unknown>)['constraintoward'];
    const ranges = new Map<string, [number, number]>([
      ['x', [0, 10]],
      ['y', [0, 100]],
    ]);
    expect(() => constrain(state, ranges, new Set(), true)).not.toThrow();
    expect(ranges.has('missing')).toBe(false);
    autorange(state, state.full!.fullData);
    expect(state.axes.get('x')!.scale.range.every(Number.isFinite)).toBe(true);
  });

  it('drops views and component references when their subplot disappears', () => {
    const { state } = drawnPipeline({ data: [{ type: 'dots', x: [0, 1], y: [0, 1] }] });
    cleanups.push(() => unmount(state));
    const viewport = state.subplots.get('xy')!.viewport;
    const p = {} as Primitive<unknown>;
    state.components.set('reference', {
      module: { name: 'reference' },
      view: undefined,
      primitives: new Map([[p, viewport]]),
    });
    state.full!.fullLayout._subplots.cartesian = ['invalid', 'x2y2'];
    placeSubplots(state, state.full!.fullLayout, state.margins, state.size);
    expect(state.subplots.size).toBe(0);
    expect(state.traces[0]!.view).toBeUndefined();
    expect(state.components.get('reference')!.primitives.size).toBe(0);
  });
});
