import { scales } from '@mk7s/holochart-core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CalcWorkerLike } from '@mk7s/holochart-runtime/worker';
import { calcIso } from '../isosurface/calc.ts';
import { isoInWorker, streamInWorker, create3DWorker } from './client.ts';
import { calcStreamtube } from '../streamtube/calc.ts';
import { set3DWorkerUrl } from './shared.ts';
import { fixture, field, streamField } from './__testing__/fixture.ts';

interface NodeWorker {
  on(event: 'message' | 'error', listener: (value: unknown) => void): void;
  postMessage(message: unknown, transfer: ArrayBuffer[]): void;
  terminate(): Promise<number>;
}
interface Threads {
  Worker: new (url: URL) => NodeWorker;
}
async function threaded() {
  const name = 'node:worker_threads';
  const { Worker } = (await import(/* @vite-ignore */ name)) as Threads;
  return create3DWorker(undefined, () => {
    const node = new Worker(new URL('./__testing__/node-worker.mjs', import.meta.url));
    const worker: CalcWorkerLike = {
      onmessage: null,
      onerror: null,
      postMessage(message, transfer) {
        node.postMessage(message, transfer);
        expect(transfer.every((buffer) => buffer.byteLength === 0)).toBe(true);
      },
      terminate: () => void node.terminate(),
    };
    node.on('message', (data) => worker.onmessage?.({ data }));
    node.on('error', (error) => worker.onerror?.(error));
    return worker;
  });
}

