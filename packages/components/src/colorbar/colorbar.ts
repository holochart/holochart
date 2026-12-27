/**
 * The colorbar component (plan E5.3): asks every visible trace's module for its `colorbar` spec
 * (`TraceModule.colorbar`), draws one bar per color axis and one per trace with its own
 * `showscale`, and pushes the margins so paper-anchored bars fit beside the plot.
 *
 * All bars share one rect batch (backgrounds, gradients, outlines, tick marks) and one text batch
 * (labels and titles) in the overlay, so the draw-call count does not grow with the bar count, and
 * an unchanged redraw (zoom, pan) uploads nothing.
 */
import type {
  ComponentDrawContext,
  ComponentLayoutContext,
  ComponentModule,
  MarginPush,
  TraceModule,
} from '@mk7s/holochart-runtime';
import { updateEditControls } from '../shared/editing.ts';
import { lazyRenderer } from '../shared/lazy-view.ts';
import { oracleMeasure, type MeasureLine } from '../shared/text.ts';
import {
  colorbarEntries,
  colorbarMarginPush,
  layoutColorbar,
  type ColorbarEntry,
  type ColorbarScene,
} from './layout.ts';
import { loadColorbarView } from './loader.ts';

function entriesFor(
  ctx: Pick<ComponentDrawContext, 'fullData' | 'fullLayout' | 'traceModule' | 'calcdata'>,
) {
  return colorbarEntries(
    ctx.fullData,
    ctx.fullLayout,
    (trace) =>
      ctx.traceModule?.(trace.type) ?? (trace._module as Pick<TraceModule, 'colorbar'> | undefined),
    ctx.calcdata,
  );
}

/** Every colorbar of a figure, container px (pure given `measure`). @internal */
export function buildColorbarScenes(
  ctx: Pick<
    ComponentDrawContext,
    'fullLayout' | 'fullData' | 'width' | 'height' | 'plotArea' | 'traceModule' | 'calcdata'
  >,
  measure: MeasureLine,
  onBar?: (entry: ColorbarEntry, scene: ColorbarScene) => void,
): ColorbarScene[] {
  const entries = entriesFor(ctx);
  const env = {
    fullLayout: ctx.fullLayout,
    size: { width: ctx.width, height: ctx.height },
    plotArea: ctx.plotArea,
    measure,
  };
  return entries.map((entry) => {
    const scene = layoutColorbar(entry.spec, env);
    onBar?.(entry, scene);
    return scene;
  });
}

/** The colorbar component (`marker.colorbar`, `layout.coloraxisN.colorbar`; E5.3). */
export const colorbarComponent: ComponentModule = {
  name: 'colorbar',
  order: 15,
  pushMargin(ctx: ComponentLayoutContext) {
    const entries = entriesFor(ctx);
    if (entries.length === 0) return undefined;
    const m = ctx.fullLayout.margin;
    const plotArea = {
      x: m.l,
      y: m.t,
      width: Math.max(1, ctx.width - m.l - m.r),
      height: Math.max(1, ctx.height - m.t - m.b),
    };
    const env = {
      fullLayout: ctx.fullLayout,
      size: { width: ctx.width, height: ctx.height },
      plotArea,
      measure: oracleMeasure,
    };
    const pushes: MarginPush[] = [];
    for (const e of entries) {
      const p = colorbarMarginPush(e.spec, env, m, (px) => {
        ctx.fullLayout['_titleShift'] = px;
      });
      if (p) pushes.push(p);
    }
    return pushes;
  },
  draw: lazyRenderer({
    name: 'colorbar',
    used: (ctx) => entriesFor(ctx).length > 0,
    load: () =>
      loadColorbarView().then(
        ({ ColorbarView }) =>
          (ctx) =>
            new ColorbarView(ctx, buildColorbarScenes, updateEditControls),
      ),
  }),
};
