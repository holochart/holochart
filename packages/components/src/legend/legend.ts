/**
 * The legend component (plan E5.2): items for traces and shapes, with trace glyphs from each module's
 * `legendIcon` (a colored marker when a module has none), vertical or horizontal, positioned by
 * `x`/`y`/anchors/refs with a background and border, a title, grouping and ranking, margin
 * pushes, and click (toggle) / double-click (isolate) through chart edits.
 *
 * Traces whose module has `legendItems` (pie, M2 wave 1) show one item per label instead; clicking
 * one toggles its label in `layout.hiddenlabels` through `relayout` (Plotly's pie-like legends).
 *
 * ## Primitives (constant draw calls whatever the item count)
 *
 * One rect batch (background, bar/fill glyphs and glyph rects), one line batch per dash pattern
 * (line glyphs and glyph segments), one marker set (marker glyphs) and one text batch (names and
 * title), all in the overlay.
 *
 * ## Pointer input
 *
 * The runtime offers pointer events to component views first (`ComponentView.handlePointer`); the
 * legend claims those over its box, so dragging or double-clicking the legend never zooms.
 */
import { isArrayLike, type FullLayout, type FullTrace } from '@mk7s/holochart-core';
import type { RGBA } from '@mk7s/holochart-render';
import type {
  ComponentDrawContext,
  ComponentLayoutContext,
  ComponentModule,
  LegendGlyph,
  LegendIconContext,
  LegendItem,
  MarginPush,
  TraceModule,
} from '@mk7s/holochart-runtime';
import { subplotTitlePush } from '../annotations/margin.ts';
import type { DashItem, LabelItem, RectItem } from '../axes/geometry.ts';
import { updateEditControls } from '../shared/editing.ts';
import { lazyRenderer } from '../shared/lazy-view.ts';
import { fadeRuns, oracleMeasure, rgba, type MeasureLine } from '../shared/text.ts';
import {
  layoutLegend,
  legendAnchors,
  legendEntries,
  legendMarginPush,
  legendMaxWidth,
  legendOrigin,
  legendShown,
  SCROLLBAR_ROOM,
  type LegendBoxes,
  type LegendEntry,
  type LegendLayoutOptions,
} from './layout.ts';
import { loadLegendView } from './loader.ts';
import {
  legendAttributes,
  legendIdOf,
  usesLegend,
  legendIds,
  supplyLegendDefaults,
  type FullLegend,
} from './schema.ts';
import { shapeLegendEntries } from './shapes.ts';

export { legendHitAt } from './hit.ts';

/** Marker size used for every item with `itemsizing: 'constant'`, px (Plotly). */
const CONSTANT_MARKER_SIZE = 12;
/** Largest marker drawn in the legend with `itemsizing: 'trace'`, px (Plotly). */
const MAX_MARKER_SIZE = 16;
/** Widest line drawn in the legend, px (10 in Plotly's look). */
const MAX_LINE_WIDTH = 5;
/** Opacity multiplier of `legendonly` items (Plotly). */
const HIDDEN_ALPHA = 0.5;

function firstString(v: unknown): string | undefined {
  if (typeof v === 'string') return v;
  if (isArrayLike(v) && v.length > 0 && typeof v[0] === 'string') return v[0];
  return undefined;
}

function firstNumber(v: unknown): number | undefined {
  if (typeof v === 'number') return v;
  if (isArrayLike(v) && v.length > 0 && typeof v[0] === 'number') return v[0];
  return undefined;
}

/**
 * The glyph of a trace: its module's `legendIcon`, else a marker (and a line for `lines` modes)
 * in the trace's color.
 * @internal
 */
