import { afterEach, describe, expect, it, vi } from 'vitest';
import { streamtube } from './index.ts';
import { calcStreamtube } from './calc.ts';
import { useStreamWorker } from './pending.ts';
import { cachedStreamNormExtent } from './extents.ts';
import { traceColorMapping } from '../mesh3d/colors.ts';
import { fixture, streamField } from '../worker/__testing__/fixture.ts';
import { set3DWorkerUrl } from '../worker/shared.ts';

afterEach(() => {
  set3DWorkerUrl(null);
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
describe('streamtube worker routing', () => {
  it('keeps default, false and small auto calc synchronous', () => {
    const { trace, ctx } = fixture({ type: 'streamtube', ...streamField(3) });
    for (const worker of [undefined, false, 'auto'] as const) {
      const value = streamtube.calc!(trace, { ...ctx, worker });
      expect('then' in value).toBe(false);
      expect(value).toEqual(calcStreamtube(trace, ctx));
    }
    expect(useStreamWorker(trace, true)).toBe(true);
    const large = {
      ...trace,
      ...Object.fromEntries(
        ['x', 'y', 'z', 'u', 'v', 'w'].map((k) => [k, new Float32Array(100000)]),
      ),
    };
    expect(useStreamWorker(large, 'auto')).toBe(true);
    expect(useStreamWorker({ ...large, w: [] }, 'auto')).toBe(false);
  });
  it('defers early field scans and commits shared color extents after calc', async () => {
    vi.stubGlobal('Worker', undefined);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { trace, ctx } = fixture(
      { type: 'streamtube', ...streamField(5), coloraxis: 'coloraxis' },
      {},
      true,
    );
    expect(cachedStreamNormExtent(trace)).toBeUndefined();
    expect(streamtube.colorbar!(trace, { fullLayout: ctx.fullLayout })).toBeNull();
    expect((ctx.fullLayout['coloraxis'] as Record<string, unknown>)['_min']).toBeUndefined();
    const calc = await streamtube.calc!(trace, ctx);
    expect(calc).toEqual(calcStreamtube(trace, ctx));
    expect(cachedStreamNormExtent(trace)).toEqual([calc.normMin, calc.normMax]);
    const mapping = traceColorMapping(trace, ctx.fullLayout, [calc.normMin, calc.normMax]);
    expect([mapping?.cmin, mapping?.cmax]).toEqual([calc.normMin, calc.normMax]);
  });
  it('drops cancellation during lazy loading and before norm cache commit', async () => {
    const { trace, ctx } = fixture({ type: 'streamtube', ...streamField(3) }, {}, true);
    const abort = new AbortController();
    const promise = streamtube.calc!(trace, { ...ctx, signal: abort.signal });
    abort.abort();
    await expect(promise).rejects.toMatchObject({ name: 'AbortError' });
    expect(cachedStreamNormExtent(trace)).toBeUndefined();
  });
  it('changing the hosted URL cancels private copying before host dispatch', async () => {
    const { trace, ctx } = fixture({ type: 'streamtube', ...streamField(5) }, {}, true);
    const module = await import('../worker/client.ts');
    const promise = module.streamInWorker(trace, ctx);
    set3DWorkerUrl('/replacement-worker.js');
    await expect(promise).rejects.toMatchObject({ name: 'AbortError' });
  });
});
