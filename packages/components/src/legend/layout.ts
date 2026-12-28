/**
 * Legend content and layout (plan E5.2), pure given a text measure: which traces get an entry and
 * in what order (`traceorder`, `legendrank`, `legendgroup`, group titles), item and title boxes
 * for vertical and horizontal legends, the legend's position (`x`/`y`, anchors, refs) and the
 * margin it pushes.
 */
import type { FullLayout, FullTrace } from '@mk7s/holochart-core';
import type { TextFont, TextRunLines, ViewportRect } from '@mk7s/holochart-render';
import type { LegendGlyph, LegendItem, MarginPush } from '@mk7s/holochart-runtime';
import {
  inheritFont,
  LINE_HEIGHT,
  measureStyled,
  plainText,
  styledText,
  textFont,
  type MeasureLine,
  type StyledText,
  type FullFont,
  type TextBox,
} from '../shared/text.ts';
import { anchorFraction, anchoredMarginPush, type AnchoredBox } from '../shared/placement.ts';
import type { FullLegend } from './schema.ts';

/** Padding inside the legend box and between glyph and text, px (Plotly `itemGap`). */
export const ITEM_GAP = 5;
/** Minimum item height before the 3 px row gap, px (Plotly). */
const MIN_ITEM_HEIGHT = 16;
/** Space beside a legend title, px. */
const TITLE_PAD = 2;
/** Plotly's `legendrank` default. */
export const DEFAULT_RANK = 1000;
/** Room a scrolling legend adds on its right for the scrollbar (Plotly: 6 px bar, 4 px margin). */
export const SCROLLBAR_ROOM = 10;

/** One legend item. @internal */
export interface LegendEntry {
  /** Trace index in `data` (for per-point items: the first trace showing the item). */
  index: number;
  /**
   * Per-point items only (pie labels, `TraceModule.legendItems`): the item key toggled in
   * `layout.hiddenlabels`. `undefined` for one-item-per-trace entries.
   */
  key?: string;
  /** Item text (plain text, lines split on `\n`). */
  name: string;
  /** The name as given, when it has rich-text markup (E2.10): drawn with its styles. */
  markup?: string;
  group: string;
  rank: number;
  visible: boolean | 'legendonly';
  glyph: LegendGlyph;
  /** The trace's `legendwidth` (horizontal legends), when set. */
  legendwidth?: number;
  /** The trace's or shape's opacity, when it isn't 1. */
  opacity?: number;
  /** The `legendgrouptitle` it brings to its group. */
  title?: GroupTitleIn;
  /**
   * Set on a group title (Plotly's `legendgrouptitle` pseudo-item heading its group): its font,
   * and whether clicking it toggles the group (not for per-point items or ungrouped traces). The
   * title's `index`, `rank` and `glyph` (not drawn) are its group's first item's; `visible` is
   * `legendonly` when no trace of the group is shown.
   */
  groupTitle?: { font: FullFont; clickable: boolean };
}

/** Does this trace get a legend item? */
export function hasLegendEntry(trace: FullTrace): boolean {
  if (trace.visible === false || trace['showlegend'] === false) return false;
  const module = trace._module as
    { categories?: readonly string[]; legendIcon?: unknown } | undefined;
  if (!module) return false;
  return (
    module.categories?.includes('showLegend') === true || typeof module.legendIcon === 'function'
  );
}

function rankOf(trace: FullTrace): number {
  const r = trace['legendrank'];
  return typeof r === 'number' && Number.isFinite(r) ? r : DEFAULT_RANK;
}

/** A trace's `legendgrouptitle`, when it has a text. */
interface GroupTitleIn {
  text: string;
  font?: Partial<FullFont>;
}