export function legendGlyphOf(
  trace: FullTrace,
  fullLayout: Pick<FullLayout, 'colorway'>,
): LegendGlyph {
  const module = trace._module as
    { legendIcon?: (t: FullTrace, ctx?: LegendIconContext) => LegendGlyph } | undefined;
  if (typeof module?.legendIcon === 'function') {
    try {
      // The layout resolves `coloraxis` references (and other layout-level styling) in glyphs.
      return module.legendIcon(trace, { fullLayout: fullLayout as FullLayout });
    } catch {
      // A failing icon must not break the legend: fall back below.
    }
  }
  const marker = trace['marker'] as Record<string, unknown> | undefined;
  const line = trace['line'] as Record<string, unknown> | undefined;
  const colorway = fullLayout.colorway;
  const color =
    firstString(marker?.['color']) ??
    firstString(line?.['color']) ??
    (colorway[trace._index % colorway.length] as string);
  const mode = typeof trace['mode'] === 'string' ? trace['mode'] : 'markers';
  const markerGlyph = {
    color,
    symbol: firstString(marker?.['symbol']) ?? firstNumber(marker?.['symbol']) ?? 'circle',
    size: firstNumber(marker?.['size']) ?? 6,
    opacity: firstNumber(marker?.['opacity']) ?? 1,
  };
  const lineGlyph = {
    color: firstString(line?.['color']) ?? color,
    width: firstNumber(line?.['width']) ?? 2,
    dash: typeof line?.['dash'] === 'string' ? line['dash'] : 'solid',
  };
  if (mode.includes('lines') && mode.includes('markers')) {
    return { kind: 'lines+markers', marker: markerGlyph, line: lineGlyph };
  }
  if (mode.includes('lines')) return { kind: 'line', line: lineGlyph };
  return { kind: 'marker', marker: markerGlyph };
}

/** What a legend needs to ask traces for per-point items: their modules and calcs. */
type ItemsSource = Pick<ComponentDrawContext, 'fullLayout' | 'traceModule' | 'calcdata'>;

/**
 * Per-point legend items of a trace (`TraceModule.legendItems`, pie labels), or `undefined` for
 * a regular one-item trace — also before the trace's first calc.
 */
export function legendItemsFor(
  source: ItemsSource,
): (trace: FullTrace) => readonly LegendItem[] | undefined {
  return (trace) => {
    const module: TraceModule | undefined = source.traceModule?.(trace.type);
    if (!module?.legendItems) return undefined;
    const calc = source.calcdata?.(trace._index);
    if (calc === undefined) return undefined;
    try {
      return module.legendItems(calc, trace, { fullLayout: source.fullLayout });
    } catch {
      // A failing module must not break the legend: fall back to one item per trace.
      return undefined;
    }
  };
}

function faded(c: RGBA, alpha: number): RGBA {
  return [c[0], c[1], c[2], c[3] * alpha];
}

/** Everything the legend draws, in container px (pure given `measure`). @internal */
export interface LegendScene {
  /** Legend box in container px (hit region), or `undefined` when nothing is drawn. */
  box: { left: number; top: number; width: number; height: number } | undefined;
  /**
   * Height of the whole content when it is taller than the box (`maxheight`): the content (items,
   * title, their hit regions) is laid out unscrolled from the box's top and scrolls inside it.
   */
  contentHeight: number | undefined;
  /**
   * Item hit regions, container px (`key`: per-point items, see `LegendEntry.key`; `group`: a
   * group title, which toggles its `legendgroup`).
   */
  hits: {
    index: number;
    key?: string;
    group?: true;
    /** Item text, and whether the item is hidden (for keyboard access, E17.4). */
    label: string;
    hidden: boolean;
    left: number;
    top: number;
    width: number;
    height: number;
  }[];
  /** Background (first, with its border) and bar/fill glyphs. */
  rects: RectItem[];
  rectBorders: { color: RGBA; width: number }[];
  lines: DashItem[];
  markers: {
    x: number;
    y: number;
    size: number;
    color: RGBA;
    symbol: string | number;
    /** Image sprite (`marker.image`, E8.11), or null. */
    image: string | null;
    lineColor: RGBA;
    lineWidth: number;
    angle: number;
    /** Gradient (`marker.gradient`), and the color it starts with. */
    gradient: { type: string; color: RGBA } | null;
    opacity: number;
  }[];
  labels: LabelItem[];
}

