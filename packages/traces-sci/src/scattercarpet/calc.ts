/**
 * `scattercarpet` defaults and calc (CHART-11), following plotly.js `scattercarpet/defaults.js` and
 * `calc.js`. Its points get their place once the carpet has its grid (`../carpet/place.ts`).
 */
import { isArrayLike, type FullTrace, type TraceDefaultsContext } from '@mk7s/holochart-core';
import type { CalcContext, CrossTraceEntry } from '@mk7s/holochart-runtime';
import type { ScatterCalc } from '@mk7s/holochart-traces-basic';
import { parameterScale } from '../carpet/calc.ts';
import type { OnCarpet, PlaceOnCarpet } from '../carpet/place.ts';
import { planarMarkers } from '../scatterpolar/calc.ts';
import { supplyPlanarScatterDefaults } from '../scatterpolar/defaults.ts';
import { scattercarpetAttributes } from './attributes.ts';

/**
 * Scattercarpet calcdata: a scatter trace's, without the points outside the carpet.
 * @experimental
 * @example
 * ```ts
 * import type { ScattercarpetCalc } from '@mk7s/holochart';
 *
 * const place = ({ x, y }: ScattercarpetCalc, i: number) => [x[i], y[i]];
 * ```
 */
export interface ScattercarpetCalc extends ScatterCalc, OnCarpet {
  /** With the points outside the carpet, for lines and fills. Unset if there are none. */
  every?: ScatterCalc | undefined;
}

export function supplyScattercarpetDefaults(
  traceIn: Readonly<Record<string, unknown>>,
  traceOut: FullTrace,
  ctx: TraceDefaultsContext,
): void {
  ctx.coerce('carpet');
  const lengths = ['a', 'b'].map((k) => {
    const values = ctx.coerce(k);
    return isArrayLike(values) ? values.length : 0;
  });
  const length = Math.min(...lengths);
  if (length === 0) {
    traceOut.visible = false;
    return;
  }
  traceOut['_length'] = length;
  supplyPlanarScatterDefaults(traceIn, traceOut, ctx, scattercarpetAttributes, length);
}

export function calcScattercarpet(trace: FullTrace, ctx: CalcContext): ScattercarpetCalc {
  const length = Number(trace['_length']) || 0;
  const nowhere = new Float64Array(length).fill(NaN);
  return {
    x: nowhere,
    y: nowhere,
    length,
    errorX: undefined,
    errorY: undefined,
    ...planarMarkers(trace, ctx, nowhere, nowhere),
    place,
  };
}

/** Put the points of a trace on its carpet. */
function placePoints(calc: ScattercarpetCalc, trace: FullTrace): void {
  const grid = calc.carpet?.calc.grid;
  const all = {
    x: new Float64Array(calc.length).fill(NaN),
    y: new Float64Array(calc.length).fill(NaN),
  };
  let outside = 0;
  const shown = { x: all.x.slice(), y: all.y.slice() };
  if (grid) {
    const [a, b] = (['a', 'b'] as const).map((k) =>
      parameterScale(calc.carpet!.trace, k).d2lArray(trace[k] as ArrayLike<unknown>),
    ) as [Float64Array, Float64Array];
    for (let i = 0; i < calc.length; i++) {
      if (!Number.isFinite(a[i]! + b[i]!)) continue;
      [all.x[i], all.y[i]] = grid.point(a[i]!, b[i]!);
      if (grid.contains(a[i]!, b[i]!)) [shown.x[i], shown.y[i]] = [all.x[i]!, all.y[i]!];
      else outside++;
    }
  }
  Object.assign(calc, shown, { all });
  calc.every = outside > 0 ? { ...calc, ...all } : undefined;
}

/** Place a trace, and link `fill: 'tonext'` to the trace before. Says if it must be drawn again. */
const place: PlaceOnCarpet<ScattercarpetCalc> = ({ trace, calc, index }, entries, moved) => {
  if (moved) placePoints(calc, trace);
  const before = entries
    .filter((e) => e.trace.type === 'scattercarpet' && e.index < index)
    .at(-1) as CrossTraceEntry<ScattercarpetCalc> | undefined;
  const filled = calc.every ?? calc;
  const linked = filled.link?.previous;
  const next =
    trace['fill'] === 'tonext' && before
      ? { ...before, calc: before.calc.every ?? before.calc }
      : undefined;
  filled.link = { first: !before, ...(next && { previous: next }) };
  return moved || linked?.calc.x !== next?.calc.x || linked?.trace !== next?.trace;
};