/** What a trace and a shape give their entries alike. */
export function entryExtras(
  source: Readonly<Record<string, unknown>>,
): Pick<LegendEntry, 'legendwidth' | 'opacity' | 'title'> {
  const { legendwidth, opacity } = source;
  const title = source['legendgrouptitle'] as Partial<GroupTitleIn> | undefined;
  return {
    ...(typeof legendwidth === 'number' && legendwidth > 0 && { legendwidth }),
    ...(typeof opacity === 'number' && opacity < 1 && { opacity }),
    ...(title?.text && { title: title as GroupTitleIn }),
  };
}

function legendGroupOf(trace: FullTrace): string {
  return typeof trace['legendgroup'] === 'string' ? trace['legendgroup'] : '';
}

/**
 * Legend entries in display order. `traceorder` flags: `grouped` gathers items by `legendgroup`
 * (groups ordered by their best rank, then first appearance), `reversed` flips the items: all of
 * them, or those within each group (the groups keep their order, as in Plotly).
 * Within that, `legendrank` sorts (stable, so equal ranks keep trace order).
 *
 * Traces for which `itemsOf` returns items (pie: one per label) contribute one entry per item
 * instead; an item key shows once per `legendgroup` across traces (Plotly's pie-like legends).
 *
 * With `groupTitleFont` (`legend.grouptitlefont`), each group whose items have a
 * `legendgrouptitle.text` starts with a title entry (the first titled item's, in rank order), as
 * plotly.js `get_legend_data` does. Without grouping (or when every `legendgroup` is blank) the
 * whole legend is one group, so a title heads it.
 * @internal
 */
export function legendEntries(
  fullData: readonly FullTrace[],
  traceorder: string,
  glyphOf: (trace: FullTrace) => LegendGlyph,
  itemsOf?: (trace: FullTrace) => readonly LegendItem[] | undefined,
  groupTitleFont?: FullFont,
  shapeEntries: readonly LegendEntry[] = [],
): LegendEntry[] {
  const entries: LegendEntry[] = [];
  const shown = new Set<string>();
  for (const trace of fullData) {
    if (!hasLegendEntry(trace)) continue;
    const items = itemsOf?.(trace);
    if (items) {
      const group = typeof trace['legendgroup'] === 'string' ? trace['legendgroup'] : '';
      for (const item of items) {
        const id = `${group}\u0000${item.key}`;
        if (shown.has(id)) continue;
        shown.add(id);
        entries.push({
          index: trace._index,
          key: item.key,
          ...entryText(item.name),
          group,
          rank: item.rank ?? rankOf(trace),
          visible: item.hidden ? 'legendonly' : true,
          glyph: item.glyph,
          ...entryExtras(trace),
        });
      }
      continue;
    }
    entries.push({
      index: trace._index,
      ...entryText(String(trace.name ?? '')),
      group: legendGroupOf(trace),
      rank: rankOf(trace),
      visible: trace.visible,
      glyph: glyphOf(trace),
      ...entryExtras(trace),
    });
  }
  entries.push(...shapeEntries);
  const flags = traceorder.split('+');
  const sorted = [...entries].sort((a, b) => a.rank - b.rank);
  let groups: LegendEntry[][] = [sorted];
  if (flags.includes('grouped') && sorted.some((e) => e.group !== '')) {
    const byKey = new Map<string, LegendEntry[]>();
    for (const e of entries) {
      // Ungrouped traces (and per-point items) each form their own group.
      const key = e.group === '' ? `\u0000${e.index}\u0000${e.key ?? ''}` : e.group;
      const list = byKey.get(key);
      if (list) list.push(e);
      else byKey.set(key, [e]);
    }
    groups = [...byKey.values()].map((g) => g.sort((a, b) => a.rank - b.rank));
    groups.sort((a, b) => (a[0] as LegendEntry).rank - (b[0] as LegendEntry).rank);
  }
  const reversed = flags.includes('reversed');
  return groups.flatMap((group) => {
    const first = group[0] as LegendEntry;
    const titled = groupTitleFont ? group.find((e) => e.title) : undefined;
    if (reversed) group.reverse();
    const t = titled?.title;
    if (!t || !groupTitleFont) return group;
    const g = first.group;
    const anyShown =
      group.some((entry) => entry.visible === true) ||
      fullData.some((tr) => legendGroupOf(tr) === g && tr.visible === true);
    const title: LegendEntry = {
      index: first.index,
      ...entryText(t.text),
      group: g,
      rank: first.rank,
      visible: anyShown ? true : 'legendonly',
      glyph: first.glyph,
      groupTitle: {
        font: inheritFont(t.font, groupTitleFont),
        clickable: g !== '' && group.every((e) => e.key === undefined),
      },
    };
    return [title, ...group];
  });
}