/**
 * How far a legend on top of the plot area (paper `y >= 1`, bottom-anchored, like the default
 * look's) moves up so the top row's subplot titles (`makeSubplots`, Express facet labels) stay
 * visible beneath it: their height above the plot area. A Holochart extension; Plotly's legends
 * sit at the right, clear of them.
 */
export function legendTitleLift(
  legend: FullLegend,
  fullLayout: FullLayout,
  measure: MeasureLine,
): number {
  if (legend.yref !== 'paper' || legend.y < 1 || legendAnchors(legend).y !== 'bottom') return 0;
  return subplotTitlePush(fullLayout, measure)?.t ?? 0;
}

/** Options of {@link buildLegendScene}. @internal */
export interface LegendSceneOptions {
  /** Which legend: `'legend'` (default), `'legend2'`, …. */
  id?: string;
  /** Receive the legend title and editable trace text in container pixels before scrolling. */
  onText?(label: LabelItem, entry?: LegendEntry): void;
}

/** The entries and boxes of legend `legend` (shared by drawing and margin pushes). */
function legendBoxes(
  legend: FullLegend,
  fullLayout: FullLayout,
  fullData: readonly FullTrace[],
  itemsOf: ((trace: FullTrace) => readonly LegendItem[] | undefined) | undefined,
  options: LegendLayoutOptions,
): LegendBoxes {
  const entries = legendEntries(
    fullData.filter((t) => usesLegend(t, legend._id)),
    legend.traceorder,
    (t) => legendGlyphOf(t, fullLayout),
    (t) => itemsOf?.(t)?.filter((item) => (item.legend ?? legendIdOf(t)) === legend._id),
    legend.grouptitlefont,
    shapeLegendEntries(fullLayout, legend._id),
  );
  const roomy = fullLayout.margin?.gutter !== undefined;
  return layoutLegend(legend, entries, { ...options, roomy });
}

