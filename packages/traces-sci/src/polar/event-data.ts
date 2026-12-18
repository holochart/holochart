import type { FullTrace } from '@mk7s/holochart-core';
import type { PolarCalc } from './cross-trace.ts';
import { polarPointFields } from './point-fields.ts';

/** `r` / `theta` of point `i` for selection events (`SyncTraceModule.eventData`). */
export function polarEventData(
  calc: PolarCalc,
  trace: FullTrace,
  i: number,
): Readonly<Record<string, unknown>> {
  const sp = calc.subplot;
  return sp ? polarPointFields(trace, i, sp, calc.coords.r[i]!, calc.coords.theta[i]!).fields : {};
}
