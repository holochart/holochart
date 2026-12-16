import { createCalcPause } from './pause.ts';
import type { CalcHandlerOptions } from './handler.ts';

/** Private, alias-preserving copies; large buffers yield while being copied, before postMessage. @experimental */
export function* copyCalcInputSteps(
  value: unknown,
  seen = new Map<object, unknown>(),
): Generator<void, unknown, void> {
  if (typeof value === 'function' || typeof value === 'symbol')
    throw new DOMException('The input contains a non-cloneable value', 'DataCloneError');
  if (value === null || typeof value !== 'object') return value;
  if (seen.has(value)) return seen.get(value);
  if (value instanceof Date) {
    const out = new Date(Date.prototype.getTime.call(value));
    seen.set(value, out);
    return out;
  }
  if (typeof SharedArrayBuffer === 'function' && value instanceof SharedArrayBuffer) {
    seen.set(value, value);
    return value;
  }
  if (value instanceof RegExp) {
    const out = new RegExp(value.source, value.flags);
    seen.set(value, out);
    return out;
  }
  if (value instanceof Map) {
    const out = new Map<unknown, unknown>();
    seen.set(value, out);
    let work = 0;
    for (const [key, item] of value) {
      out.set(yield* copyCalcInputSteps(key, seen), yield* copyCalcInputSteps(item, seen));
      if (++work % 4096 === 0) yield;
    }
    return out;
  }
  if (value instanceof Set) {
    const out = new Set<unknown>();
    seen.set(value, out);
    let work = 0;
    for (const item of value) {
      out.add(yield* copyCalcInputSteps(item, seen));
      if (++work % 4096 === 0) yield;
    }
    return out;
  }
  if (value instanceof ArrayBuffer) {
    const out = new ArrayBuffer(value.byteLength);
    seen.set(value, out);
    const source = new Uint8Array(value),
      target = new Uint8Array(out);
    for (let i = 0; i < source.length; i += 65536) {
      target.set(source.subarray(i, i + 65536), i);
      yield;
    }
    return out;
  }
  if (ArrayBuffer.isView(value)) {
    if (!(value.buffer instanceof ArrayBuffer)) return value; // Explicit shared storage stays shared.
    const buffer = (yield* copyCalcInputSteps(value.buffer, seen)) as ArrayBuffer;
    const out =
      value instanceof DataView
        ? new DataView(buffer, value.byteOffset, value.byteLength)
        : new (
            value.constructor as {
              new (buffer: ArrayBuffer, offset: number, length: number): ArrayBufferView;
            }
          )(buffer, value.byteOffset, (value as unknown as { length: number }).length);
    seen.set(value, out);
    return out;
  }
  if (Array.isArray(value)) {
    const out = new Array<unknown>(value.length);
    seen.set(value, out);
    for (let i = 0; i < value.length; i++) {
      if (i in value) out[i] = yield* copyCalcInputSteps(value[i], seen);
      if ((i + 1) % 4096 === 0) yield;
    }
    return out;
  }
  const out: Record<string, unknown> = {};
  seen.set(value, out);
  let work = 0;
  for (const key of Object.keys(value)) {
    out[key] = yield* copyCalcInputSteps((value as Record<string, unknown>)[key], seen);
    if (++work % 4096 === 0) yield;
  }
  return out;
}

/** Copy private calc inputs in cancellable slices. @experimental */
export async function copyCalcInput<T>(
  input: T,
  signal: AbortSignal,
  environment: CalcHandlerOptions = {},
): Promise<T> {
  const pause = environment.pause ?? createCalcPause(),
    now = environment.now ?? (() => performance.now()),
    steps = copyCalcInputSteps(input);
  try {
    while (true) {
      const started = now();
      let step: IteratorResult<unknown, unknown>;
      do {
        signal.throwIfAborted();
        step = steps.next();
      } while (!step.done && now() - started < 8);
      signal.throwIfAborted();
      if (step.done) return step.value as T;
      await pause();
    }
  } finally {
    steps.return(undefined);
  }
}
