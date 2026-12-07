/**
 * V3-C1: the chart types Holochart draws that plotly.js has no trace for. One list feeds the
 * gallery page, the docs page and the test that keeps both honest.
 */
export interface BeyondPlotlyType {
  /** Chart subtype id in `examples/_lib/families.ts`; also the trace type. */
  id:
    'bar3d' | 'chord' | 'graph' | 'graph3d' | 'decisiontree' | 'ridgeline' | 'horizon' | 'beeswarm';
  /** Why Plotly users ask for it, in one sentence. */
  why: string;
  /** What Plotly users do today instead. */
  workaround: string;
}

export const beyondPlotly: readonly BeyondPlotlyType[] = [
  {
    id: 'bar3d',
    why: 'Plotly has 3D scatter and surfaces but no 3D bar, so a matrix of counts by two categories has no direct trace.',
    workaround:
      'Hand-built `mesh3d` cuboids: eight vertices and twelve triangles per bar, with no hover per bar.',
  },
  {
    id: 'chord',
    why: 'Flows between the members of one set (trade, migration, who-calls-whom) are a chord diagram, and Plotly has no chord trace.',
    workaround:
      'Ribbons drawn as SVG paths in `layout.shapes`, with hover and legend wired up by hand.',
  },
  {
    id: 'graph',
    why: 'Plotly has no network trace: its network recipe draws edges as one line trace and nodes as another, after laying them out in NetworkX.',
    workaround:
      'Two `scatter` traces with a layout computed outside the chart; nodes cannot be dragged and a link has no hover label of its own.',
  },
  {
    id: 'graph3d',
    why: 'Large networks untangle in 3D, and the only Plotly route is the same two-trace recipe in `scatter3d`, with the layout computed elsewhere.',
    workaround:
      'Edge segments joined with `None` gaps in one `scatter3d` line trace, so a link cannot be hovered or picked.',
  },
  {
    id: 'decisiontree',
    why: 'People ask for flowcharts and decision trees with text on every node, and Plotly offers treemap, sunburst and icicle, which show size rather than paths.',
    workaround:
      'Annotations placed by hand over a scatter, or a separate diagramming library beside the chart.',
  },
  {
    id: 'ridgeline',
    why: 'Ridgelines compare a dozen distributions in the height of a few, and Plotly users fake them with stacked one-sided violins.',
    workaround:
      "One `violin` trace per row with `side: 'positive'`, a `width` above 1 and the trace order tuned by hand so rows overlap.",
  },
  {
    id: 'horizon',
    why: 'Monitoring hundreds of series against a baseline needs horizon charts, and Plotly has no trace that folds values into bands.',
    workaround:
      'A small-multiples grid of line charts, each too short to read, or a heatmap that loses the shape of each series.',
  },
  {
    id: 'beeswarm',
    why: 'A beeswarm shows every point of a distribution without overlap, and Plotly only offers random jitter on box and violin points.',
    workaround:
      'Offsets computed outside the chart (for example with a Python swarm routine) and drawn as a plain `scatter`.',
  },
];
