import { afterEach, describe, expect, it, vi } from 'vitest';
import { isosurface } from './index.ts';
import { calcIso, isoRange } from './calc.ts';
import { volume } from '../volume/index.ts';
import { packedVolume } from '../volume/packing.ts';
import { traceColorMapping } from '../mesh3d/colors.ts';
import { field, fixture } from '../worker/__testing__/fixture.ts';
import { set3DWorkerUrl } from '../worker/shared.ts';
afterEach(() => {
  set3DWorkerUrl(null);
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('iso and volume worker routing', () => {
  it('preserves synchronous timing for default/false and small auto fields', () => {
    const { trace, ctx } = fixture();
    for (const worker of [undefined, false, 'auto'] as const) {
      const value = isosurface.calc!(trace, { ...ctx, worker });
      expect('then' in value).toBe(false);
      expect(value).toEqual(calcIso(trace, ctx));
    }
  });
  it('waits for iso calc, records its extent, and supplies deferred shared color axes', async () => {
    vi.stubGlobal('Worker', undefined);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { trace, ctx } = fixture({ ...field(5), coloraxis: 'coloraxis' }, {}, true);
    expect((ctx.fullLayout['coloraxis'] as Record<string, unknown>)['_min']).toBeUndefined();
    // Layout asks for colorbars before calc starts; that call must not scan the input.
    expect(isosurface.colorbar!(trace, { fullLayout: ctx.fullLayout })).toBeNull();
    const calc = await isosurface.calc!(trace, ctx);
    expect(calc).toEqual(calcIso(trace, ctx));
    expect(isoRange(trace)).toEqual([0, 24]);
    const mapping = traceColorMapping(trace, ctx.fullLayout, [calc.isomin, calc.isomax]);
    expect([mapping?.cmin, mapping?.cmax]).toEqual([0, 24]);
  });
  it('keeps raymarch texture conversion in the async calc result', async () => {
    vi.stubGlobal('Worker', undefined);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { trace, ctx } = fixture({ type: 'volume', render: 'raymarch' }, {}, true);
    const calc = await volume.calc!(trace, ctx);
    expect(calc.mesh).toBeNull();
    expect(packedVolume(calc.grid, [calc.grid.valueMin, calc.grid.valueMax])).toBeInstanceOf(
      Uint8Array,
    );
  });
  it('abandons a calc cancelled during lazy loading', async () => {
    const { trace, ctx } = fixture({}, {}, true);
    const abort = new AbortController();
    const calc = isosurface.calc!(trace, { ...ctx, signal: abort.signal });
    abort.abort();
    await expect(calc).rejects.toMatchObject({ name: 'AbortError' });
  });
});
