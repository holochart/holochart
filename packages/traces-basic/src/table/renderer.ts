import { createLazyTraceRenderer } from '@mk7s/holochart-runtime/view';
import type { TableCalc } from './calc.ts';

const loadTableView = () => import('./table-trace-view.ts');

export const tableRenderer = /* @__PURE__ */ createLazyTraceRenderer<TableCalc>('table', () =>
  loadTableView().then(({ tableRenderer: view }) => view),
);

export const loadTableA11y = () => loadTableView().then(({ tableA11y }) => tableA11y);
