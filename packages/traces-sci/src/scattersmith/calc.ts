/**
 * `scattersmith` defaults and calc (CHART-11), following plotly.js `scattersmith/defaults.js` and
 * `calc.js`.
 */
import {
  cleanNumber,
  isArrayLike,
  type FullTrace,
  type TraceDefaultsContext,
} from '@mk7s/holochart-core';
import type { CalcContext } from '@mk7s/holochart-runtime';
import { planarMarkers } from '../scatterpolar/calc.ts';
import { supplyPlanarScatterDefaults } from '../scatterpolar/defaults.ts';
import type { SmithCalc } from '../smith/cross-trace.ts';
import { scattersmithAttributes } from './attributes.ts';

export function supplyScattersmithDefaults(
  traceIn: Readonly<Record<string, unknown>>,
  traceOut: FullTrace,
  ctx: TraceDefaultsContext,
): void {
  ctx.coerce('subplot');
  const real = ctx.coerce('real');
  const imag = ctx.coerce('imag');
  const len = isArrayLike(real) && isArrayLike(imag) ? Math.min(real.length, imag.length) : 0;
  if (len === 0) {
    traceOut.visible = false;
    return;
  }
  traceOut['_length'] = len;
  supplyPlanarScatterDefaults(traceIn, traceOut, ctx, scattersmithAttributes, len);
  if (/markers|text/.test(String(traceOut['mode']))) ctx.coerce('cliponaxis');
}

export function calcScattersmith(trace: FullTrace, ctx: CalcContext): SmithCalc {
  const length = Number(trace['_length']) || 0;
  const read = (values: unknown): Float64Array =>
    Float64Array.from({ length }, (_, i) => cleanNumber((values as ArrayLike<unknown>)[i]));
  const coords = { real: read(trace['real']), imag: read(trace['imag']), length };
  return {
    coords,
    subplot: undefined,
    ...planarMarkers(trace, ctx, coords.real, coords.imag),
  };
}
