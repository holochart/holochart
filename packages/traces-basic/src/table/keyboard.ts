import type { FullTrace } from '@mk7s/holochart-core';
import type { KeyboardStops } from '@mk7s/holochart-runtime';
import type { TableCalc } from './calc.ts';
import { tableCellLabel, tableColumnLabel } from './describe.ts';

interface TableViewport {
  readonly anchor: (row: number, column: number) => { px: number; py: number } | undefined;
  readonly reveal: (row: number) => void;
}

/** The renderer keeps keyboard anchors aligned with the current virtualized window. */
export const tableViewports = new WeakMap<TableCalc, TableViewport>();

export function tableKeyboardStops(calc: TableCalc, trace: FullTrace): KeyboardStops {
  const { order, rowCount } = calc;
  const columns = order.length;
  const length = rowCount * columns;
  const headers = order.map((col) => tableColumnLabel(trace, calc, col));
  return {
    length,
    reveal(i) {
      tableViewports.get(calc)?.reveal(Math.floor(i / columns));
    },
    at(i) {
      if (i < 0 || i >= length) return undefined;
      const row = Math.floor(i / columns);
      const col = i % columns;
      const anchor = tableViewports.get(calc)?.anchor(row, col);
      if (!anchor) return undefined;
      const value = tableCellLabel(trace, calc, order[col]!, row);
      const label = `${headers[col]}: ${value}`;
      return {
        ...anchor,
        pointIndex: i,
        distance: 0,
        cell: [row, col],
        hoverText: label.replaceAll('&', '&amp;').replaceAll('<', '&lt;'),
        nav: [
          col > 0 ? i - 1 : i,
          col + 1 < columns ? i + 1 : i,
          row > 0 ? i - columns : i,
          row + 1 < rowCount ? i + columns : i,
        ],
        say: [
          '{name}: {text}, row {row} of {rows}, column {column} of {columns}.',
          {
            text: label,
            row: String(row + 1),
            rows: String(rowCount),
            column: String(col + 1),
            columns: String(columns),
          },
        ],
      };
    },
  };
}