/** Text for keyboard access and optional original markup to paint. */
export function entryText(name: string): { name: string; markup?: string } {
  return { name: plainText(name), ...(/[<&]/.test(name) ? { markup: name } : {}) };
}

/** A laid-out item, relative to the legend's top-left corner. @internal */
export interface LegendItemBox {
  entry: LegendEntry;
  /** The item's text as drawn (plain, or rich runs). */
  text: StyledText;
  x: number;
  y: number;
  width: number;
  height: number;
  /** Glyph center. */
  glyphX: number;
  glyphY: number;
  /** Text anchor (left, middle). */
  textX: number;
  textY: number;
}

/** The legend's size and content boxes, relative to its top-left corner. @internal */
export interface LegendBoxes {
  width: number;
  /** Height of the box: of the content, or `maxheight` when that is less (the content scrolls). */
  height: number;
  /** Height of the whole content when it is taller than the box (scrolling), else `undefined`. */
  contentHeight?: number;
  items: LegendItemBox[];
  title: { text: string; font: TextFont; runs?: TextRunLines; x: number; y: number } | undefined;
}

/** Options for {@link layoutLegend}. */
export interface LegendLayoutOptions {
  measure: MeasureLine;
  /** Width available for a row of a horizontal legend, px. */
  maxWidth: number;
  /** Holochart's own look (it has a gutter): more room between items in a row and at the title. */
  roomy?: boolean;
  /** Figure height (for a fractional `maxheight`), px. */
  figureHeight: number;
  /** Plot area height (for a fractional `maxheight` of a vertical legend beside the plot), px. */
  plotHeight?: number;
}

/** Whether a legend is below or above the plot area. */
function overOrUnder(legend: FullLegend, anchor: string): boolean {
  const { y } = legend;
  return y < 0 || (y === 0 && anchor === 'top') || y > 1 || (y === 1 && anchor === 'bottom');
}

/**
 * The width a horizontal legend's rows may take, px (plotly.js `_maxWidth`): the plot's, with the
 * margin a legend above or below the plot starts in, or half the figure for a legend beside it.
 */
export function legendMaxWidth(
  legend: FullLegend,
  plot: { x: number; width: number },
  figureWidth: number,
): number {
  if (legend.xref !== 'paper') return figureWidth;
  const anchor = legendAnchors(legend);
  const { x } = legend;
  const left = x < 0 || (x === 0 && anchor.x === 'right');
  if (!left && !(x > 1 || (x === 1 && anchor.x === 'left'))) return plot.width;
  if (!overOrUnder(legend, anchor.y) || anchor.x !== (left ? 'left' : 'right'))
    return figureWidth / 2;
  return left ? plot.x + plot.width : figureWidth - plot.x;
}

/**
 * The most a legend's box may take vertically, px (plotly.js `_maxHeight`): `maxheight` px, or a
 * fraction of a reference height — the plot height for a vertical, paper-referenced legend beside
 * the plot, else the figure height — defaulting to 1 and 0.5 of those; never less than 30 px.
 */
