import { withCoordinateFrame } from '../fx/coordinate-frame.ts';
import { ignoreRejection } from './errors.ts';
import type { ChartState } from './state.ts';
import {
  type RenderRoot,
  type FrameScheduler,
  browserFrameScheduler,
  reportUserError,
  type ViewportRect,
  IDENTITY_TRANSFORM,
} from '@mk7s/holochart-render';
import { HoverLayer } from '../fx/labels.ts';
import { Interaction } from '../fx/interaction.ts';
import type { InteractionHost } from '../fx/interactions/types.ts';
import type { AxisInfo, SubplotInfo, ComponentPointerEvent } from '../contracts.ts';
import { selectionOf, select, clearSelection, commitSelection } from './selection.ts';
import type { ChartPoint } from '../events.ts';
import { isPlainObject } from '@mk7s/holochart-core';
import type { HoverEntry, DomainHover } from '../fx/hover.ts';
import { traceAttr } from '../fx/settings.ts';
import { traceTouchAction } from '../fx/touch-action.ts';
import { domainOf } from './calc.ts';
import { axisLimits } from '../axes.ts';
import {
  commitRanges,
  entries,
  isFixed,
  opensLinks,
  previewRanges,
  resetView,
} from './interaction.ts';

export { prepareSpikes } from '../fx/interactions/spikes-loader.ts';

/**
 * The pointer controller of one chart and what it needs from the chart. Nothing here is needed to
 * draw, so this module and everything behind it (hover, gestures, labels) is a chunk of its own
 * that `fx/lazy-interaction.ts` fetches once the chart is drawn.
 */
export function createInteraction(
  runtime: ChartState,
  root: RenderRoot,
  element: HTMLDivElement,
): { readonly fx: Interaction; readonly host: InteractionHost } {
  const host = interactionHost(runtime, root, new HoverLayer(element));
  return { fx: new Interaction(host), host };
}

function interactionHost(
  runtime: ChartState,
  root: RenderRoot,
  layer: HoverLayer,
): InteractionHost {
  const scheduler: FrameScheduler = runtime.options.renderRoot?.scheduler ?? browserFrameScheduler;
  return {
    target: root.canvas,
    layer,
    scheduler,
    events: runtime.events,
    settings: () => runtime.chart.interaction,
    size: () => runtime.size,
    subplots: () => runtime.subplotList,
    entries: (sp) =>
      runtime.areas.has(sp)
        ? domainEntries(runtime).entries.filter(
            // Polar traces name their subplot in `subplot`, geo traces in `geo`.
            (e) =>
              e.ctx.coordinateFrame
                ? e.ctx.coordinateFrame.id === sp.id
                : e.trace['subplot'] === sp.id || e.trace['geo'] === sp.id,
          )
        : entries(runtime, sp.id),
    domainEntries: () => domainEntries(runtime),
    selectArea: (x, y) => {
      for (const slot of runtime.componentOrder) {
        const area = slot.view?.selectArea?.(x, y);
        if (!area) continue;
        // Mock axes (like Plotly's polar ones): selection queries come out in container px.
        const r = area.rect;
        const axis = (p2l: (p: number) => number): AxisInfo =>
          ({ id: '', scale: { p2l } }) as unknown as AxisInfo;
        const sp = {
          id: area.id,
          rect: r,
          coordinateFrame: area.coordinateFrame,
          xaxis: axis((p) => p + r.x),
          yaxis: axis((p) => r.y + r.height - p),
        } as unknown as SubplotInfo;
        runtime.areas.add(sp);
        return sp;
      }
      return undefined;
    },
    fullLayout: () => runtime.full?.fullLayout,
    traceCount: () => runtime.full?.fullData.length ?? 0,
    isFixed: (axis) => isFixed(runtime, axis),
    limits: axisLimits,
    dispatch: (event, only) => dispatchPointer(runtime, event, only),
    drawShape: (gesture) => {
      for (const slot of runtime.componentOrder)
        if (slot.view?.drawShape?.(gesture) === true) return;
    },
    preview: (ranges) => previewRanges(runtime, ranges),
    commit: (ranges) => {
      commitRanges(runtime, ranges).catch(ignoreRejection);
    },
    resetView: (action) => {
      resetView(runtime, action).catch(ignoreRejection);
    },
    selection: (index) => selectionOf(runtime, index),
    select: (selection) => select(runtime, selection),
    clearSelection: () => clearSelection(runtime),
    commitSelection: (sp, query, shift) => commitSelection(runtime, sp, query, shift),
    axes: () => runtime.axes,
    plotArea: () => runtime.plotArea,
    traceTouchAction: () => traceTouchAction(runtime),
    renderHover: (points: readonly ChartPoint[]) => {
      const fn = isPlainObject(runtime.figure.config)
        ? runtime.figure.config['renderHover']
        : undefined;
      if (typeof fn !== 'function') return undefined;
      // A throwing renderer is reported and the built-in labels are drawn instead (S1.7).
      try {
        return (fn as (p: readonly ChartPoint[]) => HTMLElement | null | undefined)(points);
      } catch (error) {
        reportUserError(error);
        return undefined;
      }
    },
  };
}

/** Hoverable domain traces (pie; E4.5), rebuilt lazily after each pipeline run. */
export function domainEntries(runtime: ChartState): DomainHover {
  if (!runtime.domainHover) {
    const entries: HoverEntry[] = [];
    const full = runtime.full;
    const rect: ViewportRect = {
      x: 0,
      y: 0,
      width: runtime.size.width,
      height: runtime.size.height,
    };
    full?.fullData.forEach((trace, index) => {
      const slot = runtime.traces[index];
      const module = slot?.module;
      // Traces without hover whose keyboard stops load on first use are entries too (parcoords).
      if (!slot?.hasCalc || !(module?.hoverPoints || module?.a11y) || trace.visible !== true)
        return;
      const domain = domainOf(runtime, trace);
      if (!domain) return;
      const input = runtime.figure.data[index];
      const context = {
        fullLayout: full.fullLayout,
        xaxis: undefined,
        yaxis: undefined,
        transform: IDENTITY_TRANSFORM,
        domain,
        height: rect.height,
      };
      entries.push({
        index,
        module,
        trace,
        input,
        calc: slot.calc,
        subplot: undefined,
        rect,
        ctx: withCoordinateFrame(context, module.coordinateFrame?.(slot.calc, trace, context)),
        slot,
        skip: traceAttr(trace, input, 'hoverinfo') === 'skip',
      });
    });
    runtime.domainHover = { entries, height: runtime.size.height };
  }
  return runtime.domainHover;
}

export function dispatchPointer(
  runtime: ChartState,
  event: ComponentPointerEvent,
  only: unknown,
): unknown {
  // Links may be assembled from an untrusted figure's parts after its guard ran: never open them.
  event.openLinks = opensLinks(runtime);
  for (const slot of runtime.componentOrder) {
    const view = slot.view;
    if (!view?.handlePointer || (only !== undefined && view !== only)) continue;
    if (view.handlePointer(event) === true) return view;
  }
  // Then trace views (e.g. a scrolling table), last trace first: later traces draw on top.
  for (let i = runtime.traces.length - 1; i >= 0; i--) {
    const view = runtime.traces[i]?.view;
    if (!view?.handlePointer || (only !== undefined && view !== only)) continue;
    if (view.handlePointer(event) === true) return view;
  }
  return undefined;
}
