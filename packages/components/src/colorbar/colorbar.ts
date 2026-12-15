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
} from '@mk7s/holochart-runtime';
import { oracleMeasure, type MeasureLine } from '../shared/text.ts';
import {
  colorbarEntries,
  colorbarMarginPush,
  layoutColorbar,
  type ColorbarScene,
  moduleLookup,
} from './layout.ts';
import { colorbarRenderer } from './renderer.ts';

/** Every colorbar of a figure, container px (pure given `measure`). @internal */
export function buildColorbarScenes(
  ctx: Pick<
    ComponentDrawContext,
    'fullLayout' | 'fullData' | 'width' | 'height' | 'plotArea' | 'traceModule'
  >,
  measure: MeasureLine,
): ColorbarScene[] {
  const entries = colorbarEntries(ctx.fullData, ctx.fullLayout, moduleLookup(ctx));
  const env = {
    fullLayout: ctx.fullLayout,
    size: { width: ctx.width, height: ctx.height },
    plotArea: ctx.plotArea,
    measure,
  };
  return entries.map((e) => layoutColorbar(e.spec, env));
}

/** The colorbar component (`marker.colorbar`, `layout.coloraxisN.colorbar`; E5.3). */
export const colorbarComponent: ComponentModule = {
  name: 'colorbar',
  order: 15,
  pushMargin(ctx: ComponentLayoutContext) {
    const entries = colorbarEntries(ctx.fullData, ctx.fullLayout, moduleLookup(ctx));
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
      const p = colorbarMarginPush(e.spec, env, m);
      if (p) pushes.push(p);
    }
    return pushes;
  },
  draw: colorbarRenderer,
};
