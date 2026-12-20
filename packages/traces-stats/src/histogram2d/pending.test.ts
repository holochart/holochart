import { afterEach, describe, expect, it, vi } from 'vitest';
import { calcHistogram2d } from './calc.ts';
import { recordedZExtent } from '../shared/grid/colorscale.ts';
import { histogram2d } from './index.ts';
import { fixture, samples } from '../worker/__testing__/fixture.ts';
import { setStatsWorkerUrl } from '../worker/shared.ts';

afterEach(() => {
  setStatsWorkerUrl(null);
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('histogram module worker preference', () => {
  it('loads native math for default/false and small auto without a worker', async () => {
    const { trace, ctx } = fixture([samples(1000)]);
    for (const worker of [undefined, false, 'auto'] as const) {
      const value = histogram2d.calc!(trace, { ...ctx, worker });
      expect(await value).toEqual(calcHistogram2d(trace, ctx));
      expect('then' in value).toBe(true);
    }
  });

  it('uses the sliced fallback when workers are unavailable and records the color domain on the page', async () => {
    vi.stubGlobal('Worker', undefined);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { trace, ctx } = fixture([{ ...samples(100_000), histfunc: 'sum' }]);
    const value = histogram2d.calc!(trace, { ...ctx, worker: 'auto' });
    expect('then' in value).toBe(true);
    const calc = await value;
    expect(calc).toEqual(calcHistogram2d(trace, ctx));
    expect(recordedZExtent(trace)).toEqual(calc.zExtent);
    expect(warn).toHaveBeenCalledOnce();
  });

  it('does not commit the value extent after cancellation during lazy loading', async () => {
    const { trace, ctx } = fixture([samples(1000)]);
    const abort = new AbortController();
    const value = histogram2d.calc!(trace, { ...ctx, worker: true, signal: abort.signal });
    abort.abort();
    await expect(value).rejects.toMatchObject({ name: 'AbortError' });
    expect(recordedZExtent(trace)).toBeUndefined();
  });
});
