/** Pure scale reconstruction for serialized calc inputs; no plugin registry or render dependencies. */
import { buildScale } from './scales/factory.ts';
import { numericBuiltins } from './scales/numeric-builtins.ts';
import type { Scale, ScaleOptions } from './scales/types.ts';

/** Whether an axis mapping is reproducible from a type name alone. @experimental */
export function isWorkerScaleType(type: unknown): boolean {
  return (
    typeof type === 'string' &&
    (['linear', 'log', 'date', 'category', 'multicategory'].includes(type) ||
      numericBuiltins.some((item) => item.type === type))
  );
}
/** Rebuild one of the eight built-in mappings. Custom plugins stay in the main-thread context. @experimental */
export function createWorkerScale(options: ScaleOptions): Scale {
  const definition = numericBuiltins.find((item) => item.type === options.type);
  if (options.definition || !isWorkerScaleType(options.type)) {
    throw new TypeError(`Scale cannot be reconstructed in a worker: ${options.type}`);
  }
  return buildScale(options, definition);
}
/** Native date/linear breaks for serialized axes. Registered mappings are reconstructed on the page. @experimental */
export { createBreakMap as createWorkerBreakMap } from './scales/break-engine.ts';
export type {
  Scale,
  ScaleOptions,
  BuiltinAxisType,
  NativeAxisType,
  AxisType,
} from './scales/types.ts';
export type { BreakMap, BreakMapOptions, RangeBreakInput } from './scales/break-engine.ts';
export type { NumericScaleModule, ScaleTickContext } from './scales/registry.ts';
export type { NormalizedRangeBreak } from './scales/break-engine.ts';

export { isArrayLike } from './data/array-like.ts';
export { cleanNumber, dateToMs, isBuiltinScale } from './scales/factory.ts';
export { autoTicks, parseDtick, roundUp } from './scales/format.ts';
export { alignPeriod } from './scales/period.ts';
export { formatDate } from './data/dates.ts';
export { expandRange } from './scales/range.ts';
export type { FullTrace, FullLayout } from './defaults/types.ts';
export type { Dtick } from './scales/format.ts';
