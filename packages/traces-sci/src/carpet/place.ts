/**
 * What the traces on a carpet share (CHART-11): a trace finds its carpet once every trace has its
 * defaults, and its place once the carpet has its grid (`crossTraceCalc`). Pure.
 */
import type { FullTrace } from '@mk7s/holochart-core';
import type { CrossTraceEntry, TraceModule } from '@mk7s/holochart-runtime';
import type { CarpetCalc } from './calc.ts';

/** Put a trace on its carpet, which it wasn't on before if it `moved`. Says if it must be redrawn. */
export type PlaceOnCarpet<Calc> = (
  entry: CrossTraceEntry<Calc>,
  entries: readonly CrossTraceEntry[],
  moved: boolean,
) => boolean;

/** In the calcdata of a trace on a carpet. */
export interface OnCarpet {
  /** The carpet it was placed on. */
  carpet?: { readonly trace: FullTrace; readonly calc: CarpetCalc } | undefined;
  /** @internal */
  readonly place: PlaceOnCarpet<never>;
}

/** The carpet of each trace on one. */
const CARPETS = new WeakMap<FullTrace, FullTrace>();

/** The carpet of a trace on one, if the figure has any. */
export const carpetOf = (trace: FullTrace): FullTrace | undefined => CARPETS.get(trace);

/** Give the traces on a carpet that carpet, and its axes. */
export function linkCarpets(fullData: readonly FullTrace[]): void {
  const carpets = fullData.filter((t) => t.type === 'carpet');
  for (const trace of fullData) {
    if (!/.carpet$/.test(trace.type)) continue;
    const carpet = carpets.find((c) => c['carpet'] === trace['carpet']) ?? carpets[0];
    if (!carpet) continue;
    CARPETS.set(trace, carpet);
    trace['xaxis'] = carpet['xaxis'];
    trace['yaxis'] = carpet['yaxis'];
  }
}

/** Its positions are its carpet's: so is what they say about the axes. */
export const carpetHints: NonNullable<TraceModule['axisHints']> = (trace) => {
  const carpet = carpetOf(trace);
  return carpet?._module?.axisHints?.(carpet);
};

/** Place the traces on the carpets of a subplot. Returns those that must be drawn again. */
export function placeOnCarpets(entries: readonly CrossTraceEntry[]): number[] {
  const changed: number[] = [];
  for (const entry of entries) {
    const calc = entry.calc as OnCarpet;
    // Carpets are in the group too.
    if (!calc.place) continue;
    const found = entries.find((e) => e.trace === carpetOf(entry.trace)) as
      CrossTraceEntry<CarpetCalc> | undefined;
    const moved = !('carpet' in calc) || calc.carpet?.calc !== found?.calc;
    calc.carpet = found && { trace: found.trace, calc: found.calc };
    if (calc.place(entry as never, entries, moved)) changed.push(entry.index);
  }
  return changed;
}

/** The edge of a carpet, once around. */
export function carpetOutline({ a, b }: CarpetCalc): { x: Float64Array; y: Float64Array } {
  const [x, y] = (['x', 'y'] as const).map((k) => {
    // Each edge is a line of the grid, with a gap at its end.
    const side = (values: Float64Array): number[] => Array.from(values.subarray(0, -1));
    return Float64Array.from([
      ...side(b.start[k]),
      ...side(a.end[k]),
      ...side(b.end[k]).reverse(),
      ...side(a.start[k]).reverse(),
    ]);
  }) as [Float64Array, Float64Array];
  return { x, y };
}
