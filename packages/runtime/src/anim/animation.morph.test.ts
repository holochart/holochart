// @vitest-environment jsdom
import {
  createRegistry,
  setIn,
  type FigureInput,
  type SupplyDefaultsResult,
} from '@mk7s/holochart-core';
import { describe, expect, it, vi } from 'vitest';
import { createManualScheduler } from '../__testing__/fakes.ts';
import type { Chart } from '../chart.ts';
import type { AxisInfo } from '../contracts.ts';
import { emptyPlan } from '../pipeline/update-plan.ts';
import { createAnimation } from './animation.ts';
import type { AnimationHost } from './types.ts';

const rect = { x: 40, y: 30, width: 300, height: 200 };
const transition = { duration: 32, easing: 'linear' as const };
const flatTrace = (y: number[]) => ({ type: 'scatter', xaxis: 'x', yaxis: 'y', x: [1, 2], y });
const deepTrace = (y: number[], z: number[]) => ({
  type: 'scatter3d',
  scene: 'scene',
  x: [3, 4],
  y,
  z,
});
const flat = { data: [flatTrace([3, 4]), flatTrace([5, 6])], layout: { transition } };
const deep = {
  data: [deepTrace([3, 4], [2, 10]), deepTrace([7, 8], [6, 10])],
  layout: { transition, scene: { zaxis: { autorange: false, range: [0, 8] } } },
};

// The test owns the frame clock and records the figure after each pipeline update. This keeps
// assertions about the Animation contract independent of WebGL and the scene component's camera.
function harness(initial: FigureInput, limits: { noRect?: boolean; logAxis?: 'x' | 'y' } = {}) {
  const snapshot = (input: FigureInput) => ({
    data: structuredClone([...(input.data ?? [])]) as Record<string, unknown>[],
    layout: structuredClone(input.layout ?? {}) as Record<string, unknown>,
    frames: structuredClone(input.frames),
  });
  let figure = snapshot(initial);
  const readFigure = () => figure;
  const defaults = (input: FigureInput) =>
    ({
      fullData: (input.data ?? []).map((trace) => ({ ...trace, visible: true })),
      fullLayout: input.layout ?? {},
    }) as unknown as SupplyDefaultsResult;
  let drawn = defaults(figure);
  const scheduler = createManualScheduler();
  const axes = new Map<string, AxisInfo>(
    (['x', 'y'] as const).map((id) => [
      id,
      {
        id,
        name: `${id}axis`,
        type: limits.logAxis === id ? 'log' : 'linear',
        scale: { range: [0, 10], r2l: Number, l2r: Number },
      } as unknown as AxisInfo,
    ]),
  );
  const emit = vi.fn();
  const chart = { element: document.createElement('div'), emit } as unknown as Chart;
  const tweens = vi.fn<AnimationHost['tweens']>((_from, _to, { flat: morphs }) =>
    morphs.length ? [{ path: 'scene.camera.eye.z', tween: (progress) => 2 + progress }] : [],
  );
  const host: AnimationHost = {
    chart,
    core: createRegistry(),
    scheduler,
    figure: readFigure,
    full: () => drawn,
    defaults,
    axes: () => axes,
    run(mutate) {
      mutate(emptyPlan());
      drawn = defaults(figure);
      return Promise.resolve(chart);
    },
    patch(_plan, traces, layout) {
      for (const [index, attrs] of traces)
        for (const [key, value] of Object.entries(attrs))
          setIn(figure.data[index]!, key, value ?? undefined);
      for (const [key, value] of Object.entries(layout))
        setIn(figure.layout, key, value ?? undefined);
    },
    react(input) {
      return () => {
        figure = snapshot(input);
      };
    },
    current() {},
    tweens,
    subplotRect: (id) => (id === 'xy' && !limits.noRect ? rect : undefined),
    remapped() {},
  };
  return { animation: createAnimation(host), chart, emit, figure: readFigure, scheduler, tweens };
}

