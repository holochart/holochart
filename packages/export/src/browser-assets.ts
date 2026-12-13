export const OPTIONAL_SCRIPT = 'holochart-headless-optional.iife.min.js';
export const GRAPH_WORKERS = {
  'layout-worker': 'holochart-headless-graph-layout-worker.js',
  'link-index-worker': 'holochart-headless-graph-link-index-worker.js',
} as const;

export const OPTIONAL_ASSETS: ReadonlySet<string> = new Set([
  OPTIONAL_SCRIPT,
  ...Object.values(GRAPH_WORKERS),
]);
