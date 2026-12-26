import { afterEach, describe, expect, it, vi } from 'vitest';
import { PointIndex } from '@mk7s/holochart-render';
import type {
  CalcContext,
  HoverContext,
  HoverQuery,
  TraceUpdatePlan,
} from '@mk7s/holochart-runtime';
import { scatter, setBasicWorkerUrl } from '@mk7s/holochart-traces-basic';
import { layoutFigure } from '../polar/__testing__/figure.ts';
import { scatterpolar } from './index.ts';
import type { ScatterpolarCalc } from './calc.ts';
import { innerCalc } from './plot.ts';
import { prepareScatterpolarInteraction } from './preparation.ts';

const full = { calc: true, plot: true, style: true, transform: true } as TraceUpdatePlan;
function fixture() {
  const f = layoutFigure({
    data: [{ type: 'scatterpolar', r: [1, 2, 6], theta: [0, 90, 180], mode: 'markers' }],
    layout: { polar: { radialaxis: { range: [0, 4] } } },
  });
  const calc = f.calcs[0] as ScatterpolarCalc,
    trace = f.fullData[0]!,
    subplot = f.subplot();
  const ctx = {
    fullLayout: f.fullLayout,
    index: 0,
    xaxis: undefined,
    yaxis: undefined,
    worker: true,
  } as CalcContext;
  const hover = {
    fullLayout: f.fullLayout,
    xaxis: undefined,
    yaxis: undefined,
    transform: { scaleX: 1, scaleY: 1, offsetX: 0, offsetY: 0 },
  } as HoverContext;
  const query = (i: number): HoverQuery => {
    const p = innerCalc(calc, subplot);
    const px = subplot.cx + p.x[i]!,
      py = 400 - subplot.cy + p.y[i]!;
    return { px, py, cx: px, cy: 400 - py, xl: px, yl: py, distance: 20, mode: 'closest' };
  };
  return { calc, trace, ctx, hover, query, subplot };
}
function observeQueries() {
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
  setBasicWorkerUrl(null);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('projected polar interaction preparation', () => {
  it('retains native lazy construction for default, false and small auto', () => {
    const f = fixture();
    for (const worker of [undefined, false, 'auto'] as const) {
      expect(
        prepareScatterpolarInteraction(f.calc, f.trace, { ...f.ctx, worker }, full),
      ).toBeUndefined();
    }
    const seen = observeQueries();
    expect(scatterpolar.hoverPoints!(f.calc, f.trace, f.query(1), f.hover)[0]?.pointIndex).toBe(1);
    expect(seen[0]?.built).toBe(false);
  });
  it('hydrates the projected tree before hover/selection, excludes clipped points and reuses style caches', async () => {
    vi.stubGlobal('Worker', undefined);
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const f = fixture();
    await prepareScatterpolarInteraction(f.calc, f.trace, f.ctx, full);
    const seen = observeQueries();
    expect(scatterpolar.hoverPoints!(f.calc, f.trace, f.query(1), f.hover)[0]).toMatchObject({
      pointIndex: 1,
      fields: { r: 2, theta: 90 },
    });
    expect(
      scatterpolar.selectPoints!(
        f.calc,
        f.trace,
        { kind: 'rect', x: [0, 400], y: [0, 400] },
        f.hover,
      ),
    ).toEqual([0, 1]);
    expect(seen.every((entry) => entry.built)).toBe(true);
    await prepareScatterpolarInteraction(f.calc, f.trace, f.ctx, { ...full, calc: false });
    scatterpolar.hoverPoints!(f.calc, f.trace, f.query(1), f.hover);
    expect(seen.at(-1)?.index).toBe(seen[0]?.index);
  });
  it('repeats preparation if the subplot changes while a tree is pending', async () => {
    vi.stubGlobal('Worker', undefined);
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const f = fixture(),
      prepare = scatter.prepareInteraction!;
    let calls = 0;
    vi.spyOn(scatter, 'prepareInteraction').mockImplementation(async (...args) => {
      await prepare(...args);
      if (++calls === 1) f.subplot.setView({ rotation: 45 });
    });
    await prepareScatterpolarInteraction(f.calc, f.trace, f.ctx, full);
    expect(calls).toBe(2);
    const seen = observeQueries();
    expect(scatterpolar.hoverPoints!(f.calc, f.trace, f.query(1), f.hover)[0]?.pointIndex).toBe(1);
    expect(seen[0]?.built).toBe(true);
  });
  it('waits for the gradient code without a worker, and only then', async () => {
    const f = fixture();
    const ctx = { ...f.ctx, worker: undefined } as unknown as CalcContext;
    expect(prepareScatterpolarInteraction(f.calc, f.trace, ctx, full)).toBeUndefined();
    const marker = { ...(f.trace['marker'] as object), gradient: { type: 'radial' } };
    const trace = { ...f.trace, marker };
    const wait = prepareScatterpolarInteraction(f.calc, trace, ctx, full);
    expect(wait).toBeInstanceOf(Promise);
    await wait;
    expect(prepareScatterpolarInteraction(f.calc, trace, ctx, full)).toBeUndefined();
  });
  it('does no work before layout and respects cancellation before publishing a tree', async () => {
    const f = fixture();
    expect(
      prepareScatterpolarInteraction({ ...f.calc, subplot: undefined }, f.trace, f.ctx, full),
    ).toBeUndefined();
    const controller = new AbortController();
    controller.abort();
    await expect(
      prepareScatterpolarInteraction(
        f.calc,
        f.trace,
        { ...f.ctx, signal: controller.signal },
        full,
      ),
    ).rejects.toMatchObject({ name: 'AbortError' });
    const seen = observeQueries();
    scatterpolar.hoverPoints!(f.calc, f.trace, f.query(1), f.hover);
    expect(seen[0]?.built).toBe(false);
  });
});
