// @vitest-environment jsdom
import { attr, type FullTrace } from '@mk7s/holochart-core';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { linearExtremes } from '../axes.ts';
import { createChart, type Chart } from '../chart.ts';
import type { ComponentModule, TraceModule } from '../contracts.ts';
import { setup, type TestSetup } from '../__testing__/fakes.ts';

/**
 * Transitions between a flat (cartesian) trace and a 3D one with the same points (V3-D1, "flat to
 * deep"): `z` rises from the flat plane when a `react` turns the chart 3D, and falls back to it
 * when it turns flat again. A `dots` trace stands in for the cartesian trace and a `deep` trace for
 * a 3D one; both record what they draw. The manual scheduler steps 16 ms per frame.
 */
interface Drawn {
  readonly x: number[];
  readonly y: number[];
  readonly z?: number[];
}

const list = (v: unknown): number[] => Array.from((v as ArrayLike<number>) ?? []);

function modules(drawn: Map<string, Drawn[]>): TraceModule[] {
  const record = (type: string, trace: FullTrace): void => {
    const z = trace['z'];
    (drawn.get(type) ?? drawn.set(type, []).get(type)!).push({
      x: list(trace['x']),
      y: list(trace['y']),
      ...(z === undefined ? {} : { z: list(z) }),
    });
  };
  const dots: TraceModule<{ x: Float64Array; y: Float64Array }> = {
    type: 'dots',
    categories: ['cartesian'],
    schema: attr.object({
      x: attr.dataArray({ editType: 'calc' }),
      y: attr.dataArray({ editType: 'calc' }),
    }),
    meta: { description: 'Flat dots.' },
    animatable: ['x', 'y'],
    supplyDefaults(_in, out: FullTrace, ctx) {
      ctx.coerce('x');
      ctx.coerce('y');
      out['_length'] = (out['x'] as ArrayLike<unknown> | undefined)?.length ?? 0;
    },
    calc(trace, ctx) {
      return {
        x: ctx.xaxis!.scale.d2lArray((trace['x'] as ArrayLike<unknown>) ?? []),
        y: ctx.yaxis!.scale.d2lArray((trace['y'] as ArrayLike<unknown>) ?? []),
      };
    },
    extremes(calc) {
      return { x: linearExtremes(calc.x, 0), y: linearExtremes(calc.y, 0) };
    },
    plot: {
      create(ctx) {
        record('dots', ctx.trace);
        return { update: (c) => record('dots', c.trace) };
      },
    },
  };
  const deep: TraceModule<object> = {
    type: 'deep',
    categories: ['gl3d'],
    schema: attr.object({
      x: attr.dataArray({ editType: 'calc' }),
      y: attr.dataArray({ editType: 'calc' }),
      z: attr.dataArray({ editType: 'calc' }),
      scene: attr.subplotId({ dflt: 'scene', editType: 'calc' }),
    }),
    meta: { description: 'Deep dots.' },
    animatable: ['x', 'y', 'z'],
    supplyDefaults(_in, out: FullTrace, ctx) {
      ctx.coerce('x');
      ctx.coerce('y');
      ctx.coerce('z');
      ctx.coerce('scene');
      out['_length'] = (out['x'] as ArrayLike<unknown> | undefined)?.length ?? 0;
    },
    calc: () => ({}),
    plot: {
      create(ctx) {
        record('deep', ctx.trace);
        return { update: (c) => record('deep', c.trace) };
      },
    },
  };
  return [dots as TraceModule, deep as TraceModule];
}

let t: TestSetup;
let chart: Chart | undefined;
let drawn: Map<string, Drawn[]>;

beforeAll(async () => {
  await import('./animation.ts');
});

beforeEach(() => {
  t = setup({ width: 640, height: 400 });
  drawn = new Map();
  for (const m of modules(drawn)) t.registry.register(m);
});

afterEach(() => {
  chart?.destroy();
  chart = undefined;
  t.container.remove();
});

async function flush(): Promise<void> {
  for (let i = 0; i < 5; i++) await Promise.resolve();
  await new Promise((r) => setTimeout(r, 0));
}

