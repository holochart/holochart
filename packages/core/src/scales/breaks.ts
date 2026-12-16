/** Registry-aware range-break facade; analytic mapping lives in break-engine.ts. */
import { scales } from './registry.ts';
import { createScale } from './scale.ts';
import {
  createBreakMap as buildBreakMap,
  normalizeRangeBreak as normalizeBreak,
  rawRange,
} from './break-engine.ts';
import type { AxisType, Scale } from './types.ts';
import type { BreakMapOptions, RangeBreakInput } from './break-engine.ts';
export type {
  RangeBreakInput,
  NormalizedRangeBreak,
  BreakMapOptions,
  BreakMap,
} from './break-engine.ts';
export { rawRange } from './break-engine.ts';
function captured(type: AxisType, options: BreakMapOptions): BreakMapOptions {
  const definition = options.definition ?? scales.get(type);
  return definition ? { ...options, definition } : options;
}
/** Normalize a break using a captured or registered mapping. @internal */
export function normalizeRangeBreak(
  input: RangeBreakInput,
  type: AxisType,
  options: BreakMapOptions = {},
) {
  return normalizeBreak(input, type, captured(type, options));
}
/** Build compressed linear space, preserving registered mapping definitions. @internal */
export function createBreakMap(
  breaks: readonly RangeBreakInput[] | undefined,
  type: AxisType,
  options: BreakMapOptions = {},
) {
  return buildBreakMap(breaks, type, captured(type, options));
}
/** The scale's uncompressed mapping, retaining its captured definition. @internal */
export function rawScale(scale: Scale): Scale {
  const breaks = scale.breaks;
  if (breaks === undefined) return scale;
  return createScale({
    type: scale.type,
    ...(scale.definition ? { definition: scale.definition } : {}),
    range: rawRange(breaks, scale.range),
    length: scale.length,
  });
}
