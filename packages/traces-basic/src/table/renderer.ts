import { createLazyTraceRenderer } from '@mk7s/holochart-runtime/view';
import type { TableCalc } from './calc.ts';

let pending: Promise<typeof import('./table-trace-view.ts')> | undefined;

/**
 * Drawing and the accessible description ask for the view within the same update. WebKit downloads
 * a module once per `import()` while the first one is still in flight, so they share one.
 */
const loadTableView = () =>
  (pending ??= import('./table-trace-view.ts').catch((error: unknown) => {
    pending = undefined; // A later use tries again.
    throw error;
  }));

export const tableRenderer = /* @__PURE__ */ createLazyTraceRenderer<TableCalc>('table', () =>
  loadTableView().then(({ tableRenderer: view }) => view),
);

export const loadTableA11y = () => loadTableView().then(({ tableA11y }) => tableA11y);
