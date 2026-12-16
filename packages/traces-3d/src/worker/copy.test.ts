import { afterEach, describe, expect, it, vi } from 'vitest';
import { copyInput, copyInputSteps } from './copy.ts';
import { completeSteps } from './steps.ts';
import { prepareSignal, set3DWorkerUrl } from './shared.ts';

afterEach(() => {
  set3DWorkerUrl(null);
  vi.restoreAllMocks();
});
describe('cooperative worker input copies', () => {
  it('copies large buffers in chunks while preserving aliases, offsets, dates and cycles', () => {
    const buffer = new ArrayBuffer(1_000_000);
    const x = new Float32Array(buffer, 8, 128),
      view = new DataView(buffer, 12, 16);
    x.set([1, 2, 3]);
    const source: Record<string, unknown> = {
      x,
      view,
      date: new Date('2024-01-01'),
      holes: new Array(3),
    };
    source['self'] = source;
    source['again'] = x;
    const expected = structuredClone(source),
      steps = copyInputSteps(source);
    let step = steps.next(),
      yields = 0;
    while (!step.done) {
      yields++;
      step = steps.next();
    }
    expect(yields).toBeGreaterThan(10);
    expect(step.value).toEqual(expected);
    const copy = step.value as typeof source;
    expect(copy['self']).toBe(copy);
    expect(copy['again']).toBe(copy['x']);
    expect((copy['x'] as Float32Array).buffer).toBe((copy['view'] as DataView).buffer);
    expect(buffer.byteLength).toBe(1_000_000);
    expect((copy['x'] as Float32Array).buffer).not.toBe(buffer);
  });
  it('rejects functions before transferring buffers', () => {
    expect(() => completeSteps(copyInputSteps({ value: () => 1 }))).toThrow('non-cloneable');
  });
  it('stops copying when a chart cancels or the hosted worker URL changes', async () => {
    const controller = new AbortController(),
      work = prepareSignal(controller.signal);
    let clock = 0;
    let release!: () => void;
    const copying = copyInput(new Float64Array(4_000_000), work.signal, {
      now: () => ++clock * 8,
      pause: () =>
        new Promise((resolve) => {
          release = resolve;
        }),
    });
    set3DWorkerUrl('/new-worker.js');
    release();
    await expect(copying).rejects.toMatchObject({ name: 'AbortError' });
    work.end();
    controller.abort();
    const cancelled = prepareSignal(controller.signal);
    await expect(copyInput([1], cancelled.signal)).rejects.toMatchObject({ name: 'AbortError' });
    cancelled.end();
  });
});
