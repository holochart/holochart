/**
 * `scatterternary` hover, event data and description (CHART-3), following plotly.js
 * `scatterternary/hover.js`: labels read the text, then the three components under the titles of
 * their axes.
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
import type { TernaryCalc } from '../ternary/cross-trace.ts';
import { COMPONENTS, type Component, type TernarySubplot } from '../ternary/subplot.ts';

/** What hover calls an axis: its default title, or its letter when the figure titles it. */
export function componentName(sp: TernarySubplot, k: Component): string {
  const letter = k.toUpperCase();
  const { text } = (sp.axis(k)['title'] ?? {}) as { text?: unknown };
  const dflt = `Component ${letter}`;
  return text === dflt ? dflt : letter;
}

export function scatterternaryHoverPoints(
  calc: TernaryCalc,
  trace: FullTrace,
  query: HoverQuery,
  ctx: HoverContext,
): HoverPoint[] {
  const { subplot: sp, coords } = calc;
  if (!sp) return [];
  const at = query.frame?.id === sp.id ? query.coordinates : undefined;
  return planarHoverPoints(
    calc,
    trace,
    query,
    ctx,
    at && sp.at((at.a! - sp.min.a) / sp.span, (at.c! - sp.min.c) / sp.span),
    (i, text) => {
      const parts = hoverFlags(trace, i, ['a', 'b', 'c', 'text']);
      const labels = {} as Record<Component, string>;
      const lines = parts.includes('text') && text ? [text] : [];
      for (const k of COMPONENTS) {
        labels[k] = sp.label(k, coords[k][i]!);
        if (parts.includes(k)) lines.push(`${componentName(sp, k)}: ${labels[k]}`);
      }
      return {
        fields: scatterternaryEventData(calc, trace, i),
        labels,
        hoverText: lines.join('<br>'),
      };
    },
  );
}

/** `a`, `b` and `c` of point `i`, scaled to the subplot's `sum` (Plotly's event data). */
export function scatterternaryEventData(
  { coords }: TernaryCalc,
  _trace: FullTrace,
  i: number,
): Record<Component, number | undefined> {
  return { a: coords.a[i], b: coords.b[i], c: coords.c[i] };
}

/** The accessible description: the point count, the range of each component, a table. */
export function describeTernary(ctx: DescribeContext<TernaryCalc>): TraceDescription {
  const { trace, index, maxRows } = ctx;
  const { coords, subplot: sp } = ctx.calc;
  const { length: n } = coords;
  const mode = String(trace['mode']);
  const kind = /lines/.test(mode) ? 'ternary line' : 'ternary scatter';
  const name = traceNameText(trace['name'], index);
  const format = (k: Component, v: number): string => (sp ? sp.label(k, v) : String(v));
  const names = COMPONENTS.map((k) => {
    const { text } = (sp?.axis(k)['title'] ?? {}) as { text?: unknown };
    return accessibleText(text) || k;
  });
  let summary = `${kind[0]!.toUpperCase()}${kind.slice(1)} "${name}": ${countText(n, 'point')}.`;
  const valid = coords.a.filter((_, i) =>
    Number.isFinite(coords.a[i]! + coords.b[i]! + coords.c[i]!),
  );
  if (valid.length > 0) {
    const ranges = COMPONENTS.map((k, j) => {
      const values = [...coords[k]].filter(Number.isFinite).sort((p, q) => p - q);
      return `${names[j]} ${format(k, values[0]!)} to ${format(k, values.at(-1)!)}`;
    });
    summary += ` ${ranges.join(', ')}.`;
  }
  if (valid.length < n) summary += ` ${countText(n - valid.length, 'point')} without a value.`;
  const { text } = trace;
  const hasText = Array.isArray(text);
  const row = (i: number): string[] => [
    ...COMPONENTS.map((k) => format(k, coords[k][i]!)),
    ...(hasText ? [accessibleText((text as unknown[])[i])] : []),
  ];
  const rows = Array.from({ length: Math.min(n, maxRows) }, (_, i) => row(i));
  const columns = hasText ? [...names, 'text'] : names;
  return { kind, summary, table: { caption: name, columns, rows, total: n, row } };
}