export function legendMaxHeight(
  legend: FullLegend,
  plotHeight: number,
  figureHeight: number,
): number {
  const anchor = legendAnchors(legend).y;
  const figure =
    overOrUnder(legend, anchor) || legend.orientation !== 'v' || legend.yref !== 'paper';
  const m = legend.maxheight || (figure ? 0.5 : 1);
  return Math.max(m > 1 ? m : m * (figure ? figureHeight : plotHeight), 30);
}

/**
 * In grouped order, does `e` start a new group after `prev`? (Ungrouped items stand alone; a group
 * title starts its group, and the item after it belongs to it.)
 */
function newGroup(prev: LegendEntry, e: LegendEntry): boolean {
  if (e.groupTitle) return true;
  if (prev.groupTitle) return false;
  return prev.group !== e.group || e.group === '';
}

function itemHeight(box: TextBox, fontSize: number): number {
  return Math.max(box.lines * fontSize * LINE_HEIGHT, MIN_ITEM_HEIGHT) + 3;
}

/**
 * Item and title boxes (Plotly's legend metrics: 30 px glyph area, text 40 px from the item's
 * left, `max(text height, 16) + 3` px rows, 5 px padding). Vertical legends stack items (with
 * `tracegroupgap` between groups when grouped); horizontal ones take one row, or columns of
 * equal width in as many rows as `maxWidth` needs.
 * @internal
 */
