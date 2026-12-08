import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CalcContext, TraceUpdatePlan } from '@mk7s/holochart-runtime';
import type { FullTrace } from '@mk7s/holochart-core';
import { prepareScatterInteraction } from './preparation.ts';
import { spatial, hasPreparedSpatial } from './spatial.ts';
import type { ScatterCalc } from './calc.ts';
import { setBasicWorkerUrl } from '../worker/shared.ts';
const full = { calc: true, plot: true, style: true, transform: true } as TraceUpdatePlan;
const input = {} as FullTrace;
function fixture(n = 30): ScatterCalc {
  return {
    length: n,
    x: Float64Array.from({ length: n }, (_, i) => i % 7),
    y: Float64Array.from({ length: n }, (_, i) => i),
    markerSize: new Float32Array(n).fill(8),
    ppad: undefined,
    errorX: undefined,
    errorY: undefined,
  };
}
afterEach(() => {
  setBasicWorkerUrl(null);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
describe('scatter interaction preparation', () => {
  it('keeps default/small-auto synchronous and preserves the native lazy cache', () => {
    const calc = fixture();
    for (const worker of [undefined, false, 'auto'] as const)
      expect(
        prepareScatterInteraction(calc, input, { worker } as CalcContext, full),
      ).toBeUndefined();
    const cached = spatial(calc);
    expect(cached.index.built).toBe(false);
    expect(spatial(calc)).toBe(cached);
  });
  it('adopts tree and summaries, skips style-only work, and rebuilds same-array calc changes', async () => {
    vi.stubGlobal('Worker', undefined);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const calc = fixture(),
      ctx = { worker: true } as CalcContext,
      native = spatial({ ...calc });
    await prepareScatterInteraction(calc, input, ctx, full);
    expect(hasPreparedSpatial(calc)).toBe(true);
    const prepared = spatial(calc);
    expect(prepared.index.built).toBe(true);
    expect(prepared.bounds).toEqual(native.bounds);
    expect(prepared.maxRadius).toBe(native.maxRadius);
    expect(prepared.xSorted).toBe(native.xSorted);
    expect(prepareScatterInteraction(calc, input, ctx, { ...full, calc: false })).toBeUndefined();
    calc.x[0] = 999;
    await prepareScatterInteraction(calc, input, ctx, full);
    expect(spatial(calc)).not.toBe(prepared);
    expect(spatial(calc).bounds[2]).toBe(999);
  });
  it('large auto uses prepared metadata and never commits changed coordinate references', async () => {
    vi.stubGlobal('Worker', undefined);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const calc = fixture(100_000);
    const promise = prepareScatterInteraction(calc, input, { worker: 'auto' } as CalcContext, full);
    expect(promise).toBeInstanceOf(Promise);
    await promise;
    expect(hasPreparedSpatial(calc)).toBe(true);
    const next = prepareScatterInteraction(calc, input, { worker: true } as CalcContext, full);
    calc.y = calc.y.slice();
    await next;
    expect(hasPreparedSpatial(calc)).toBe(false);
  });
  it('chart cancellation and hosted-URL changes stop copying without cache publication', async () => {
    vi.stubGlobal('Worker', undefined);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const calc = fixture(100_000),
      abort = new AbortController();
    const work = prepareScatterInteraction(
      calc,
      input,
      { worker: true, signal: abort.signal } as CalcContext,
      full,
    );
    abort.abort();
    await expect(work).rejects.toMatchObject({ name: 'AbortError' });
    expect(hasPreparedSpatial(calc)).toBe(false);
    const ctx = { worker: true } as CalcContext;
    const copy = prepareScatterInteraction(calc, input, ctx, full);
    await Promise.resolve();
    setBasicWorkerUrl('/new.js');
    await expect(copy).rejects.toMatchObject({ name: 'AbortError' });
    expect(hasPreparedSpatial(calc)).toBe(false);
  });
});