function coordinates(f: ReturnType<ReturnType<typeof harness>['figure']>, key: string): number[][] {
  return f.data.map((trace) => Array.from(trace[key] as ArrayLike<number>));
}

describe('animation of flat charts and 3D scenes', () => {
  it('rises from the flat plot, then keeps the 3D scene until the reverse morph is drawn', async () => {
    const h = harness(flat);
    const rising = h.animation.react(deep);
    expect(h.tweens.mock.lastCall?.[2].flat).toEqual([
      { subplot: 'scene', direction: 'in', rect, x: [0, 10], y: [0, 10], z: 4 },
    ]);
    expect(coordinates(h.figure(), 'z')).toEqual([
      [4, 4],
      [4, 4],
    ]);
    h.scheduler.step();
    expect(coordinates(h.figure(), 'x')).toEqual([
      [2, 3],
      [2, 3],
    ]);
    expect(coordinates(h.figure(), 'y')).toEqual([
      [3, 4],
      [6, 7],
    ]);
    expect(coordinates(h.figure(), 'z')).toEqual([
      [3, 7],
      [5, 7],
    ]);
    expect(h.figure().layout).toMatchObject({ scene: { camera: { eye: { z: 2.5 } } } });
    h.scheduler.step();
    await expect(rising).resolves.toBe(h.chart);
    expect(h.figure().data).toEqual(deep.data);

    const falling = h.animation.react(flat);
    expect(h.tweens.mock.lastCall?.[2].flat).toEqual([
      { subplot: 'scene', direction: 'out', rect, x: [0, 10], y: [0, 10], z: 4 },
    ]);
    h.scheduler.step();
    expect(h.figure().data.map((t) => t['type'])).toEqual(['scatter3d', 'scatter3d']);
    expect(coordinates(h.figure(), 'z')).toEqual([
      [3, 7],
      [5, 7],
    ]);
    h.scheduler.step();
    await expect(falling).resolves.toBe(h.chart);
    expect(h.figure().data).toEqual(flat.data);
    expect(h.emit.mock.calls.map(([event]) => event)).toEqual([
      'transitioning',
      'transitioned',
      'react',
      'transitioning',
      'transitioned',
      'react',
    ]);
  });

  it.each([
    { name: 'missing 2D viewport', limits: { noRect: true } },
    { name: 'nonlinear x axis', limits: { logAxis: 'x' as const } },
    { name: 'nonlinear y axis', limits: { logAxis: 'y' as const } },
  ])('does not fabricate a plane when there is a $name', async ({ limits }) => {
    const h = harness(flat, limits);
    await expect(h.animation.react(deep)).resolves.toBe(h.chart);
    expect(h.figure().data).toEqual(deep.data);
    expect(h.tweens.mock.lastCall?.[2].flat).toEqual([]);
    expect(h.emit).toHaveBeenCalledExactlyOnceWith('react', deep);
  });

  it('uses the target coordinates as given when its depth axis is logarithmic', async () => {
    const h = harness(flat);
    const target = { ...deep, layout: { transition, scene: { zaxis: { type: 'log' } } } };
    await expect(h.animation.react(target)).resolves.toBe(h.chart);
    expect(h.figure().data).toEqual(deep.data);
    expect(h.tweens.mock.lastCall?.[2].flat).toEqual([]);
    expect(h.emit).toHaveBeenCalledExactlyOnceWith('react', target);
  });

  it('animates the 2.5D angle even when the traces stay the same', async () => {
    const view3d = { enabled: true, tilt: 20, rotation: 0, perspective: 0.5, interactive: true };
    const h = harness({ ...flat, layout: { ...flat.layout, view3d } });
    const next = { ...view3d, tilt: 40 };
    const done = h.animation.react({ ...flat, layout: { ...flat.layout, view3d: next } });
    h.scheduler.step();
    expect(h.figure().layout['view3d']).toMatchObject({ tilt: 30 });
    h.scheduler.step();
    await expect(done).resolves.toBe(h.chart);
    expect(h.figure().layout['view3d']).toEqual(next);
  });
});
