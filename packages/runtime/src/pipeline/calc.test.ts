// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createFontMetricsOracle,
  measureText,
  setDefaultFontMetricsOracle,
} from '@mk7s/holochart-render';
import { drawnPipeline } from '../__testing__/pipeline.ts';
import { crossTraceCalc, crossTraceLayout, domainOf } from './calc.ts';
import { emptyPlan } from './update-plan.ts';
import { unmount } from './mount.ts';

const cleanups: (() => void)[] = [];
afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
  setDefaultFontMetricsOracle(null);
  document.body.replaceChildren();
});

const IDLE = { calc: false, plot: false, style: false, transform: false };

describe('cross-trace stages', () => {
  it('runs a layout-invalidated stack group and marks text-dependent members for future font changes', () => {
    const { state } = drawnPipeline({
      data: [
        { type: 'dots', x: [0], y: [1] },
        { type: 'dots', x: [0], y: [2] },
      ],
    });
    cleanups.push(() => unmount(state));
    setDefaultFontMetricsOracle(
      createFontMetricsOracle({
        measurer: {
          kind: 'test',
          width: (s) => s.length,
          vertical: () => ({ ascent: 1, descent: 0 }),
        },
      }),
    );
    const cross = vi.fn(() => {
      measureText('stack label', { family: 'sans-serif', size: 10 });
      return [0];
    });
    for (const slot of state.traces)
      slot!.module = {
        ...slot!.module!,
        categories: ['cartesian', 'bar-like'],
        crossTraceCalc: cross,
      };
    const plan = emptyPlan();
    plan.layout.add('crossTraceCalc');
    const plans = [{ ...IDLE }, { ...IDLE }];
    crossTraceCalc(state, state.full!.fullLayout, state.full!.fullData, plan, plans);
    expect(cross).toHaveBeenCalledOnce();
    expect(plans[0]).toMatchObject({ calc: true, plot: true, style: true });
    expect(plans[1]).toEqual(IDLE);
    expect(state.traces.map((slot) => slot!.textCalc)).toEqual([true, true]);
  });

  it('skips groups without usable axes, a stacking implementation, a subplot, or visible calcs', () => {
    const { state } = drawnPipeline({ data: [{ type: 'dots', x: [0], y: [1] }] });
    cleanups.push(() => unmount(state));
    const slot = state.traces[0]!;
    slot.module = { ...slot.module!, categories: ['cartesian', 'bar-like'] };
    const plan = emptyPlan();
    plan.full = true;
    const data = state.full!.fullData;
    crossTraceCalc(state, state.full!.fullLayout, data, plan, [{ ...IDLE }]);
    const cross = vi.fn();
    slot.module = { ...slot.module, crossTraceCalc: cross };
    crossTraceCalc(state, state.full!.fullLayout, [{ ...data[0]!, xaxis: undefined }], plan, [
      { ...IDLE },
    ]);
    slot.hasCalc = false;
    crossTraceCalc(state, state.full!.fullLayout, data, plan, [{ ...IDLE }]);
    state.subplots.clear();
    crossTraceCalc(state, state.full!.fullLayout, data, plan, [{ ...IDLE }]);
    expect(cross).not.toHaveBeenCalled();
  });

  it('defaults missing domain spans and avoids layout callbacks for traces without a domain', () => {
    const { state } = drawnPipeline({ data: [{ type: 'dots', x: [0], y: [1] }] });
    cleanups.push(() => unmount(state));
    const trace = state.full!.fullData[0]!;
    const fullDomain = domainOf(state, {
      ...trace,
      _module: { ...state.traces[0]!.module!, categories: ['domain'] },
      domain: {},
    });
    expect(fullDomain).toMatchObject({ x: [0, 1], y: [0, 1], rect: state.plotArea });
    const layout = vi.fn();
    state.traces[0]!.module = { ...state.traces[0]!.module!, crossTraceLayout: layout };
    crossTraceLayout(state, state.full!.fullLayout, [trace], [{ ...IDLE }], true, state.size);
    expect(layout).not.toHaveBeenCalled();
  });
});
