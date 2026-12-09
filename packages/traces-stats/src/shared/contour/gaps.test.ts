import { afterEach, describe, expect, it, vi } from 'vitest';
import { fillGapsMaybeAsync } from './gaps.ts';
import { fillGaps } from '../contour-gaps.ts';
import { setStatsWorkerUrl } from '../../worker/shared.ts';
import { histogram2dcontour } from '../../histogram2dcontour/index.ts';
import { calcHistogram2dContour } from '../../histogram2dcontour/calc.ts';
import { fixture } from '../../worker/__testing__/fixture.ts';
import { binSamples2d } from '../../histogram2d/calc.ts';
import { recordedZExtent } from '../grid/colorscale.ts';
import { CALC_PROTOCOL } from '@mk7s/holochart-runtime/worker';

afterEach(() => {
  setStatsWorkerUrl(null);
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
describe('worker contour gap stage', () => {
  const z = Float64Array.of(0, 1, 2, 1, NaN, 3, 2, 3, 4);
  it('keeps native/default and small auto grids synchronous', () => {
    for (const worker of [undefined, false, 'auto']) {
      const result = fillGapsMaybeAsync(z, 3, 3, { worker });
      expect(result).toBeInstanceOf(Float64Array);
      expect(result).toEqual(fillGaps(z, 3, 3));
    }
  });
  it('runs sliced fallback and leaves source values attached and unchanged', async () => {
    vi.stubGlobal('Worker', undefined);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    expect(await fillGapsMaybeAsync(z, 3, 3, { worker: true })).toEqual(fillGaps(z, 3, 3));
    expect(z.byteLength).toBe(72);
    expect(Number.isNaN(z[4])).toBe(true);
  });
  it('abandons cancellation during lazy client loading', async () => {
    const abort = new AbortController();
    const result = fillGapsMaybeAsync(z, 3, 3, { worker: true, signal: abort.signal });
    abort.abort();
    await expect(result).rejects.toMatchObject({ name: 'AbortError' });
  });
  it('retains complete density-contour calc parity when binning and gaps suspend', async () => {
    vi.stubGlobal('Worker', undefined);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { trace, ctx } = fixture([
      { type: 'histogram2dcontour', x: [0, 1, 2, 3], y: [0, 2, 1, 3], nbinsx: 4, nbinsy: 4 },
    ]);
    expect(await histogram2dcontour.calc!(trace, { ...ctx, worker: true })).toEqual(
      calcHistogram2dContour(trace, ctx),
    );
  });
  it('does not commit the bin extent when cancellation interrupts the later gap stage', async () => {
    const { trace, ctx } = fixture([
      { type: 'histogram2dcontour', x: [0, 1, 2, 3], y: [0, 2, 1, 3] },
    ]);
    const base = binSamples2d(trace, ctx),
      abort = new AbortController();
    class Worker {
      onmessage: ((event: { data: unknown }) => void) | null = null;
      onerror = null;
      constructor() {
        queueMicrotask(() =>
          this.onmessage?.({ data: { type: 'ready', protocol: CALC_PROTOCOL } }),
        );
      }
      postMessage(request: { type: string; id: number; task?: string }) {
        if (request.task === 'histogram2d')
          queueMicrotask(() =>
            this.onmessage?.({
              data: {
                type: 'done',
                id: request.id,
                elapsed: 0,
                result: { calc: base, warnings: [] },
              },
            }),
          );
        if (request.task === 'contour-field') {
          expect(recordedZExtent(trace)).toBeUndefined();
          abort.abort();
        }
      }
      terminate() {}
    }
    vi.stubGlobal('Worker', Worker);
    await expect(
      histogram2dcontour.calc!(trace, { ...ctx, worker: true, signal: abort.signal }),
    ).rejects.toMatchObject({ name: 'AbortError' });
    expect(recordedZExtent(trace)).toBeUndefined();
  });
});