afterEach(() => {
  set3DWorkerUrl(null);
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
describe('3D worker transport', () => {
  it('keeps registered scene mappings in the cooperative page fallback', async () => {
    const stop = scales.register({
      type: 'field-cube-test',
      forward: (value) => value ** 3,
      inverse: Math.cbrt,
      ticks: () => [],
    });
    const create = vi.fn(() => {
      throw new Error('a custom axis must not start a worker');
    });
    const host = create3DWorker(undefined, create);
    try {
      const { trace, ctx } = fixture(
        { type: 'isosurface', ...field(5) },
        { scene: { xaxis: { type: 'field-cube-test' } } },
      );
      const result = await isoInWorker(trace, ctx, true, host);
      expect(result.calc).toEqual(calcIso(trace, ctx, true));
      expect(create).not.toHaveBeenCalled();
    } finally {
      host.dispose();
      stop();
    }
  });

  it.each(['symlog', 'sqrt', 'logit'])(
    'reconstructs %s on a real packaged worker',
    async (type) => {
      const data = field(5);
      if (type === 'logit')
        for (let i = 0; i < data.x.length; i++) data.x[i] = 0.1 + data.x[i]! / 5;
      const { trace, ctx } = fixture(
        { type: 'isosurface', ...data },
        { scene: { xaxis: { type } } },
      );
      const host = await threaded();
      try {
        const result = await isoInWorker(trace, ctx, true, host);
        expect(host.thread).toBe('worker');
        expect(result.calc).toEqual(calcIso(trace, ctx, true));
      } finally {
        host.dispose();
      }
    },
  );
  it('integrates streamtubes on a real packaged worker and preserves source buffers', async () => {
    const host = await threaded();
    const { trace, ctx } = fixture({ type: 'streamtube', ...streamField(9, 'zyx', true) });
    try {
      const result = await streamInWorker(trace, ctx, host);
      expect(host.thread).toBe('worker');
      expect(result.calc).toEqual(calcStreamtube(trace, ctx));
      expect((trace['u'] as Float64Array).byteLength).toBe(9 ** 3 * 8);
      expect(result.calc.divergence).toBe(result.calc.streams.divergence);
    } finally {
      host.dispose();
    }
  });
  it('retries streamtube calc in sliced fallback after worker startup fails', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const host = create3DWorker(undefined, () => {
      throw new Error('worker blocked');
    });
    const { trace, ctx } = fixture({ type: 'streamtube', ...streamField(5) });
    try {
      expect((await streamInWorker(trace, ctx, host)).calc).toEqual(calcStreamtube(trace, ctx));
      expect(host.thread).toBe('main');
      expect((trace['u'] as Float64Array).byteLength).toBe(5 ** 3 * 8);
    } finally {
      host.dispose();
    }
  });
  it('cancels in-flight streamtube integration and accepts another task', async () => {
    const host = await threaded(),
      abort = new AbortController();
    const starts = {
      x: new Float64Array(10000).fill(1),
      y: new Float64Array(10000).fill(1),
      z: new Float64Array(10000).fill(1),
    };
    const { trace, ctx } = fixture({
      type: 'streamtube',
      ...streamField(5),
      maxdisplayed: 512,
      starts,
    });
    try {
      await host.start();
      const first = streamInWorker(trace, { ...ctx, signal: abort.signal }, host);
      while (!host.pending) await new Promise((resolve) => setTimeout(resolve, 1));
      await new Promise((resolve) => setTimeout(resolve, 10));
      abort.abort();
      await expect(first).rejects.toMatchObject({ name: 'AbortError' });
      const next = fixture({ type: 'streamtube', ...streamField(3) });
      expect((await streamInWorker(next.trace, next.ctx, host)).calc).toEqual(
        calcStreamtube(next.trace, next.ctx),
      );
      expect(host.pending).toBe(0);
    } finally {
      host.dispose();
    }
  });
  it('executes the packaged worker on a real thread with private transfers and identical geometry', async () => {
    const host = await threaded();
    const { trace, ctx } = fixture({
      ...field(18),
      isomin: 15,
      isomax: 50,
      surface: { count: 2, fill: 0.5 },
    });
    try {
      const result = await isoInWorker(trace, ctx, true, host);
      expect(host.thread).toBe('worker');
      expect(result.calc).toEqual(calcIso(trace, ctx));
      expect(result.geometry!.sourcePositions).toBe(result.positions!.positions);
      expect(result.geometry!.sourceIndices).toBe(result.calc.mesh!.triangles);
      expect(result.geometry!.sourceIntensity).toBe(result.calc.mesh!.value);
      expect(result.geometry!.positions.length).toBe(result.calc.mesh!.triangles.length * 3);
      expect((trace['value'] as Float32Array).byteLength).toBe(18 ** 3 * 4);
    } finally {
      host.dispose();
    }
  });
  it('slices fallback when the worker cannot start and leaves source arrays intact', async () => {
    const warning = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const host = create3DWorker(undefined, () => {
      throw new Error('CSP blocked');
    });
    const { trace, ctx } = fixture({ ...field(16), isomin: 10, isomax: 30 });
    warning.mockClear();
    try {
      const result = await isoInWorker(trace, ctx, true, host);
      expect(result.calc).toEqual(calcIso(trace, ctx));
      expect(host.thread).toBe('main');
      // Warning de-duplication across hosts is verified by runtime's worker tests.
      expect((trace['x'] as Float32Array).byteLength).toBe(16 ** 3 * 4);
    } finally {
      host.dispose();
    }
  });
  it('cancels in-flight extraction on a real thread and can calculate a new figure', async () => {
    const host = await threaded();
    const { trace, ctx } = fixture({ ...field(28), isomin: 20, isomax: 80 });
    const abort = new AbortController();
    try {
      await host.start();
      const first = isoInWorker(trace, { ...ctx, signal: abort.signal }, true, host);
      await new Promise((resolve) => setTimeout(resolve, 20));
      abort.abort();
      await expect(first).rejects.toMatchObject({ name: 'AbortError' });
      expect((await isoInWorker(trace, ctx, false, host)).calc).toEqual(calcIso(trace, ctx, false));
      expect(host.pending).toBe(0);
    } finally {
      host.dispose();
    }
  });
});
