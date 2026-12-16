/** A stage host without a mounted chart: tests control when the pipeline can draw or settle. */
import { vi, type Mock } from 'vitest';
import type { Chart } from '../chart.ts';
import type { FigureInput } from '@mk7s/holochart-core';
import type { RenderRoot } from '@mk7s/holochart-render';
import { ChartState } from '../pipeline/state.ts';
import { setup, type TestSetup } from './fakes.ts';
import { run } from '../pipeline/run.ts';
import { emptyPlan } from '../pipeline/update-plan.ts';

interface PipelineTest extends TestSetup {
  state: ChartState;
  chart: Chart;
  flush: Mock<() => void>;
  resize: Mock<() => Promise<Chart>>;
}

export function pipeline(figure: FigureInput = {}): PipelineTest {
  const test = setup({ width: 640, height: 400 });
  const resize = vi.fn(() => Promise.resolve(chart));
  const chart = { element: test.container, resize } as unknown as Chart;
  const state = new ChartState(chart, test.container, figure, test.options);
  const flush = vi.fn();
  state.root = { flush } as unknown as RenderRoot;
  return { state, chart, flush, resize, ...test };
}

/** The same stage host with a real fake-renderer root, defaults, axes and trace slots. */
export function drawnPipeline(figure: FigureInput = {}): PipelineTest {
  const test = pipeline({ ...figure, config: { ...figure.config, staticPlot: true } });
  test.state.root = undefined;
  const plan = emptyPlan();
  plan.full = true;
  run(test.state, plan);
  return test;
}

export function deferred<T = void>() {
  let resolve!: (value: T | PromiseLike<T>) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}