/** Legend geometry for the current layout. @internal */
export function buildLegendScene(
  fullLayout: FullLayout,
  fullData: readonly FullTrace[],
  size: { width: number; height: number },
  plotArea: { x: number; y: number; width: number; height: number },
  measure: MeasureLine,
  itemsOf?: (trace: FullTrace) => readonly LegendItem[] | undefined,
  options: LegendSceneOptions = {},
): LegendScene {
  const id = options.id ?? 'legend';
  const empty: LegendScene = {
    box: undefined,
    contentHeight: undefined,
    hits: [],
    rects: [],
    rectBorders: [],
    lines: [],
    markers: [],
    labels: [],
  };
  if (!legendShown(fullLayout, id)) return empty;
  const legend = fullLayout[id] as FullLegend;
  const boxes = legendBoxes(legend, fullLayout, fullData, itemsOf, {
    measure,
    maxWidth: legendMaxWidth(legend, plotArea, size.width),
    figureHeight: size.height,
    plotHeight: plotArea.height,
  });
  if (boxes.width <= 0 || boxes.height <= 0) return empty;
  const origin = legendOrigin(legend, size, plotArea, boxes);
  const left = origin.left;
  const top = origin.top - legendTitleLift(legend, fullLayout, measure);
  const scene: LegendScene = {
    ...empty,
    box: { left, top, width: boxes.width, height: boxes.height },
    contentHeight: boxes.contentHeight,
  };
  scene.rects.push({
    x0: left,
    y0: top,
    x1: left + boxes.width,
    y1: top + boxes.height,
    color: rgba(legend.bgcolor),
  });
  scene.rectBorders.push({ color: rgba(legend.bordercolor), width: legend.borderwidth });

  const textColor = rgba(legend.font.color);
  const constant = legend.itemsizing === 'constant';
  const plotly = fullLayout.margin?.gutter === undefined;
  for (const item of boxes.items) {
    const e: LegendEntry = item.entry;
    const hidden = e.visible === 'legendonly';
    const fade = hidden ? HIDDEN_ALPHA : 1;
    // Plotly fades the swatch as much as the trace (the glyph of markers has it already).
    const alpha = fade * (plotly ? (e.opacity ?? 1) : 1);
    const gx = left + item.glyphX;
    const gy = top + item.glyphY;
    const half = legend.itemwidth / 2;
    const g = e.glyph;
    const title = e.groupTitle;
    if (title) {
      // A group title (`legendgrouptitle`): text only, faded when its whole group is hidden.
      scene.labels.push({
        text: item.text.text,
        x: left + item.textX,
        y: top + item.textY,
        anchorX: 'left',
        anchorY: 'middle',
        angle: 0,
        font: item.text.font,
        color: faded(rgba(title.font.color), fade),
        ...(item.text.runs ? { runs: fadeRuns(item.text.runs, fade) } : {}),
      });
      // Clickable with `groupclick: 'togglegroup'` only (plotly.js makes no toggle otherwise).
      if (title.clickable && legend.groupclick === 'togglegroup') {
        scene.hits.push({
          index: e.index,
          group: true,
          label: item.text.text,
          hidden,
          left: left + item.x,
          top: top + item.y,
          width: item.width,
          height: item.height,
        });
      }
      continue;
    }
    if ((g.kind === 'line' || g.kind === 'lines+markers') && g.line) {
      const width = Math.min(g.line.width ?? 2, plotly ? 10 : MAX_LINE_WIDTH);
      if (width > 0) {
        scene.lines.push({
          x0: gx - half,
          x1: gx + half,
          y0: gy,
          y1: gy,
          color: faded(rgba(g.line.color, [0, 0, 0, 1]), alpha),
          width,
          dash: g.line.dash ?? 'solid',
        });
      }
    }
    if ((g.kind === 'bar' || g.kind === 'fill') && g.fill) {
      const lineWidth = Math.min(g.fill.lineWidth ?? 0, 2);
      // Plotly draws the outline of a bar or box half outside of its swatch.
      const swatch = 6 + (plotly ? lineWidth / 2 : 0);
      const w = g.kind === 'bar' ? swatch : half - 3;
      const h = g.kind === 'bar' ? swatch : 5;
      const color = rgba(g.fill.color, [0.5, 0.5, 0.5, 1]);
      const attributes = g.fill.pattern;
      scene.rects.push({
        x0: gx - w,
        x1: gx + w,
        y0: gy - h,
        y1: gy + h,
        color: faded(color, alpha),
        ...(attributes && {
          pattern: {
            attributes,
            color,
            opacity: alpha,
            background: fullLayout.paper_bgcolor,
          },
        }),
      });
      scene.rectBorders.push({
        color: faded(rgba(g.fill.lineColor), alpha),
        width: lineWidth,
      });
    }
    for (const p of g.parts ?? []) {
      if ('rect' in p) {
        const [x0, y0, x1, y1] = p.rect;
        scene.rects.push({
          x0: gx + x0,
          x1: gx + x1,
          y0: gy + y0,
          y1: gy + y1,
          color: faded(rgba(p.color), alpha),
        });
        scene.rectBorders.push({
          color: faded(rgba(p.lineColor), alpha),
          width: Math.min(p.lineWidth ?? 0, 2),
        });
      } else {
        const [x0, y0, x1, y1] = p.segment;
        scene.lines.push({
          x0: gx + x0,
          x1: gx + x1,
          y0: gy + y0,
          y1: gy + y1,
          color: faded(rgba(p.color, [0, 0, 0, 1]), alpha),
          width: Math.min(p.width, MAX_LINE_WIDTH),
          dash: p.dash ?? 'solid',
        });
      }
    }
    if ((g.kind === 'marker' || g.kind === 'lines+markers') && g.marker) {
      const m = g.marker;
      scene.markers.push({
        x: gx,
        y: gy,
        size: constant ? CONSTANT_MARKER_SIZE : Math.min(m.size ?? 6, MAX_MARKER_SIZE),
        color: rgba(m.color, [0, 0, 0, 1]),
        symbol: m.symbol ?? 'circle',
        image: m.image ?? null,
        lineColor: rgba(m.lineColor),
        lineWidth: Math.min(m.lineWidth ?? 0, MAX_LINE_WIDTH),
        angle: m.angle ?? 0,
        gradient: m.gradient
          ? { type: m.gradient.type, color: rgba(m.gradient.color, [0, 0, 0, 1]) }
          : null,
        opacity: (m.opacity ?? 1) * fade,
      });
    }
    if (item.text.text !== '') {
      scene.labels.push({
        text: item.text.text,
        x: left + item.textX,
        y: top + item.textY,
        anchorX: 'left',
        anchorY: 'middle',
        angle: 0,
        font: item.text.font,
        color: faded(textColor, fade),
        ...(item.text.runs ? { runs: fadeRuns(item.text.runs, fade) } : {}),
      });
      if (e.index >= 0 && e.key === undefined) options.onText?.(scene.labels.at(-1)!, e);
    }
    scene.hits.push({
      index: e.index,
      ...(e.key === undefined ? {} : { key: e.key }),
      label: item.text.text,
      hidden,
      left: left + item.x,
      top: top + item.y,
      width: item.width,
      height: item.height,
    });
  }
  if (boxes.title) {
    scene.labels.push({
      text: boxes.title.text,
      x: left + boxes.title.x,
      y: top + boxes.title.y,
      anchorX: 'left',
      anchorY: 'top',
      angle: 0,
      font: boxes.title.font,
      color: rgba(legend.title.font.color),
      ...(boxes.title.runs ? { runs: boxes.title.runs } : {}),
    });
    options.onText?.(scene.labels.at(-1)!);
  }
  return scene;
}

