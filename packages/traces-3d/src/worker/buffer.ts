import type { CalcScratch } from '@mk7s/holochart-runtime/worker';
import { CALC_CHUNK } from './steps.ts';
type ArrayType = Float64Array | Uint32Array;
interface Constructor<T extends ArrayType> {
  new (length: number): T;
}

/** Fixed pages avoid copying a growing mesh during a fallback slice. */
export class CalcBuffer<T extends ArrayType> {
  readonly #pages: T[] = [];
  readonly #type: Constructor<T>;
  readonly #scratch: CalcScratch | undefined;
  constructor(type: Constructor<T>, scratch?: CalcScratch) {
    this.#type = type;
    this.#scratch = scratch;
  }
  set(value: number, at: number): void {
    const page = Math.floor(at / CALC_CHUNK);
    this.#pages[page] ??=
      this.#scratch?.array(this.#type, CALC_CHUNK, false) ?? new this.#type(CALC_CHUNK);
    this.#pages[page]![at % CALC_CHUNK] = value;
  }
  get(at: number): number {
    return this.#pages[Math.floor(at / CALC_CHUNK)]![at % CALC_CHUNK]!;
  }
  *finish(length: number): Generator<void, T, void> {
    const out = new this.#type(length);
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