async function steps(n: number): Promise<void> {
  for (let i = 0; i < n; i++) {
    t.scheduler.step();
    await flush();
  }
}

const last = (type: string): Drawn | undefined => drawn.get(type)?.at(-1);

/** 160 ms, linear: 5 steps (80 ms) are halfway. */
const transition = { duration: 160, easing: 'linear' as const };
const X = [0, 1, 2];
const Y = [0, 5, 10];
const Z = [10, 20, 30];
const flatFigure = {
  data: [{ type: 'dots', x: X, y: Y }],
  layout: {
    transition,
    xaxis: { range: [0, 2], autorange: false },
    yaxis: { range: [0, 10], autorange: false },
  },
};
const deepFigure = {
  data: [{ type: 'deep', x: X, y: Y, z: Z }],
  layout: { transition, scene: { zaxis: { range: [0, 40], autorange: false } } },
};

describe('flat to deep transitions (V3-D1)', () => {
  it('raises z from the middle of the z range, then lowers it back before going flat', async () => {
    chart = createChart(t.container, flatFigure, t.options);
    await chart.ready;

    const toDeep = chart.react(deepFigure);
    await steps(1);
    // The z range is 0–40: the flat plane is z 20.
    expect(last('deep')).toEqual({ x: X, y: Y, z: [20, 20, 20] });
    await steps(5);
    expect(last('deep')).toEqual({ x: X, y: Y, z: [15, 20, 25] });
    await steps(15);
    await toDeep;
    expect(last('deep')).toEqual({ x: X, y: Y, z: Z });

    // Back to flat: the 3D trace stays while z falls to the plane, then the flat trace replaces it.
    const flatDraws = drawn.get('dots')!.length;
    const toFlat = chart.react(flatFigure);
    await steps(6);
    expect(last('deep')).toEqual({ x: X, y: Y, z: [15, 20, 25] });
    expect(drawn.get('dots')).toHaveLength(flatDraws);
    await steps(20);
    await toFlat;
    expect(drawn.get('dots')!.length).toBeGreaterThan(flatDraws);
    expect(last('dots')).toEqual({ x: X, y: Y });
  });

  it('hands the flat morphs to component views, whose tweens run with the points', async () => {
    // A component that tilts with the morph, the way a 3D view moves its camera.
    const seen: { subplot: string; direction: string; z: number }[][] = [];
    const tilt: ComponentModule = {
      name: 'tilt',
      layoutSchema: { tilt: attr.number({ dflt: 0, editType: 'plot' }) },
      draw: {
        create: () => ({
          update: () => {},
          layoutTweens(_from, _to, context) {
            const flat = context?.flat ?? [];
            if (flat.length === 0) return [];
            seen.push(flat.map(({ subplot, direction, z }) => ({ subplot, direction, z })));
            const sign = flat[0]!.direction === 'in' ? 1 : -1;
            return [{ path: 'tilt', tween: (e: number) => (sign > 0 ? e : 1 - e) * 30 }];
          },
        }),
      },
    };
    t.registry.register(tilt);
    chart = createChart(t.container, flatFigure, t.options);
    await chart.ready;
    const toDeep = chart.react(deepFigure);
    await steps(26);
    await toDeep;
    const toFlat = chart.react(flatFigure);
    await steps(6);
    expect(chart.fullLayout!['tilt']).toBeCloseTo(15, 6);
    await steps(20);
    await toFlat;
    expect(seen).toEqual([
      [{ subplot: 'scene', direction: 'in', z: 20 }],
      [{ subplot: 'scene', direction: 'out', z: 20 }],
    ]);
  });

  it('moves x and y while z rises when the 3D points differ from the flat ones', async () => {
    chart = createChart(t.container, flatFigure, t.options);
    await chart.ready;
    const done = chart.react({
      ...deepFigure,
      data: [{ type: 'deep', x: [0, 1, 4], y: Y, z: Z }],
    });
    await steps(6);
    expect(last('deep')).toEqual({ x: [0, 1, 3], y: Y, z: [15, 20, 25] });
    await steps(20);
    await done;
    expect(last('deep')).toEqual({ x: [0, 1, 4], y: Y, z: Z });
  });
});
