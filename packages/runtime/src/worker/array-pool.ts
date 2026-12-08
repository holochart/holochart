/** Numeric scratch storage; returned calcdata must keep its own buffers. @experimental */
export type CalcArray = Float64Array | Float32Array | Int32Array | Uint32Array | Uint8Array;
/** A numeric typed-array constructor. @experimental */
export interface CalcArrayConstructor<T extends CalcArray> {
  new (length: number): T;
}
/** Bounds on cached storage, excluding scratch currently borrowed by active jobs. @experimental */
export interface CalcArrayPoolOptions {
  readonly maxBytes?: number;
  readonly maxArrays?: number;
}
/** Allocation evidence and bounded cached memory. @experimental */
export interface CalcArrayPoolStats {
  readonly cachedBytes: number;
  readonly cachedArrays: number;
  readonly borrowedArrays: number;
  readonly allocations: number;
  readonly reuses: number;
}
/** A request's private scratch arrays; never shared with another active request. @experimental */
export interface CalcScratch {
  /** Zeroed by default. Set zero=false only if every element is overwritten before reading. */
  array<T extends CalcArray>(type: CalcArrayConstructor<T>, length: number, zero?: boolean): T;
}

/** Exact type/length reuse, bounded per handler and released when the handler is disposed. @experimental */
export class CalcArrayPool {
  readonly #maxBytes: number;
  readonly #maxArrays: number;
  readonly #cache = new Map<
    CalcArrayConstructor<CalcArray>,
    Map<number, { array: CalcArray; bytes: number }[]>
  >();
  #cachedBytes = 0;
  #cachedArrays = 0;
  #borrowedArrays = 0;
  #allocations = 0;
  #reuses = 0;
  #disposed = false;

  constructor(options: CalcArrayPoolOptions = {}) {
    this.#maxBytes = options.maxBytes ?? 4 * 1024 * 1024;
    this.#maxArrays = options.maxArrays ?? 128;
    if (
      !Number.isSafeInteger(this.#maxBytes) ||
      this.#maxBytes < 0 ||
      !Number.isSafeInteger(this.#maxArrays) ||
      this.#maxArrays < 0
    )
      throw new RangeError('Calc pool limits must be nonnegative safe integers');
  }

  get stats(): CalcArrayPoolStats {
    return {
      cachedBytes: this.#cachedBytes,
      cachedArrays: this.#cachedArrays,
      borrowedArrays: this.#borrowedArrays,
      allocations: this.#allocations,
      reuses: this.#reuses,
    };
  }

  /** @internal */
  get disposed(): boolean {
    return this.#disposed;
  }

  /** One ownership scope. Escape buffers belong to returned results and must never be cached. */
  scope(): CalcScratch & { release(escape?: readonly ArrayBuffer[]): void } {
    const borrowed: { type: CalcArrayConstructor<CalcArray>; array: CalcArray; bytes: number }[] =
      [];
    let released = false;
    return {
      array: <T extends CalcArray>(
        type: CalcArrayConstructor<T>,
        length: number,
        zero = true,
      ): T => {
        if (released || this.#disposed) throw new Error('Calc scratch scope is disposed');
        if (!Number.isSafeInteger(length) || length < 0)
          throw new RangeError('Calc array length must be a nonnegative safe integer');
        const sizes = this.#cache.get(type);
        const bin = sizes?.get(length);
        const cached = bin?.pop();
        let array = cached?.array as T | undefined;
        if (cached) {
          this.#cachedArrays--;
          this.#cachedBytes -= cached.bytes;
          if (bin!.length === 0) sizes!.delete(length);
          if (sizes!.size === 0) this.#cache.delete(type);
          if (array!.byteLength !== cached.bytes || array!.buffer.byteLength !== cached.bytes)
            array = undefined;
          else {
            this.#reuses++;
            if (zero) array!.fill(0);
          }
        }
        if (!array) {
          array = new type(length);
          this.#allocations++;
        }
        borrowed.push({ type, array, bytes: array.byteLength });
        this.#borrowedArrays++;
        return array;
      },
      release: (escape = []) => {
        if (released) return;
        released = true;
        const escaped = new Set(escape);
        for (const { type, array, bytes } of borrowed.splice(0)) {
          this.#borrowedArrays--;
          if (
            this.#disposed ||
            bytes === 0 ||
            array.byteLength !== bytes ||
            array.byteOffset !== 0 ||
            !(array.buffer instanceof ArrayBuffer) ||
            array.buffer.byteLength !== bytes ||
            escaped.has(array.buffer as ArrayBuffer) ||
            this.#cachedArrays >= this.#maxArrays ||
            this.#cachedBytes + bytes > this.#maxBytes
          )
            continue;
          let sizes = this.#cache.get(type);
          if (!sizes) this.#cache.set(type, (sizes = new Map()));
          let bin = sizes.get(array.length);
          if (!bin) sizes.set(array.length, (bin = []));
          bin.push({ array, bytes });
          this.#cachedArrays++;
          this.#cachedBytes += bytes;
        }
      },
    };
  }

  /** Retire this handler's cache; outstanding scopes discard their arrays when closed. */
  dispose(): void {
    this.#disposed = true;
    this.#cache.clear();
    this.#cachedArrays = this.#cachedBytes = 0;
  }
}
