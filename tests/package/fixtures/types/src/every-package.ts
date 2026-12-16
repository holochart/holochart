// Every published package's declarations, imported directly (not only through the full bundle)
// so each `index.d.ts` is type-checked with the fixture's options: strict,
// `exactOptionalPropertyTypes`, no skipLibCheck (backlog S2.13a).
import type * as holochart from '@mk7s/holochart';
import type * as holochartGeo from '@mk7s/holochart/geo';
import type * as holochartGraph from '@mk7s/holochart/graph';
import type * as holochartMap from '@mk7s/holochart/map';
import type * as holochartDecisionTree from '@mk7s/holochart/decisiontree';
import type * as holochartDistributions from '@mk7s/holochart/distributions';
import type * as components from '@mk7s/holochart-components';
import type * as core from '@mk7s/holochart-core';
import type * as express from '@mk7s/holochart-express';
import type * as locales from '@mk7s/holochart-locales';
import type * as render from '@mk7s/holochart-render';
import type * as runtime from '@mk7s/holochart-runtime';
import type * as themes from '@mk7s/holochart-themes';
import type * as traces3d from '@mk7s/holochart-traces-3d';
import type * as tracesBasic from '@mk7s/holochart-traces-basic';
import type * as tracesFinance from '@mk7s/holochart-traces-finance';
import type * as tracesGeo from '@mk7s/holochart-traces-geo';
import type * as tracesGraph from '@mk7s/holochart-traces-graph';
import type * as tracesHier from '@mk7s/holochart-traces-hier';
import type * as tracesMap from '@mk7s/holochart-traces-map';
import type * as tracesSci from '@mk7s/holochart-traces-sci';
import type * as tracesStats from '@mk7s/holochart-traces-stats';

/** One export of each package, so none of the imports is unused. */
export interface EveryPackage {
  holochart: holochart.Figure;
  // The full bundle's geo entry re-exports the geo package (ADR-026).
  holochartGeo: typeof holochartGeo.tracesGeo;
  // So does its graph entry, for the graph package (ADR-029).
  holochartGraph: typeof holochartGraph.tracesGraph;
  // And its decisiontree entry, for the decision tree alone (ADR-030).
  holochartDecisionTree: typeof holochartDecisionTree.tracesDecisionTree;
  // And its distributions entry, for ridgeline, horizon and beeswarm (backlog V3-C2).
  holochartDistributions: typeof holochartDistributions.tracesDistributions;
  components: typeof components.builtinComponents;
  core: core.FigureInput;
  express: typeof express.scatter;
  locales: typeof locales.de;
  render: render.RenderRoot;
  runtime: runtime.Chart;
  themes: typeof themes.builtinThemes;
  traces3d: traces3d.Scatter3dTrace;
  tracesBasic: tracesBasic.BaseScatterTrace;
  tracesFinance: tracesFinance.CandlestickTrace;
  tracesGeo: typeof tracesGeo.tracesGeo;
  tracesGraph: tracesGraph.GraphTrace;
  tracesHier: tracesHier.SankeyTrace;
  tracesMap: typeof tracesMap.tracesMap;
  tracesSci: tracesSci.ContourTrace;
  tracesStats: tracesStats.BoxTrace;
}

export const linkedMaps: core.FigureInput<holochartMap.TracesMap> = {
  data: [
    { type: 'densitymap', lon: [0], lat: [40], coloraxis: 'coloraxis2' },
    { type: 'densitymapbox', lon: [5], lat: [40], coloraxis: 'coloraxis2' },
    {
      type: 'choroplethmap',
      locations: ['one'],
      z: [5],
      coloraxis: 'coloraxis2',
      selectedpoints: [0],
      selected: { marker: { opacity: 1 } },
    },
    { type: 'choroplethmapbox', locations: ['one'], z: [20], coloraxis: 'coloraxis2' },
    {
      type: 'scattermapbox',
      lon: [0, 5],
      lat: [40, 41],
      mode: 'markers+text',
      marker: { color: ['0', 1.4], coloraxis: 'coloraxis2', symbol: ['airport', 'circle'] },
      text: ['Airport', 'City'],
      textposition: 'bottom right',
      textfont: { size: 13 },
      selectedpoints: [0],
      unselected: { marker: { color: 'gray', opacity: 0.5, size: 8 } },
    },
  ],
  layout: { coloraxis2: { cmin: 0, cmax: 20, colorscale: 'Viridis' } },
};
