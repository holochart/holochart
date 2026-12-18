import { calcHeatmapGrid, contourGridPoints } from '../shared/grid/calc.ts';
import type { FullTrace } from '@mk7s/holochart-core';
import { describe, expect, it } from 'vitest';
import type { CalcWorkerLike } from '@mk7s/holochart-runtime/worker';
import { createStatsWorker, gapsInWorker, contourInWorker, contourGridInWorker } from './client.ts';
import { computeContourMaybeAsync, type ContourWorkInput } from '../shared/contour/compute.ts';
import { fillGaps } from '../shared/contour-gaps.ts';
import { histogramInput } from './input.ts';
import type { HistogramResult } from './task.ts';
import { calcHistogram2d } from '../histogram2d/calc.ts';
import { fixture, samples } from './__testing__/fixture.ts';

interface NodeWorker {
  on(event: 'message' | 'error', listener: (value: unknown) => void): void;
  postMessage(message: unknown, transfer: ArrayBuffer[]): void;
  terminate(): Promise<number>;
}
interface WorkerThreads {
  Worker: new (file: URL) => NodeWorker;
}

async function threaded() {
  const name = 'node:worker_threads';
  const { Worker } = (await import(/* @vite-ignore */ name)) as WorkerThreads;
  const sent: string[] = [];
  const host = createStatsWorker(undefined, () => {
    const node = new Worker(new URL('./__testing__/node-worker.mjs', import.meta.url));
    const worker: CalcWorkerLike = {
      onmessage: null,
      onerror: null,
      postMessage(message, transfer) {
        sent.push((message as { type: string }).type);
        node.postMessage(message, transfer);
        // Worker-bound copies were transferred out of the page.
        if (transfer.length) expect(transfer.every((buffer) => buffer.byteLength === 0)).toBe(true);
      },
      terminate: () => void node.terminate(),
    };
    node.on('message', (data) => worker.onmessage?.({ data }));
    node.on('error', (error) => worker.onerror?.(error));
    return worker;
  });
  return { host, sent };
}

describe('standalone histogram worker on a real thread', () => {
  it('prepares raw coordinates and cell grids on the published worker with private input transfers', async () => {
    const { host } = await threaded(),
      { ctx } = fixture([samples(10)]);
    const x = new Float64Array([2, 4, 8, 16]),
      y = new Float64Array([1, 3, 9]);
    const rows = [
      new Float64Array([1, 2, 3]),
      new Float64Array([2, NaN, 4]),
      new Float64Array([3, 4, 5]),
    ];
    const trace = {
      visible: true,
      _index: 0,
      x,
      y,
      z: rows,
      contours: { coloring: 'fill' },
      line: { smoothing: 0.5 },
      ncontours: 4,
    } as unknown as FullTrace;
    const before = rows.map((row) => new Uint8Array(row.buffer).slice());
    try {
      const result = await contourGridInWorker(trace, ctx, host);
      expect(host.thread).toBe('worker');
      const base = calcHeatmapGrid(trace, ctx, { deferValues: true });
      const xp = contourGridPoints(trace, 'x', ctx.xaxis, base.x),
        yp = contourGridPoints(trace, 'y', ctx.yaxis, base.y);
      expect(result.grid).toEqual({ ...base, x: xp, y: yp });
      expect(result.computed).toEqual(
        computeContourMaybeAsync(
          { z: base.z, nx: base.nx, ny: base.ny, xc: xp.centers, yc: yp.centers },
          trace,
          true,
        ),
      );
      expect(x.byteLength).toBe(32);
      expect(y.byteLength).toBe(24);
      rows.forEach((row, i) => expect(new Uint8Array(row.buffer)).toEqual(before[i]));
      expect(result.grid.z.buffer).not.toBe(rows[0]!.buffer);
    } finally {
      host.dispose();
    }
  });
  it('returns the complete masked contour field with private transfers and native byte parity', async () => {
    const { host } = await threaded(),
      n = 12;
    const grid = {
      z: Float64Array.from({ length: n * n }, (_, i) =>
        i % 11 === 0 ? NaN : (i % n) + Math.floor(i / n),
      ),
      nx: n,
      ny: n,
      xc: Float64Array.from({ length: n }, (_, i) => i),
      yc: Float64Array.from({ length: n }, (_, i) => i),
    };
    const trace = {
      contours: { coloring: 'fill' },
      line: { smoothing: 0.5 },
      ncontours: 8,
    } as unknown as ContourWorkInput['trace'];
    try {
      const result = await contourInWorker({ grid, trace, holes: true }, undefined, host);
      expect(host.thread).toBe('worker');
      const native = computeContourMaybeAsync(grid, trace, true);
      if ('then' in native) throw new Error('Native contour math must stay synchronous');
      expect(result).toEqual(native);
      expect(new Uint8Array(result.field.zFilled.buffer)).toEqual(
        new Uint8Array(native.field.zFilled.buffer),
      );
      expect(result.field.mask).toBeDefined();
      expect(grid.z.byteLength).toBe(n * n * 8);
    } finally {
      host.dispose();
    }
  });
  it('fills contour gaps on a packaged worker without detaching input', async () => {
    const { host } = await threaded(),
      n = 32;
    const z = Float64Array.from({ length: n * n }, (_, i) =>
      i % n < 3 || i % n > n - 4 ? i % n : NaN,
    );
    try {
      expect(await gapsInWorker(z, n, n, undefined, host)).toEqual(fillGaps(z, n, n));
      expect(host.thread).toBe('worker');
      expect(z.byteLength).toBe(n * n * 8);
    } finally {
      host.dispose();
    }
  });
  it('matches synchronous auto bins and calc bytes and keeps source buffers intact', async () => {
    const { host } = await threaded();
    try {
      const { trace, ctx } = fixture([
        { ...samples(100_000), histfunc: 'avg', histnorm: 'probability density' },
      ]);
      const expected = calcHistogram2d(trace, ctx);
      const response = await host.run({
        type: 'calc',
        task: 'histogram2d',
        input: histogramInput(trace, ctx),
      });
      const result = (response.result as HistogramResult).calc;
      expect(host.thread).toBe('worker');
      expect(result).toEqual(expected);
      for (const key of ['z', 'cellStart', 'cellPoints'] as const) {
        expect(new Uint8Array(result[key].buffer)).toEqual(new Uint8Array(expected[key].buffer));
      }
      expect((trace['x'] as Float64Array).byteLength).toBe(800_000);
    } finally {
      host.dispose();
    }
  });

  it('aborts in-flight work and reuses the worker for a new figure', async () => {
    const { host, sent } = await threaded();
    try {
      await host.start();
      const { trace, ctx } = fixture([samples(100_000)]);
      const abort = new AbortController();
      const first = host.run(
        { type: 'calc', task: 'histogram2d', input: histogramInput(trace, ctx) },
        { signal: abort.signal },
      );
      abort.abort();
      await expect(first).rejects.toMatchObject({ name: 'AbortError' });
      const response = await host.run({
        type: 'calc',
        task: 'histogram2d',
        input: histogramInput(trace, ctx),
      });
      expect((response.result as HistogramResult).calc).toEqual(calcHistogram2d(trace, ctx));
      expect(sent).toContain('cancel');
      expect(host.pending).toBe(0);
    } finally {
      host.dispose();
    }
  });
});
