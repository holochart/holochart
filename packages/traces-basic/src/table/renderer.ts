import { createLazyTraceRenderer } from '@mk7s/holochart-runtime/view';
import type { TableCalc } from './calc.ts';

export const tableRenderer = /* @__PURE__ */ createLazyTraceRenderer<TableCalc>('table', () =>
  import('./table-trace-view.ts').then(({ tableRenderer: view }) => view),
);
