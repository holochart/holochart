// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { prepareInteractions } from './interactions.ts';
import { drawnPipeline } from '../__testing__/pipeline.ts';
import { unmount } from './mount.ts';
import type { CalcContext } from '../contracts.ts';
import type { FullTrace } from '@mk7s/holochart-core';

it('keeps every prepared member hidden until the final hook finishes and skips unavailable slots', () => {
  const { state } = drawnPipeline({
    data: [
      { type: 'dots', x: [1] },
      { type: 'dots', x: [2] },
    ],
  });
  try {
    const called = vi.fn();
    state.traces[0]!.module!.prepareInteraction = called;
    const data = [...state.full!.fullData, { visible: true } as FullTrace];
    const plans = data.map(() => ({ calc: true, plot: true, style: true, transform: true }));
    const steps = prepareInteractions(state, data, plans, () => ({}) as CalcContext);
    steps.next();
    expect(state.traces[0]!.hasCalc).toBe(false);
    expect(state.traces[1]!.hasCalc).toBe(false);
    steps.next();
    expect(state.traces[0]!.hasCalc).toBe(false);
    expect(steps.next().done).toBe(true);
    expect(called).toHaveBeenCalledTimes(2);
    expect(state.traces[0]!.hasCalc).toBe(true);
    expect(state.traces[1]!.hasCalc).toBe(true);
    state.traces[0]!.hasCalc = false;
    const hidden = data.map((trace) => ({ ...trace, visible: false }) as FullTrace);
    expect(prepareInteractions(state, hidden, plans, () => ({}) as CalcContext).next().done).toBe(
      true,
    );
  } finally {
    unmount(state);
  }
});

it('runs projected hooks only at the layout stage', () => {
  const { state } = drawnPipeline({ data: [{ type: 'dots', x: [1] }] });
  try {
    const called = vi.fn();
    Object.assign(state.traces[0]!.module!, {
      prepareInteractionStage: 'layout',
      prepareInteraction: called,
    });
    const data = state.full!.fullData;
    const plans = [{ calc: true, plot: true, style: true, transform: true }];
    const context = () => ({}) as CalcContext;
    expect(prepareInteractions(state, data, plans, context).next().done).toBe(true);
    expect(called).not.toHaveBeenCalled();
    const steps = prepareInteractions(state, data, plans, context, 'layout');
    expect(steps.next().done).toBe(false);
    expect(state.traces[0]!.hasCalc).toBe(false);
    expect(steps.next().done).toBe(true);
    expect(state.traces[0]!.hasCalc).toBe(true);
    expect(called).toHaveBeenCalledOnce();
  } finally {
    unmount(state);
  }
});
