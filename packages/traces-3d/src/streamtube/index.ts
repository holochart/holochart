/**
 * The `streamtube` trace module (plan E14.6): stream tubes through a 3D vector field given on a
 * grid (`x`, `y`, `z`, `u`, `v`, `w`) — streamlines integrated (RK4, trilinear interpolation) from
 * `starts` (by default the x–z plane at the grid's lowest y), sampled per `maxdisplayed`, drawn as
 * lit tubes (one mesh) whose radius follows the divergence (`sizeref`) and whose color is the
 * vector norm through a colorscale (with a colorbar), hovered with the vector, norm and
 * divergence. Registered with `register(streamtube)` (ADR-019).
 *
 * Pieces: `grid.ts` (grid detection, trilinear sampling), `integrate.ts` (starts, stepping,
 * stopping rules, divergence, radii), `tube.ts` (ring geometry), `calc.ts`, `plot.ts`, `hover.ts`.
 *
 * Deferred: the animated flow texture (P2), `hovertemplatefallback`.
 */
import type { TraceModule } from '@mk7s/holochart-runtime';
import { coloraxisLayoutSchema } from '@mk7s/holochart-traces-basic';
import { supplyTraceColoraxisDefaults, traceColorbar } from '../mesh3d/colors.ts';
import { lazyA11y, sceneKit } from '../a11y-loader.ts';
import { sceneCrossTraceLayout, sceneSubplotDomain } from '../scene/layout.ts';
import { streamtubeAttributes } from './attributes.ts';
import type { StreamtubeCalc } from './calc.ts';
import { calcStreamMaybeAsync, useStreamWorker } from './pending.ts';
import { cachedStreamNormExtent, streamtubeNormExtent } from './extents.ts';
import { supplyStreamtubeDefaults } from './defaults.ts';
import { streamtubeHoverItems, streamtubeHoverPoints } from './hover.ts';
import { StreamtubeView } from './plot.ts';

export const streamtube: TraceModule<StreamtubeCalc, typeof streamtubeAttributes.children> = {
  type: 'streamtube',
  categories: ['gl3d', 'showLegend'],
  schema: streamtubeAttributes,
  layoutSchema: coloraxisLayoutSchema,
  meta: {
    description:
      'Stream tubes through a 3D vector field on a grid: streamlines from starting points drawn as lit tubes colored by the vector norm, their radius following the divergence.',
    docsPage: 'streamtube',
    plotlyEquivalent: 'streamtube',
  },
  supplyDefaults: supplyStreamtubeDefaults,
  supplyLayoutDefaults: (layoutIn, layoutOut, ctx) =>
    supplyTraceColoraxisDefaults(
      layoutIn,
      layoutOut,
      ctx,
      'streamtube',
      streamtubeNormExtent,
      (trace) =>
        useStreamWorker(trace, layoutOut['_worker'])
          ? () => cachedStreamNormExtent(trace)
          : undefined,
    ),
  touchAction: 'none',
  subplotDomain: sceneSubplotDomain,
  crossTraceLayout: sceneCrossTraceLayout,
  calc: calcStreamMaybeAsync,
  plot: { create: (ctx) => new StreamtubeView(ctx) },
  a11y: /* @__PURE__ */ lazyA11y('sceneRegions', 'streamtube', streamtubeHoverItems, ...sceneKit),
  hoverPoints: streamtubeHoverPoints,
  eventData: (calc, _trace, i) => ({ norm: calc.norm[i], divergence: calc.divergence[i] }),
  colorbar: (trace, ctx) =>
    traceColorbar(
      trace,
      ctx.fullLayout,
      useStreamWorker(trace, ctx.fullLayout['_worker'])
        ? cachedStreamNormExtent(trace)
        : streamtubeNormExtent(trace),
    ),
};

export { streamtubeAttributes } from './attributes.ts';
export type { StreamtubeCalc } from './calc.ts';
export { detectStreamGrid, sampleStreamGrid, type StreamGrid } from './grid.ts';
export { integrateStreams, type StreamSet } from './integrate.ts';