export function layoutLegend(
  legend: FullLegend,
  entries: readonly LegendEntry[],
  options: LegendLayoutOptions,
): LegendBoxes {
  const bw = legend.borderwidth;
  const font = textFont(legend.font);
  // Plotly groups only when some `legendgroup` is set (else the legend is one group).
  const grouped = legend.traceorder.includes('grouped') && entries.some((e) => e.group !== '');
  const glyphW = legend.itemwidth;
  const textOffset = legend.indentation + ITEM_GAP + glyphW + ITEM_GAP;
  const fontOf = (e: LegendEntry): TextFont => (e.groupTitle ? textFont(e.groupTitle.font) : font);
  const texts = entries.map((e) =>
    e.markup !== undefined
      ? styledText(e.markup, fontOf(e))
      : { text: e.name.replace(/\r\n?|\n/g, ' '), font: fontOf(e) },
  );
  const measured = texts.map((t) => measureStyled(t, options.measure));
  const heightOf = (i: number): number =>
    itemHeight(measured[i] as TextBox, (texts[i] as StyledText).font.size);

  const titleStyled = styledText(legend.title.text, textFont(legend.title.font));
  const { text: titleText, font: titleFont } = titleStyled;
  const titleBox = measureStyled(titleStyled, options.measure);
  const hasTitle = titleText !== '';
  const titleSide = legend.title.side;
  const titleOnTop = hasTitle && titleSide.startsWith('top');
  const titleLeft = hasTitle && titleSide === 'left';

  const items: LegendItemBox[] = [];
  const itemGap = options.roomy ? 2 * ITEM_GAP : ITEM_GAP;
  const titlePad = options.roomy ? ITEM_GAP : TITLE_PAD;
  const x0 = bw + (titleLeft ? ITEM_GAP + titleBox.width + ITEM_GAP : 0);
  let y = bw + ITEM_GAP + (titleOnTop ? titleBox.height + (options.roomy ? ITEM_GAP : 0) : 0);
  let width = 0;

  const place = (i: number, x: number, yTop: number, w: number) => {
    const e = entries[i] as LegendEntry;
    const box = measured[i] as TextBox;
    const h = heightOf(i);
    const item: LegendItemBox = {
      entry: e,
      text: texts[i] as StyledText,
      x,
      y: yTop,
      width: w,
      height: h,
      glyphX: x + legend.indentation + ITEM_GAP + glyphW / 2,
      glyphY: yTop + h / 2,
      // Group titles have no glyph: their text starts at the item's padding (Plotly).
      textX: x + (e.groupTitle ? ITEM_GAP : textOffset),
      textY: yTop + h / 2,
    };
    // `valign` aligns the glyph with the first or last line of multi-line text.
    if (box.lines > 1 && legend.valign !== 'middle') {
      const line = legend.font.size * LINE_HEIGHT;
      item.glyphY = legend.valign === 'top' ? yTop + 1.5 + line / 2 : yTop + h - 1.5 - line / 2;
    }
    items.push(item);
  };

  if (legend.orientation === 'v') {
    entries.forEach((e, i) => {
      const box = measured[i] as TextBox;
      const prev = entries[i - 1];
      if (grouped && prev && newGroup(prev, e)) y += legend.tracegroupgap;
      const w = (e.groupTitle ? 2 * ITEM_GAP : textOffset) + box.width + ITEM_GAP;
      place(i, x0, y, w);
      width = Math.max(width, x0 + w);
      y += heightOf(i);
    });
    y += ITEM_GAP;
  } else {
    // Item width: `legendwidth` (per trace), else `entrywidth`, else the text's (Plotly's
    // `getTraceWidth`): a fraction of the available width, or px of text after the glyph.
    const fraction = legend.entrywidthmode === 'fraction';
    const entryW = legend.entrywidth !== undefined && legend.entrywidth > 0 ? legend.entrywidth : 0;
    const titleRoom = options.roomy ? x0 - bw : 0;
    const limit = Math.max(options.maxWidth - titleRoom, 2 * textOffset);
    const widthOf = (i: number): number => {
      const e = entries[i] as LegendEntry;
      const set = e.legendwidth ?? entryW;
      if (set > 0 && fraction) return set * limit;
      const start = e.groupTitle && !set ? 2 * ITEM_GAP : textOffset;
      return start + (set || (measured[i] as TextBox).width);
    };
    // Offsets and widths leave out the border and a title on the left, as Plotly's do (its rows can
    // then end past the plot).
    let dx = 0;
    let rowH = 0;
    let used = 0;
    if (grouped) {
      // Plotly's grouped horizontal legend: each group is a column of items (its title on top),
      // columns fill rows, and `tracegroupgap` separates the rows.
      const columns: number[][] = [];
      entries.forEach((e, i) => {
        const prev = entries[i - 1];
        if (!prev || newGroup(prev, e)) columns.push([i]);
        else columns[columns.length - 1]?.push(i);
      });
      for (const column of columns) {
        const colW = Math.max(...column.map(widthOf)) + itemGap;
        const colH = column.reduce((sum, i) => sum + heightOf(i), 0);
        if (dx > 0 && dx + colW + bw > limit) {
          dx = 0;
          y += rowH + legend.tracegroupgap;
          rowH = 0;
        }
        let yItem = y;
        for (const i of column) {
          place(i, x0 + dx, yItem, colW);
          yItem += heightOf(i);
        }
        dx += colW;
        used = Math.max(used, dx);
        rowH = Math.max(rowH, colH);
      }
    } else {
      // One row with items as wide as their text when that fits, else columns of equal width.
      const widths = entries.map((_, i) => widthOf(i));
      const total = widths.reduce((sum, w) => sum + w, 0);
      const oneRow = total + 2 * bw + (widths.length - 1) * itemGap < limit;
      const widest = Math.max(0, ...widths);
      const gap = fraction ? 0 : itemGap;
      widths.forEach((w, i) => {
        const step = (oneRow ? w : widest) + gap;
        if (dx > 0 && step + bw + dx - itemGap >= limit) {
          dx = 0;
          y += rowH;
          rowH = 0;
        }
        place(i, x0 + dx, y, w + itemGap);
        used = Math.max(used, oneRow ? dx + step : dx + w + itemGap);
        dx += step;
        rowH = Math.max(rowH, heightOf(i));
      });
    }
    width = x0 + used;
    y += rowH + ITEM_GAP;
  }

  let title: LegendBoxes['title'];
  if (hasTitle) {
    title = {
      text: titleText,
      font: titleFont,
      ...(titleStyled.runs ? { runs: titleStyled.runs } : {}),
      x: bw + titlePad,
      // Plotly puts the baseline 1.3 font sizes below the border.
      y: bw + (options.roomy ? ITEM_GAP : 0.3 * titleFont.size),
    };
    const pad = titleLeft ? 2 * ITEM_GAP : 0;
    width = Math.max(width, bw + 2 * titlePad + titleBox.width + pad);
    if (titleLeft) y = Math.max(y, bw + ITEM_GAP + titleBox.height + ITEM_GAP);
  }
  if (entries.length === 0 && !hasTitle) return { width: 0, height: 0, items, title };
  const round = options.roomy ? (v: number) => v : Math.ceil;
  const height = round(y + bw);
  width = round(width + bw);

  // Centered / right-aligned top titles move once the width is known.
  if (title && titleOnTop && titleSide !== 'top' && titleSide !== 'top left') {
    const free = width - 2 * (bw + titlePad) - titleBox.width;
    title.x += titleSide === 'top center' ? free / 2 : free;
  }

  // Taller than `maxheight`: the box keeps that height and the content scrolls in it.
  const limit = legendMaxHeight(
    legend,
    options.plotHeight ?? options.figureHeight,
    options.figureHeight,
  );
  if (height > limit) {
    return { width: width + SCROLLBAR_ROOM, height: limit, contentHeight: height, items, title };
  }
  return { width, height, items, title };
}

