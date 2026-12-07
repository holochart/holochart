import { CALC_CHUNK } from './steps.ts';
type Dense = Float64Array | Uint32Array;
interface Constructor<T extends Dense> {
  new (length: number): T;
}

/** Fixed pages keep large path growth from copying the entire list in one fallback step. */
export class ContourList {
  readonly #pages: Float64Array[] = [];
  length = 0;
  get(at: number): number {
    return this.#pages[Math.floor(at / CALC_CHUNK)]![at % CALC_CHUNK]!;
  }
  push(...values: number[]): void {
    for (const value of values) {
      const page = Math.floor(this.length / CALC_CHUNK);
      this.#pages[page] ??= new Float64Array(CALC_CHUNK);
      this.#pages[page]![this.length++ % CALC_CHUNK] = value;
    }
  }
  *finish<T extends Dense>(type: Constructor<T>, length = this.length): Generator<void, T, void> {
    const out = new type(length);
    for (let i = 0; i < length; i += CALC_CHUNK) {
      out.set(
        this.#pages[Math.floor(i / CALC_CHUNK)]!.subarray(0, Math.min(CALC_CHUNK, length - i)),
        i,
      );
      yield;
    }
    return out;
  }
}

export function* copyContourNumbers<T extends Dense>(
  values: ArrayLike<number>,
  type: Constructor<T>,
  length = values.length,
): Generator<void, T, void> {
  const out = new type(length);
  for (let i = 0; i < length; i++) {
    out[i] = values[i]!;
    if ((i + 1) % CALC_CHUNK === 0) yield;
  }
  return out;
}
