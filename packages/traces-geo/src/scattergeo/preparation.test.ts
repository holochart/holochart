import { afterEach, describe, expect, it, vi } from 'vitest';
import { PointIndex } from '@mk7s/holochart-render';
import * as basic from '@mk7s/holochart-traces-basic';
import type { CalcContext, TraceUpdatePlan } from '@mk7s/holochart-runtime';
import {
  containerPoint,
  hoverContext,
  hoverQuery,
  layoutFigure,
  FIGURE,
} from './__testing__/figure.ts';
import type { ScattergeoCalc } from './calc.ts';
import { scattergeo } from './index.ts';
import { geoPositions } from './positions.ts';
import { prepareScattergeoInteraction } from './preparation.ts';

const full = { calc: true, plot: true, style: true, transform: true } as TraceUpdatePlan;
function fixture() {
  const f = layoutFigure({
    data: [{ type: 'scattergeo', lon: [0, 60, 180, NaN], lat: [0, 15, 0, 0], mode: 'markers' }],
    layout: { geo: { projection: { type: 'orthographic' }, fitbounds: false } },
  });
  const calc = f.calcs[0] as ScattergeoCalc,
    trace = f.fullData[0]!,
    subplot = f.subplot();
  const ctx = {
    fullLayout: f.fullLayout,
    index: 0,
    xaxis: undefined,
    yaxis: undefined,
    worker: true,
  } as CalcContext;
  const hover = () =>
    scattergeo.hoverPoints!(
      calc,
      trace,
      hoverQuery(...containerPoint(subplot, 0, 0)),
      hoverContext(f),
    );
  return { f, calc, trace, subplot, ctx, hover };
}
function observe() {
  const seen: { built: boolean; index: PointIndex }[] = [],
    original = PointIndex.prototype.withinRect;
  vi.spyOn(PointIndex.prototype, 'withinRect').mockImplementation(function (
    this: PointIndex,
    ...args
  ) {
    seen.push({ built: this.built, index: this });
    return original.apply(this, args);
  });
  return seen;
}
afterEach(() => {
  basic.setBasicWorkerUrl(null);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
describe('geo projected interaction preparation', () => {
  it('waits for the gradient code without a worker', async () => {
    const { calc, trace, ctx } = fixture();
    const plain = { ...ctx, worker: undefined } as unknown as CalcContext;
    expect(prepareScattergeoInteraction(calc, trace, plain, full)).toBeUndefined();
    const marker = { ...(trace['marker'] as object), gradient: { type: 'radial' } };
    const wait = prepareScattergeoInteraction(calc, { ...trace, marker }, plain, full);
    expect(wait).toBeInstanceOf(Promise);
    await wait;
  });
  it('retains default/false/small-auto native lazy construction', () => {
    const f = fixture();
    for (const worker of [undefined, false, 'auto'] as const)
      expect(
        prepareScattergeoInteraction(f.calc, f.trace, { ...f.ctx, worker }, full),
      ).toBeUndefined();
    const seen = observe();
    expect(f.hover()[0]?.pointIndex).toBe(0);
    expect(seen[0]?.built).toBe(false);
  });
  it('prepares clipped point ids before hover/selection and reuses the base tree after pan/zoom', async () => {
    vi.stubGlobal('Worker', undefined);
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const f = fixture();
    await prepareScattergeoInteraction(f.calc, f.trace, f.ctx, full);
    const seen = observe();
    expect(f.hover()[0]?.pointIndex).toBe(0);
    expect(
      scattergeo.selectPoints!(
        f.calc,
        f.trace,
        { kind: 'rect', x: [0, FIGURE.width], y: [0, FIGURE.height] },
        hoverContext(f.f),
      ),
    ).toEqual([0, 1]);
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.every((entry) => entry.built)).toBe(true);
    const positions = geoPositions(f.calc, f.subplot);
    f.subplot.view!.set({ scale: 1.2, translate: [380, 200] });
    expect(geoPositions(f.calc, f.subplot)).toBe(positions);
    await prepareScattergeoInteraction(f.calc, f.trace, f.ctx, { ...full, calc: false });
    expect(f.hover()[0]?.pointIndex).toBe(0);
    expect(seen.at(-1)?.index).toBe(seen[0]?.index);
  });
  it('repeats preparation if rotation changes during the pending tree build', async () => {
    vi.stubGlobal('Worker', undefined);
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const f = fixture(),
      original = basic.prepareScatterInteraction;
    let calls = 0;
    vi.spyOn(basic, 'prepareScatterInteraction').mockImplementation(async (...args) => {
      await original(...args);
      if (++calls === 1) f.subplot.view!.set({ rotation: { lon: 10 } });
    });
    await prepareScattergeoInteraction(f.calc, f.trace, f.ctx, full);
    expect(calls).toBe(2);
    const seen = observe();
    expect(f.hover()[0]?.pointIndex).toBe(0);
    expect(seen[0]?.built).toBe(true);
  });
  it('skips unresolved locations/projections and respects cancellation before publishing', async () => {
    const f = fixture();
    expect(
      prepareScattergeoInteraction({ ...f.calc, subplot: undefined }, f.trace, f.ctx, full),
    ).toBeUndefined();
    expect(
      prepareScattergeoInteraction({ ...f.calc, unresolved: true }, f.trace, f.ctx, full),
    ).toBeUndefined();
    const abort = new AbortController();
    abort.abort();
    await expect(
      prepareScattergeoInteraction(f.calc, f.trace, { ...f.ctx, signal: abort.signal }, full),
    ).rejects.toMatchObject({ name: 'AbortError' });
    const seen = observe();
    f.hover();
    expect(seen[0]?.built).toBe(false);
  });
});
