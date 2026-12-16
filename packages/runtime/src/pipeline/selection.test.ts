// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { drawnPipeline, pipeline } from '../__testing__/pipeline.ts';
import { commitSelection, followInputSelection, selectionOf } from './selection.ts';
import { emptyPlan } from './update-plan.ts';
import { unmount } from './mount.ts';

afterEach(() => {
  document.body.replaceChildren();
});

describe('selection stage', () => {
  it('has no selection before defaults and records input selection edits before a slot exists', () => {
    const { state } = pipeline();
    expect(selectionOf(state, 0)).toBeNull();
    const plan = emptyPlan();
    followInputSelection(state, plan, 0);
    expect(plan.inputSelection.has(0)).toBe(true);
    expect(plan.selection.has(0)).toBe(true);
  });

  it('ignores an incomplete lasso and keeps non-cartesian selection out of the cartesian layout', () => {
    const { state, chart } = drawnPipeline({ data: [{ type: 'dots', x: [0, 1], y: [0, 1] }] });
    try {
      const relayout = vi.fn(() => Promise.resolve(chart));
      Object.assign(chart, { relayout });
      const subplot = state.subplots.get('xy')!;
      expect(
        commitSelection(state, subplot, { kind: 'lasso', x: [0, 1], y: [0, 1] }, false),
      ).toBeUndefined();
      state.areas.add(subplot);
      expect(
        commitSelection(state, subplot, { kind: 'rect', x: [0, 1], y: [0, 1] }, false),
      ).toBeUndefined();
      expect(relayout).not.toHaveBeenCalled();
    } finally {
      unmount(state);
    }
  });
});
