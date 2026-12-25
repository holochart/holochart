/**
 * `scatterternary` defaults and calc (CHART-3), following plotly.js `scatterternary/defaults.js`
 * and `calc.js`: a component left out is what the other two leave of the sum, and every point is
 * scaled to the subplot's `sum`.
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
import { ternaryOf, type TernaryCalc } from '../ternary/cross-trace.ts';
import { COMPONENTS, type Component } from '../ternary/subplot.ts';
import { scatterternaryAttributes } from './attributes.ts';

export function supplyScatterternaryDefaults(
  traceIn: Readonly<Record<string, unknown>>,
  traceOut: FullTrace,
  ctx: TraceDefaultsContext,
): void {
  ctx.coerce('subplot');
  const lengths = COMPONENTS.map((k) => ctx.coerce(k))
    .filter(isArrayLike)
    .map((v) => v.length);
  const len = lengths.length < 2 ? 0 : Math.min(...lengths);
  if (len === 0) {
    traceOut.visible = false;
    return;
  }
  traceOut['_length'] = len;
  ctx.coerce('sum');
  supplyPlanarScatterDefaults(traceIn, traceOut, ctx, scatterternaryAttributes, len);
  if (/markers|text/.test(String(traceOut['mode']))) ctx.coerce('cliponaxis');
}

export function calcScatterternary(trace: FullTrace, ctx: CalcContext): TernaryCalc {
  const length = Number(trace['_length']) || 0;
  const layout = ctx.fullLayout[ternaryOf(trace)] as { sum?: number } | undefined;
  const target = layout?.sum || 1;
  const given = Number(trace['sum']) || target;
  const missing = COMPONENTS.find((k) => !isArrayLike(trace[k]));
  const read = (k: Component): Float64Array => {
    const values = trace[k] as ArrayLike<unknown>;
    return Float64Array.from({ length }, (_, i) => (k === missing ? 0 : cleanNumber(values[i])));
  };
  const coords = { a: read('a'), b: read('b'), c: read('c'), length };
  for (let i = 0; i < length; i++) {
    const known = coords.a[i]! + coords.b[i]! + coords.c[i]!;
    if (missing) coords[missing][i] = given - known;
    const scale = target / (missing ? given : known);
    // An empty point (0, 0, 0) has no place.
    for (const k of COMPONENTS) {
      coords[k][i] = Number.isFinite(scale) ? coords[k][i]! * scale : NaN;
    }
  }
  return { coords, subplot: undefined, ...planarMarkers(trace, ctx, coords.a, coords.c) };
}
