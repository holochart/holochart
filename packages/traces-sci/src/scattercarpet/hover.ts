/**
 * `scattercarpet` hover, event data and description (CHART-11), following plotly.js
 * `scattercarpet/hover.js`: labels read `a` and `b` under the names of the carpet's axes, `y`, then
 * the text. Unlike Plotly, values are written as on the axes, not with three decimals.
 */
import type { FullLayout, FullTrace } from '@mk7s/holochart-core';
import {
  accessibleText,
  countText,
  formatAxisValue,
  traceNameText,
  type DescribeContext,
  type HoverContext,
  type HoverPoint,
  type HoverQuery,
  type TraceDescription,
} from '@mk7s/holochart-runtime';
import type { ScatterCalc } from '@mk7s/holochart-traces-basic';
import { parameterFormatter, parameterScale } from '../carpet/calc.ts';
import { hoverFlags } from '../polar/point-fields.ts';
import { planarScatterParts } from '../scatterpolar/defaults.ts';
import type { ScattercarpetCalc } from './calc.ts';

type Letter = 'a' | 'b';
const LETTERS: readonly Letter[] = ['a', 'b'];

/** Writes values of one parameter as its axis does, without the prefix of the labels along it. */
function reader(
  { trace, calc }: NonNullable<ScattercarpetCalc['carpet']>,
  letter: Letter,
  fullLayout: FullLayout,
): (v: unknown) => string {
  const { labelsuffix } = trace[`${letter}axis`] as { labelsuffix?: string };
  const formatter = parameterFormatter(trace, letter, calc.grid![letter], fullLayout);
  const scale = parameterScale(trace, letter);
  return (v) => {
    const l = scale.d2l(v);
    return Number.isFinite(l) ? formatter.label(l, true).text + (labelsuffix ?? '') : '';
  };
}

const valueOf = (trace: FullTrace, letter: Letter, i: number): unknown =>
  (trace[letter] as ArrayLike<unknown>)[i];

/** What hover calls an axis: its label prefix without the equals sign, or its title. */
function axisName(carpet: FullTrace, letter: Letter): string {
  const { labelprefix, title } = carpet[`${letter}axis`] as {
    labelprefix?: string;
    title?: { text?: string };
  };
  return labelprefix?.replace(/ = $/, '') || title?.text || letter;
}

export function scattercarpetHoverPoints(
  calc: ScattercarpetCalc,
  trace: FullTrace,
  query: HoverQuery,
  ctx: HoverContext,
): HoverPoint[] {
  const carpet = calc.carpet;
  if (!carpet?.calc.grid) return [];
  const hit = (on: ScatterCalc, hoveron: string) =>
    planarScatterParts.hoverPoints(on, { ...trace, hoveron }, query, ctx);
  const flags = String(trace['hoveron']);
  const found = flags.includes('points') ? hit(calc, 'points') : [];
  if (found.length === 0) return flags.includes('fills') ? hit(calc.every ?? calc, 'fills') : [];
  return found.map(({ x: _x, y: _y, ...point }) => {
    const i = point.pointIndex;
    const y = calc.y[i]!;
    const parts = hoverFlags(trace, i, ['a', 'b', 'text']);
    const labels = {} as Record<Letter, string>;
    const lines: string[] = [];
    for (const k of LETTERS) {
      labels[k] = reader(carpet, k, ctx.fullLayout)(valueOf(trace, k, i));
      if (parts.includes(k)) lines.push(`${axisName(carpet.trace, k)}: ${labels[k]}`);
    }
    lines.push(`y: ${formatAxisValue(ctx.yaxis, y)}`);
    if (parts.includes('text') && point.text) lines.push(point.text);
    return {
      ...point,
      y: ctx.yaxis ? ctx.yaxis.scale.l2d(y) : y,
      fields: { ...point.fields, ...scattercarpetEventData(calc, trace, i) },
      labels,
      hoverText: lines.join('<br>'),
    };
  });
}

/** `a` and `b` of point `i` (Plotly's event data). */
export function scattercarpetEventData(
  _calc: ScattercarpetCalc,
  trace: FullTrace,
  i: number,
): Record<Letter, unknown> {
  return { a: valueOf(trace, 'a', i), b: valueOf(trace, 'b', i) };
}

/** The accessible description: the point count, the range of `a`, `b` and y, and a table. */
export function describeScattercarpet(ctx: DescribeContext<ScattercarpetCalc>): TraceDescription {
  const { trace, calc, index, maxRows, yaxis, fullLayout } = ctx;
  const { carpet, length } = calc;
  const kind = /lines/.test(String(trace['mode'])) ? 'carpet line' : 'carpet scatter';
  const name = traceNameText(trace['name'], index);
  const title = `${kind[0]!.toUpperCase()}${kind.slice(1)} "${name}"`;
  if (!carpet?.calc.grid) return { kind, summary: `${title}: no carpet to be on.` };
  const shown = Array.from({ length }, (_, i) => i).filter((i) => Number.isFinite(calc.y[i]!));
  const columns = LETTERS.map((k) => {
    const read = reader(carpet, k, fullLayout);
    const scale = parameterScale(carpet.trace, k);
    const axis = carpet.trace[`${k}axis`] as { title?: { text?: unknown } };
    return {
      name: accessibleText(axis.title?.text) || k,
      value: (i: number) => scale.d2l(valueOf(trace, k, i)),
      text: (i: number) => read(valueOf(trace, k, i)),
    };
  });
  columns.push({
    name: accessibleText((yaxis?.full['title'] as { text?: unknown } | undefined)?.text) || 'y',
    value: (i) => calc.y[i]!,
    text: (i) => (Number.isFinite(calc.y[i]!) ? formatAxisValue(yaxis, calc.y[i]!) : ''),
  });
  let summary = `${title}: ${countText(length, 'point')}.`;
  if (shown.length > 0) {
    const ranges = columns.map(({ name: column, value, text }) => {
      const sorted = [...shown].sort((p, q) => value(p) - value(q));
      return `${column} ${text(sorted[0]!)} to ${text(sorted.at(-1)!)}`;
    });
    summary += ` ${ranges.join(', ')}.`;
  }
  if (shown.length < length) {
    summary += ` ${countText(length - shown.length, 'point')} outside the carpet or without a value.`;
  }
  const row = (i: number): string[] => columns.map(({ text }) => text(i));
  const rows = Array.from({ length: Math.min(length, maxRows) }, (_, i) => row(i));
  return {
    kind,
    summary,
    table: { caption: name, columns: columns.map((c) => c.name), rows, total: length, row },
  };
}
