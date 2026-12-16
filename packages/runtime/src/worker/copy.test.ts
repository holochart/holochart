import { describe, expect, it } from 'vitest';
import { copyCalcInput, copyCalcInputSteps } from './copy.ts';
function drain(value: unknown) {
  const steps = copyCalcInputSteps(value);
  let result = steps.next(),
    yields = 0;
  while (!result.done) {
    yields++;
    result = steps.next();
  }
  return { value: result.value, yields };
}
describe('private cooperative calc copies', () => {
  it('matches cloned calc data while preserving dates, cycles, aliases, view offsets and holes', () => {
    const buffer = new ArrayBuffer(1_000_000),
      x = new Float64Array(buffer, 16, 12000),
      view = new DataView(buffer, 24, 16);
    x.set([1, 2, 3]);
    const source: Record<string, unknown> = {
      x,
      view,
      buffer,
      again: x,
      date: new Date('2024-01-01'),
      holes: new Array(5000),
      null: null,
      big: 123n,
    };
    source['self'] = source;
    const result = drain(source),
      copy = result.value as typeof source;
    expect(result.yields).toBeGreaterThan(10);
    expect(copy).toEqual(structuredClone(source));
    expect(copy['self']).toBe(copy);
    expect(copy['again']).toBe(copy['x']);
    expect((copy['x'] as Float64Array).buffer).toBe(copy['buffer']);
    expect((copy['view'] as DataView).buffer).toBe(copy['buffer']);
    expect(copy['buffer']).not.toBe(buffer);
    expect(buffer.byteLength).toBe(1_000_000);
  });
  it('copies large cyclic maps/sets, regex flags and ordinary object fields in bounded units', () => {
    const source = new Map<unknown, unknown>(),
      set = new Set<unknown>(),
      object = Object.fromEntries(Array.from({ length: 5000 }, (_, i) => [String(i), i]));
    for (let i = 0; i < 5000; i++) {
      source.set(i, { i });
      set.add(i);
    }
    source.set('self', source);
    source.set('set', set);
    set.add(source);
    const input = { source, set, object, re: /test/giu };
    input.re.lastIndex = 7;
    const result = drain(input),
      copy = result.value as typeof input;
    expect(result.yields).toBeGreaterThanOrEqual(3);
    expect(copy).toEqual(structuredClone(input));
    expect(copy.source.get('self')).toBe(copy.source);
    expect(copy.set.has(copy.source)).toBe(true);
    expect(copy.re.lastIndex).toBe(0);
  });
  it('keeps explicit shared storage shared and never adds it to a private copy', () => {
    const buffer = new SharedArrayBuffer(64),
      view = new Float32Array(buffer);
    const result = drain({ buffer, view }).value as {
      buffer: SharedArrayBuffer;
      view: Float32Array;
    };
    expect(result.buffer).toBe(buffer);
    expect(result.view).toBe(view);
  });
  it.each([() => 1, Symbol('value')])(
    'rejects non-cloneable calc values before transfer',
    (value) => {
      expect(() => drain({ value })).toThrow('non-cloneable');
    },
  );
  it('checks cancellation between copy slices and follows a supplied clock/pause', async () => {
    const abort = new AbortController();
    let release!: () => void,
      tick = 0;
    const promise = copyCalcInput(new Float64Array(4_000_000), abort.signal, {
      now: () => ++tick * 8,
      pause: () =>
        new Promise<void>((resolve) => {
          release = resolve;
        }),
    });
    abort.abort();
    release();
    await expect(promise).rejects.toMatchObject({ name: 'AbortError' });
    await expect(copyCalcInput([], abort.signal)).rejects.toMatchObject({ name: 'AbortError' });
  });
  it('completes a small copy with the default environment', async () => {
    expect(await copyCalcInput([1, { x: 2 }], new AbortController().signal)).toEqual([1, { x: 2 }]);
  });
  it('rejects cancellation triggered while reading the final object field', async () => {
    const abort = new AbortController();
    await expect(
      copyCalcInput(
        {
          get value() {
            abort.abort();
            return 1;
          },
        },
        abort.signal,
      ),
    ).rejects.toMatchObject({ name: 'AbortError' });
  });
});
