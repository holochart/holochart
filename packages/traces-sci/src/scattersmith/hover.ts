/**
 * `scattersmith` hover, event data and description (CHART-11), following plotly.js
 * `scattersmith/hover.js`: labels read `real: …` and `imag: …`, then the text.
 */
import type { FullTrace } from '@mk7s/holochart-core';
import {
  accessibleText,
  countText,
  traceNameText,
  type DescribeContext,
  type HoverContext,
  type HoverPoint,
  type HoverQuery,
  type TraceDescription,
} from '@mk7s/holochart-runtime';
import { hoverFlags } from '../polar/point-fields.ts';
import { planarHoverPoints } from '../scatterpolar/hover.ts';
import type { SmithCalc } from '../smith/cross-trace.ts';
import type { Part } from '../smith/subplot.ts';

const PARTS: readonly Part[] = ['real', 'imag'];

export function scattersmithHoverPoints(
  calc: SmithCalc,
  trace: FullTrace,
  query: HoverQuery,
  ctx: HoverContext,
): HoverPoint[] {
  const { subplot: sp, coords } = calc;
  if (!sp) return [];
  const at = query.frame?.id === sp.id ? query.coordinates : undefined;
  return planarHoverPoints(calc, trace, query, ctx, at && sp.at(at.real!, at.imag!), (i, text) => {
    const shown = hoverFlags(trace, i, ['real', 'imag', 'text']);
    const labels = {
      real: sp.label('real', coords.real[i]!),
      imag: sp.label('imag', coords.imag[i]!),
    };
    const lines = PARTS.filter((k) => shown.includes(k)).map((k) => `${k}: ${labels[k]}`);
    if (shown.includes('text') && text) lines.push(text);
    return {
      fields: scattersmithEventData(calc, trace, i),
      labels,
      hoverText: lines.join('<br>'),
    };
  });
}

/** The parts of point `i` (Plotly's event data). */
export function scattersmithEventData(
  { coords }: SmithCalc,
  _trace: FullTrace,
  i: number,
): Record<Part, number | undefined> {
  return { real: coords.real[i], imag: coords.imag[i] };
}

/** The accessible description: the point count, the range of each part, a table. */
export function describeSmith(ctx: DescribeContext<SmithCalc>): TraceDescription {
  const { trace, index, maxRows } = ctx;
  const { coords, subplot: sp } = ctx.calc;
  const { length: n } = coords;
  const kind = /lines/.test(String(trace['mode'])) ? 'Smith chart line' : 'Smith chart scatter';
  const name = traceNameText(trace['name'], index);
  const format = (k: Part, v: number): string => (sp ? sp.label(k, v) : String(v));
  let summary = `${kind} "${name}": ${countText(n, 'point')}.`;
  const valid = Array.from({ length: n }, (_, i) => i).filter((i) =>
    Number.isFinite(coords.real[i]! + coords.imag[i]!),
  );
  if (valid.length > 0) {
    const ranges = PARTS.map((k) => {
      const values = valid.map((i) => coords[k][i]!).sort((p, q) => p - q);
      return `${k} ${format(k, values[0]!)} to ${format(k, values.at(-1)!)}`;
    });
    summary += ` ${ranges.join(', ')}.`;
  }
  if (valid.length < n) summary += ` ${countText(n - valid.length, 'point')} without a value.`;
  const { text } = trace;
  const hasText = Array.isArray(text);
  const row = (i: number): string[] => [
    ...PARTS.map((k) => format(k, coords[k][i]!)),
    ...(hasText ? [accessibleText((text as unknown[])[i])] : []),
  ];
  const rows = Array.from({ length: Math.min(n, maxRows) }, (_, i) => row(i));
  const columns = hasText ? [...PARTS, 'text'] : PARTS;
  return { kind, summary, table: { caption: name, columns, rows, total: n, row } };
}
