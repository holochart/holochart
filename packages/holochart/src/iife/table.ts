import type { TraceA11yParts, TraceRenderer } from '@mk7s/holochart-runtime';
import type { TableCalc } from '@mk7s/holochart-traces-basic';
import { companion } from './companion.ts';

interface TableViewModule {
  tableRenderer: TraceRenderer<TableCalc>;
  tableA11y: TraceA11yParts;
}

const loader = companion<TableViewModule>('table', 'HolochartTable');

export const provideTableView = loader.provide;
export const loadTableView = loader.load;