/** Resolve `auto` anchors (Plotly: by thirds of the reference). */
export function legendAnchors(legend: FullLegend): { x: string; y: string } {
  const x =
    legend.xanchor !== 'auto'
      ? legend.xanchor
      : legend.x >= 2 / 3
        ? 'right'
        : legend.x > 1 / 3
          ? 'center'
          : 'left';
  const y =
    legend.yanchor !== 'auto'
      ? legend.yanchor
      : legend.y >= 2 / 3
        ? 'top'
        : legend.y > 1 / 3
          ? 'middle'
          : 'bottom';
  return { x, y };
}

/** Top-left corner of the legend box, container px. @internal */
export function legendOrigin(
  legend: FullLegend,
  size: { width: number; height: number },
  plotArea: Readonly<ViewportRect>,
  box: { width: number; height: number },
): { left: number; top: number } {
  const a = legendAnchors(legend);
  const ax =
    legend.xref === 'paper' ? plotArea.x + legend.x * plotArea.width : legend.x * size.width;
  const ay =
    legend.yref === 'paper'
      ? plotArea.y + (1 - legend.y) * plotArea.height
      : (1 - legend.y) * size.height;
  return {
    left: ax - anchorFraction(a.x) * box.width,
    top: ay - anchorFraction(a.y) * box.height,
  };
}

/**
 * Margin the legend needs to stay inside the figure, solving
 * Plotly-style for the plot size the pushed margin leaves: e.g. a legend at `x = 1.02` anchored
 * left needs `r = (0.02·(W − l) + w) / 1.02`. `margin` holds the figure's base margins.
 * @internal
 */
export function legendMarginPush(
  legend: FullLegend,
  size: { width: number; height: number },
  margin: { l: number; r: number; t: number; b: number },
  box: { width: number; height: number },
): MarginPush | undefined {
  const a = legendAnchors(legend);
  return anchoredMarginPush(
    {
      x: legend.x,
      y: legend.y,
      xref: legend.xref,
      yref: legend.yref,
      xanchor: a.x as AnchoredBox['xanchor'],
      yanchor: a.y as AnchoredBox['yanchor'],
    },
    size,
    margin,
    box,
    legend.orientation,
  );
}

/** Whether the legend `id` (`'legend'`, `'legend2'`, …) is drawn at all. */
export function legendShown(fullLayout: FullLayout, id = 'legend'): boolean {
  const legend = fullLayout[id] as FullLegend | undefined;
  return fullLayout.showlegend === true && legend !== undefined && legend.visible !== false;
}
