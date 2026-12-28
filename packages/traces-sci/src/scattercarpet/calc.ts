/**
 * `scattercarpet` defaults and calc (CHART-11), following plotly.js `scattercarpet/defaults.js` and
 * `calc.js`. A trace finds its carpet once every trace has its defaults, and its points once the
 * carpet has its grid (`crossTraceCalc`).
 */
import { isArrayLike, type FullTrace, type TraceDefaultsContext } from '@mk7s/holochart-core';
import type { CalcContext, CrossTraceEntry } from '@mk7s/holochart-runtime';
import type { ScatterCalc } from '@mk7s/holochart-traces-basic';
import { parameterScale, type CarpetCalc } from '../carpet/calc.ts';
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
export interface ScattercarpetCalc extends ScatterCalc {
  /** The carpet its points were placed on. */
  carpet?: { readonly trace: FullTrace; readonly calc: CarpetCalc } | undefined;
  /** With the points outside the carpet, for lines and fills. Unset if there are none. */
  every?: ScatterCalc | undefined;
}

/** The carpet of each trace on one. */
const CARPETS = new WeakMap<FullTrace, FullTrace>();

export const carpetOf = (trace: FullTrace): FullTrace | undefined => CARPETS.get(trace);

/** Give the traces on a carpet that carpet, and its axes. */
export function linkCarpets(fullData: readonly FullTrace[]): void {
  const carpets = fullData.filter((t) => t.type === 'carpet');
  for (const trace of fullData) {
    if (trace.type !== 'scattercarpet') continue;
    const carpet = carpets.find((c) => c['carpet'] === trace['carpet']) ?? carpets[0];
    if (!carpet) continue;
    CARPETS.set(trace, carpet);
    trace['xaxis'] = carpet['xaxis'];
    trace['yaxis'] = carpet['yaxis'];
  }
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
  };
}

/** Put the points of a trace on its carpet. */
function place(calc: ScattercarpetCalc, trace: FullTrace): void {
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

/**
 * Place the points of the traces on the carpets of a subplot, and link `fill: 'tonext'` to the trace
 * before. Returns the traces that must be drawn again.
 */
export function placeOnCarpets(entries: readonly CrossTraceEntry[]): number[] {
  const changed: number[] = [];
  let before: CrossTraceEntry<ScattercarpetCalc> | undefined;
  for (const entry of entries as readonly CrossTraceEntry<ScattercarpetCalc>[]) {
    const { trace, calc, index } = entry;
    if (trace.type !== 'scattercarpet') continue;
    const found = entries.find((e) => e.trace === carpetOf(trace)) as
      CrossTraceEntry<CarpetCalc> | undefined;
    const moved = !calc.all || calc.carpet?.calc !== found?.calc;
    calc.carpet = found && { trace: found.trace, calc: found.calc };
    if (moved) place(calc, trace);
    const filled = calc.every ?? calc;
    const linked = filled.link?.previous;
    const next =
      trace['fill'] === 'tonext' && before
        ? { ...before, calc: before.calc.every ?? before.calc }
        : undefined;
    filled.link = { first: !before, ...(next && { previous: next }) };
    if (moved || linked?.calc.x !== next?.calc.x || linked?.trace !== next?.trace) {
      changed.push(index);
    }
    before = entry;
  }
  return changed;
}
