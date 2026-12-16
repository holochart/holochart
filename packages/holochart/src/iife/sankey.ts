import type { TraceRenderer } from '@mk7s/holochart-runtime';
import type { SankeyCalc } from '@mk7s/holochart-traces-hier';
import { companion } from './companion.ts';

const loader = companion<{ sankeyRenderer: TraceRenderer<SankeyCalc> }>(
  'sankey',
  'HolochartSankey',
);

export const loadSankeyView = loader.load;
export const provideSankeyView = loader.provide;