function legendSceneFor(ctx: ComponentDrawContext, options: LegendSceneOptions): LegendScene {
  return buildLegendScene(
    ctx.fullLayout,
    ctx.fullData,
    ctx,
    ctx.plotArea,
    oracleMeasure,
    legendItemsFor(ctx),
    options,
  );
}

/** The legend component (`layout.legend`, `legend2`, …, `showlegend`; E5.2). */
export const legendComponent: ComponentModule = {
  name: 'legend',
  order: 20,
  layoutSchema: { legend: legendAttributes },
  supplyLayoutDefaults(layoutIn, layoutOut, ctx) {
    supplyLegendDefaults(layoutIn, layoutOut, ctx);
  },
  pushMargin(ctx: ComponentLayoutContext) {
    const pushes: MarginPush[] = [];
    const m = ctx.fullLayout.margin;
    // The rows of a horizontal legend depend on the width that other margins leave.
    const plot = ctx.plotArea ?? {
      x: m.l,
      width: Math.max(1, ctx.width - m.l - m.r),
      height: Math.max(1, ctx.height - m.t - m.b),
    };
    for (const id of legendIds(ctx.fullLayout)) {
      if (!legendShown(ctx.fullLayout, id)) continue;
      const legend = ctx.fullLayout[id] as FullLegend;
      const boxes = legendBoxes(legend, ctx.fullLayout, ctx.fullData, legendItemsFor(ctx), {
        measure: oracleMeasure,
        maxWidth: legendMaxWidth(legend, plot, ctx.width),
        figureHeight: ctx.height,
        plotHeight: plot.height,
      });
      // Plotly makes no room for the scrollbar of a legend taller than its space.
      const scrollbar =
        m.gutter === undefined && boxes.contentHeight !== undefined ? SCROLLBAR_ROOM : 0;
      const push = legendMarginPush(legend, ctx, m, {
        width: boxes.width - scrollbar,
        height: boxes.height,
      });
      const lift = legendTitleLift(legend, ctx.fullLayout, oracleMeasure);
      if (push)
        pushes.push(lift > 0 && push.t !== undefined ? { ...push, t: push.t + lift } : push);
    }
    return pushes.length > 1 ? pushes : pushes[0];
  },
  draw: lazyRenderer({
    name: 'legend',
    used: (ctx) => legendIds(ctx.fullLayout).some((id) => legendShown(ctx.fullLayout, id)),
    load: async () => {
      const { LegendView } = await loadLegendView();
      const dependencies = { scene: legendSceneFor, updateEditControls };
      return (ctx) => new LegendView(ctx, dependencies);
    },
  }),
};
