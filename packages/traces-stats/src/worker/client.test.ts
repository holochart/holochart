import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CALC_PROTOCOL,
  type CalcTaskRequest,
  type CalcTaskResponse,
} from '@mk7s/holochart-runtime/worker';
import { calcHistogram2d } from '../histogram2d/calc.ts';
import { histogramInWorker, gapsInWorker } from './client.ts';
import { setStatsWorkerUrl } from './shared.ts';
import { fixture, samples } from './__testing__/fixture.ts';

function fakeWorker(result: unknown) {
  const addresses: string[] = [];
  let terminations = 0;
  class Worker {
    onmessage: ((event: { data: CalcTaskResponse }) => void) | null = null;
    onerror = null;
    constructor(address: string | URL, options: WorkerOptions) {
      addresses.push(String(address));
      expect(options.type).toBe('module');
      queueMicrotask(() => this.onmessage?.({ data: { type: 'ready', protocol: CALC_PROTOCOL } }));
    }
    postMessage(request: CalcTaskRequest, transfer: ArrayBuffer[]) {
      const data = structuredClone(request, { transfer });
      queueMicrotask(() =>
        this.onmessage?.({
          data: { type: 'done', id: data.id, elapsed: 1, result: structuredClone(result) },
        }),
      );
    }
    terminate() {
      terminations++;
    }
  }
  vi.stubGlobal('Worker', Worker);
  return {
    addresses,
    get terminations() {
      return terminations;
    },
  };
}

afterEach(() => {
  setStatsWorkerUrl(null);
  vi.unstubAllGlobals();
});

describe('stats worker client', () => {
  it('starts a module worker lazily, decodes results and resets it when the hosted URL changes', async () => {
    const { trace, ctx } = fixture([samples(1000)]);
    const expected = calcHistogram2d(trace, ctx);
    const worker = fakeWorker({ calc: expected, warnings: [] });
    expect(await histogramInWorker(trace, ctx)).toEqual(expected);
    expect(worker.addresses[0]).toContain('calc-worker.ts');
    setStatsWorkerUrl('/hosted/stats.js');
    expect(worker.terminations).toBe(1);
    expect(await histogramInWorker(trace, ctx)).toEqual(expected);
    expect(worker.addresses[1]).toBe('/hosted/stats.js');
  });

  it('rejects malformed worker output before committing calcdata', async () => {
    const { trace, ctx } = fixture([samples(1000)]);
    fakeWorker({ calc: { z: [], cellPoints: [], cellStart: [] }, warnings: [] });
    await expect(histogramInWorker(trace, ctx)).rejects.toThrow('invalid calcdata');
  });

  it('forwards calculation warnings from the worker', async () => {
    const { trace, ctx } = fixture([samples(1000)]);
    const expected = calcHistogram2d(trace, ctx);
    fakeWorker({ calc: expected, warnings: ['Too many cells'] });
    const warning = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    expect(await histogramInWorker(trace, ctx)).toEqual(expected);
    expect(warning).toHaveBeenCalledWith('Too many cells');
    warning.mockRestore();
  });
  it('changing a hosted URL also cancels copying before worker dispatch', async () => {
    const source = new Float64Array(4_000_000);
    const promise = gapsInWorker(source, 2000, 2000);
    setStatsWorkerUrl('/replacement.js');
    await expect(promise).rejects.toMatchObject({ name: 'AbortError' });
    expect(source.byteLength).toBe(32_000_000);
  });
});
