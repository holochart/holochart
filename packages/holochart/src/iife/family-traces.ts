/**
 * The trace types of each family the classic script loads on demand (SPLIT-2), without importing
 * the families. `family-traces.test.ts` checks it against the families' registered traces.
 */
export const FAMILY_TRACES = {
  stats: [
    'histogram',
    'histogram2d',
    'histogram2dcontour',
    'box',
    'violin',
    'splom',
    'parcoords',
    'parcats',
  ],
  sci: ['heatmap', 'image', 'contour', 'scatterpolar', 'barpolar', 'scatterternary'],
  carpet: ['carpet', 'scattercarpet'],
  contourcarpet: ['contourcarpet'],
  smith: ['scattersmith'],
  hier: ['sunburst', 'treemap', 'icicle', 'sankey'],
  finance: ['ohlc', 'candlestick', 'waterfall', 'funnel', 'funnelarea', 'indicator'],
  graph: ['graph', 'chord', 'decisiontree'],
  graph3d: ['graph3d'],
  map: [
    'scattermap',
    'scattermapbox',
    'choroplethmap',
    'choroplethmapbox',
    'densitymap',
    'densitymapbox',
  ],
} as const satisfies Record<string, readonly string[]>;
