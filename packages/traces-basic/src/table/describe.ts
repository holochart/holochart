/**
 * Accessible description of a `table` (plan E17.1, E9.13): the header and the cells as plain text,
 * in display order, formatted exactly as drawn (prefix, d3 `format`, suffix; tags stripped), for
 * the runtime's visually hidden `<table>` (screen readers, copy and paste). Only the first
 * `ctx.maxRows` rows are built up front, so describing a 100k-row table stays cheap; `total` tells
 * the runtime how many there are and `row` formats any other on demand (E17.3).
 */
import type { FullTrace } from '@mk7s/holochart-core';
import {
  accessibleText,
  countText,
  listText,
  traceNameText,
  type DescribeContext,
  type TraceDescription,
} from '@mk7s/holochart-runtime';
import type { TableCalc } from './calc.ts';
import { blockOf, cellText, type CellText } from './cells.ts';
import { cellValue } from './layout.ts';

/**
 * Plain text of a cell on one line: rich cells from their markup (tags stripped and entities
 * decoded in one pass, so `&lt;b&gt;` stays the text `<b>`), line breaks as spaces.
 */
/** @internal Exported for tests. */
export function plain(content: CellText): string {
  // Each line trimmed and joined by one space, as `/\s*\n\s*/g` would, without rescanning the
  // rest of the text from every space.
  return accessibleText(content.markup ?? content.text)
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '')
    .join(' ');
}

export function tableCellLabel(
  trace: FullTrace,
  calc: TableCalc,
  col: number,
  row: number,
): string {
  return plain(cellText(blockOf(trace, 'cells'), cellValue(calc, 'cells', col, row), col, row));
}

export function tableColumnLabel(trace: FullTrace, calc: TableCalc, col: number): string {
  const header = blockOf(trace, 'header');
  const parts: string[] = [];
  for (let r = 0; r < calc.headerRows; r++) {
    const text = plain(cellText(header, cellValue(calc, 'header', col, r), col, r));
    if (text) parts.push(text);
  }
  return parts.join(' ') || `Column ${col + 1}`;
}

/** The `table` trace's description: a summary and the table itself. */
export function describeTable(ctx: DescribeContext<TableCalc>): TraceDescription {
  const { trace, calc } = ctx;
  const columns = calc.order.map((col) => tableColumnLabel(trace, calc, col));
  const row = (r: number): string[] => calc.order.map((col) => tableCellLabel(trace, calc, col, r));
  const shown = Math.max(0, Math.min(calc.rowCount, ctx.maxRows));
  const rows: string[][] = [];
  for (let r = 0; r < shown; r++) rows.push(row(r));
  const name = traceNameText(trace.name, ctx.index);
  return {
    kind: 'table',
    summary: `Table "${name}": ${countText(columns.length, 'column')} (${listText(columns)}), ${countText(calc.rowCount, 'row')}.`,
    table: { caption: name, columns, rows, total: calc.rowCount, row },
  };
}
