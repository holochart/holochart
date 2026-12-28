/**
 * Axis geometry (plan E3.4): where the axis line, tick marks, tick labels, dividers, title, grid
 * and zero line of one cartesian axis go, in container px (top-left origin). Pure: the only impure
 * input, text measurement, is injected, so every decision here is unit-testable.
 *
 * ## Frame
 *
 * An axis is drawn against one edge of the plot area (its `anchor` axis' domain edge, or a paper
 * `position` for `anchor: 'free'`), pushed outward by `margin.pad`. `sgn` is the outward
 * direction across the axis in container px: +1 for bottom x axes and right y axes, −1 for top x
 * and left y axes. Everything "outside" (line, outside ticks, labels, title) stacks outward from
 * the edge; inside ticks and labels go the other way. The automargin need of an axis is how far
 * its outermost element reaches past the edge.
 *
 * Lines and ticks are axis-aligned rects: the rect primitive snaps their edges to device pixels,
 * so 1 px lines stay crisp at any DPR (E2.7). Dashed grid lines use the line primitive instead
 * (dash patterns), with centers snapped by the view.
 */
import {
  computeTicks,
  createScale,
  createTickFormatter,
  layoutTickLabels,
  multicategoryLevels,
  type AxisType,
  type FullAxis,
  type Scale,
  type Tick,
} from '@mk7s/holochart-core';
import type {
  RGBA,
  TextAnchorX,
  TextAnchorY,
  TextFont,
  TextRunLines,
} from '@mk7s/holochart-render';
import {
  LINE_HEIGHT,
  measureStyled,
  rgba,
  styledText,
  textFont,
  type FullFont,
  type MeasureLine,
} from '../shared/text.ts';

/**
 * The parts of the runtime's `AxisInfo` the geometry needs (tests pass plain objects).
 * @internal
 */
export interface AxisLike {
  readonly id: string;
  readonly letter: 'x' | 'y';
  readonly type: AxisType;
  readonly full: FullAxis;
  readonly scale: Scale;
  /** Container px of `range[0]` and `range[1]` along the axis. */
  readonly start: number;
  readonly end: number;
  l2c(l: number): number;
}

/** An axis-aligned rect in container px. @internal */
export interface RectItem {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  color: RGBA;
  /**
   * A hatch pattern drawn instead of `color` (legend glyphs, plan E8.10; see `RectBatch`): Plotly
   * pattern attributes (their first item), the fill color they default to, an opacity and the
   * CSS color behind the rect.
   */
  pattern?: {
    attributes: Readonly<Record<string, unknown>>;
    color: RGBA;
    opacity: number;
    background: unknown;
  };
}

/** A dashed line segment in container px (center line). @internal */
export interface DashItem {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  color: RGBA;
  width: number;
  dash: string;
}

/** A text label in container px. @internal */
export interface LabelItem {
  text: string;
  x: number;
  y: number;
  anchorX: TextAnchorX;
  anchorY: TextAnchorY;
  /** Degrees, clockwise on screen (Plotly `tickangle`). */
  angle: number;
  font: TextFont;
  color: RGBA;
  /** Alignment of the lines of a multi-line label (default: follows `anchorX`). */
  align?: 'left' | 'center' | 'right';
  /** Rich text runs (E2.10; see `styledText`); `text` is then the plain equivalent. */
  runs?: TextRunLines;
}

/** Where an axis (or a mirror of it) is drawn. @internal */
export interface AxisFrame {
  /** Cross-axis container px of the edge the axis is drawn on (already pushed out by `pad`). */
  cross: number;
  /** Outward direction across the axis in container px. */
  sgn: 1 | -1;
}

/** A mirrored axis line (and ticks with `mirror: 'ticks' | 'allticks'`). @internal */
export interface MirrorFrame extends AxisFrame {
  ticks: boolean;
}

/** Everything drawn for one axis except its grid (see {@link gridGeometry}). @internal */
export interface AxisGeometry {
  /** Axis lines, tick marks and dividers. */
  rects: RectItem[];
  /** Tick labels (row 1 and multicategory row 2) and the title. */
  labels: LabelItem[];
  /** How far past `frame.cross` (outward) the outermost element reaches, in px (≥ 0). */
  extent: number;
  /** The same without the title: line, ticks and tick labels. */
  labelExtent: number;
  /** How far the tick labels reach past the low and high end of the axis along it, px (≥ 0). */
  overflow: [low: number, high: number];
  /** How far into the plot the inside tick labels reach, in px. */
  insideExtent: number;
  /** The tick-label angle in use (after `tickangle: 'auto'`). */
  angle: number;
}

/** Gap between tick marks (or the axis line) and tick labels, px. */
export const LABEL_GAP = 3;
/** Gap between the two label rows of a multicategory axis, px. */
export const ROW_GAP = 4;
/** Default distance between tick labels and the axis title when `title.standoff` is unset, px. */
export const TITLE_STANDOFF = 10;

const DEG = Math.PI / 180;

/** Bounds of a label box relative to its anchor (screen px, +y down), after rotation. */
export interface LabelBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

/**
 * Bounds of a `w × h` text box anchored at the origin by `anchorX`/`anchorY`, rotated clockwise
 * by `angle` degrees about the anchor (the text primitive's convention).
 * @internal
 */
export function labelBounds(
  w: number,
  h: number,
  anchorX: TextAnchorX,
  anchorY: TextAnchorY,
  angle: number,
): LabelBounds {
  const x0 = anchorX === 'left' ? 0 : anchorX === 'center' ? -w / 2 : -w;
  const y0 = anchorY === 'top' ? 0 : anchorY === 'middle' ? -h / 2 : -h;
  const c = Math.cos(angle * DEG);
  const s = Math.sin(angle * DEG);
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [x, y] of [
    [x0, y0],
    [x0 + w, y0],
    [x0, y0 + h],
    [x0 + w, y0 + h],
  ] as const) {
    // Clockwise on screen with +y down.
    const rx = x * c - y * s;
    const ry = x * s + y * c;
    minX = Math.min(minX, rx);
    maxX = Math.max(maxX, rx);
    minY = Math.min(minY, ry);
    maxY = Math.max(maxY, ry);
  }
  return { minX, maxX, minY, maxY };
}

/** Normalize an angle to (−180, 180]. */
function normAngle(a: number): number {
  let r = a % 360;
  if (r <= -180) r += 360;
  if (r > 180) r -= 360;
  return r;
}

/**
 * Anchors of a tick label so its box starts at the label line (`cross`, outward `sgn`), like
 * Plotly: unrotated x labels hang centered under the tick; rotated x labels start (or end) at the
 * tick; y labels are right/left aligned; other rotations are centered on the tick. Returns the
 * anchors and the extra outward shift that keeps the rotated box off the label line.
 * @internal
 */
export function tickLabelAnchor(
  letter: 'x' | 'y',
  sgn: 1 | -1,
  angle: number,
  w: number,
  h: number,
): { anchorX: TextAnchorX; anchorY: TextAnchorY; shift: number } {
  const a = normAngle(angle);
  if (letter === 'x') {
    if (a === 0 || a === 180) {
      return { anchorX: 'center', anchorY: sgn > 0 ? 'top' : 'bottom', shift: 0 };
    }
    // Clockwise text hangs down-right from its start: start at the tick below the axis, end at
    // the tick above it.
    const startAtTick = a > 0 === sgn > 0;
    const shift = (h / 2) * Math.abs(Math.cos(a * DEG));
    return { anchorX: startAtTick ? 'left' : 'right', anchorY: 'middle', shift };
  }
  if (a === 0 || a === 180) {
    return { anchorX: sgn > 0 ? 'left' : 'right', anchorY: 'middle', shift: 0 };
  }
  // Rotated y labels: centered, pushed out by half their rotated width.
  const b = labelBounds(w, h, 'center', 'middle', a);
  return { anchorX: 'center', anchorY: 'middle', shift: (b.maxX - b.minX) / 2 };
}

/**
 * The ticks of an axis (core `computeTicks`). Works around the runtime building multicategory
 * scales from joined `'group/item'` category strings (no `multicategories`): the group is then
 * split off the label so the second label row and dividers still work.
 *
 * With `tickmode: 'sync'` the ticks are those of the overlaid axis, looked up in `axes`.
 * @internal
 */
export function axisTicks(
  axis: Pick<AxisLike, 'type' | 'scale' | 'full'>,
  axes?: ReadonlyMap<string, Pick<AxisLike, 'type' | 'scale' | 'full'>>,
): Tick[] {
  const { overlaying, tickmode } = axis.full;
  const main = tickmode === 'sync' && overlaying ? axes?.get(overlaying) : undefined;
  if (main) return syncTicks(axis, main);
  const ticks = computeTicks(axis.scale, axis.full);
  // A scale built from plain categories has one empty group per category.
  const grouped = axis.scale.multicategories.some(([g]) => g !== '');
  if (axis.type !== 'multicategory' || grouped) return ticks;
  for (const t of ticks) {
    if (t.minor === true || (t.text2 !== undefined && t.text2 !== '')) continue;
    const cut = t.text.indexOf('/');
    if (cut < 0) continue;
    t.text2 = t.text.slice(0, cut);
    t.text = t.text.slice(cut + 1);
  }
  return ticks;
}

/**
 * `tickmode: 'sync'` (Plotly's `syncTicks`): a tick of `axis` at the position of every tick of the
 * axis it overlays, labelled with the precision of its own automatic ticks.
 */
function syncTicks(
  { scale, full }: Pick<AxisLike, 'scale' | 'full'>,
  main: Pick<AxisLike, 'type' | 'scale' | 'full'>,
): Tick[] {
  const [m0, m1] = main.scale.range;
  const [r0, r1] = scale.range;
  // Both axes cover the same pixels, so a position is the same fraction of either range.
  const ticks: Tick[] = axisTicks(main)
    .filter((t) => t.noTick !== true)
    .map((t) => ({
      l: r0 + ((t.l - m0) / (m1 - m0)) * (r1 - r0),
      text: '',
      ...(t.minor ? { minor: true } : {}),
    }));
  const major = ticks.filter((t) => !t.minor);
  const { tickvals: _vals, ticktext: _text, ...rest } = full;
  const fmt = createTickFormatter(scale, { ...rest, tickmode: 'auto' } as FullAxis);
  fmt.inCalcTicks = true;
  fmt.first = major[0]?.l;
  fmt.last = major.at(-1)?.l;
  for (const t of major) Object.assign(t, fmt.label(t.l));
  return ticks;
}

/**
 * A copy of `scale` with its own range and length, so ticks can be computed for a hypothetical
 * layout (automargin) without touching the runtime's scale.
 */
export function cloneScale(scale: Scale, length: number): Scale {
  const copy = createScale({
    type: scale.type,
    range: scale.range,
    length,
    ...(scale.categories.length > 0 ? { categories: scale.categories } : {}),
    ...(scale.multicategories.length > 0 ? { multicategories: scale.multicategories } : {}),
    // Range breaks (E3.8): the same compressed linear space.
    ...(scale.breaks ? { breaks: scale.breaks } : {}),
  });
  return copy;
}

function inRange(axis: AxisLike, p: number): boolean {
  const lo = Math.min(axis.start, axis.end);
  const hi = Math.max(axis.start, axis.end);
  return p >= lo - 0.5 && p <= hi + 0.5;
}

/** Options for {@link axisGeometry}. @internal */
export interface AxisGeometryOptions {
  measure: MeasureLine;
  /** Figure size (for `ticklabeloverflow: 'hide past div'`); infinite: keep every label. */
  width: number;
  height: number;
  /** Mirrors of the axis line (`mirror`). */
  mirrors?: readonly MirrorFrame[];
  /** Extend the main axis line past both ends by this many px (to join the counter axis line). */
  lineOverhang?: number;
  /** Px between the tick labels and the title that something else takes (a range slider). */
  titleOffset?: number;
  /**
   * Turn the tick labels and place the title exactly as Plotly does, in a figure that has this many
   * px outside the axis. Unset: the title is just outside the tick labels.
   */
  titleRoom?: number;
  /** Receive the title's geometry when the axis draws one. */
  onTitle?(label: LabelItem): void;
}

interface PlacedLabel {
  item: LabelItem;
  bounds: LabelBounds;
}

function place(
  item: LabelItem,
  w: number,
  h: number,
  out: PlacedLabel[],
  labels: LabelItem[],
): PlacedLabel {
  const placed = { item, bounds: labelBounds(w, h, item.anchorX, item.anchorY, item.angle) };
  out.push(placed);
  labels.push(item);
  return placed;
}

/** Outward reach of a placed label past `cross`, px. */
function reach(p: PlacedLabel, letter: 'x' | 'y', cross: number, sgn: 1 | -1): number {
  const { item, bounds } = p;
  if (letter === 'x')
    return sgn * ((sgn > 0 ? item.y + bounds.maxY : item.y + bounds.minY) - cross);
  return sgn * ((sgn > 0 ? item.x + bounds.maxX : item.x + bounds.minX) - cross);
}

/** Along-axis span of a placed label, container px. */
function alongSpan(p: PlacedLabel, letter: 'x' | 'y'): [number, number] {
  const { item, bounds } = p;
  return letter === 'x'
    ? [item.x + bounds.minX, item.x + bounds.maxX]
    : [item.y + bounds.minY, item.y + bounds.maxY];
}

/** The room Plotly wants around tick labels before it turns them. */
function angleRule(
  f: FullAxis,
  type: AxisType,
  position: string,
): { pad: number; boundary?: number } {
  if (f.tickson === 'boundaries' || (type === 'multicategory' && f.showdividers))
    return { pad: 2 + (f.ticks ? f.tickwidth / 2 : 0), boundary: f.ticklen };
  return { pad: /top|bottom|left|right/.test(position) ? f.tickwidth + 6 : 0 };
}

/**
 * Plotly's place for an axis title (`drawTitle` in `cartesian/axes.js`, and `titles.draw`): at a
 * fixed distance from the axis, whatever its tick labels need, then moved off the labels it covers
 * and back into the figure. `top` is where the title's box starts, down or to the right.
 */
function plotlyTitle(
  axis: AxisLike,
  { cross, sgn }: AxisFrame,
  room: number,
  box: { width: number; height: number; lines: number },
  labels: readonly PlacedLabel[],
  labelOuter: number,
): { top: number; extent: number } {
  const { full: f, letter } = axis;
  const title = f.title as { font: FullFont; standoff?: number };
  const { size } = title.font;
  const breaks = (box.lines - 1) * LINE_HEIGHT;
  const inside = String(f.ticklabelposition).startsWith('inside');
  const depth = Math.max(0, sgn * (labelOuter - cross));
  // From the axis to the baseline of the first line.
  let out: number;
  if (title.standoff !== undefined)
    out = depth + title.standoff + size * (sgn > 0 ? 0.7 : 0.35 + breaks);
  else {
    if (axis.type === 'multicategory') out = depth;
    else {
      out = 10 + (inside ? 0.5 : 1.5) * size + (f.linewidth ? f.linewidth - 1 : 0);
      if (inside && f.ticks === 'outside') out += f.ticklen;
    }
    if (!inside) {
      // Room for the labels: by the side of the axis, and half a line less without them.
      const lines = letter === 'x' ? (sgn > 0 ? 1.5 : 1) : sgn > 0 ? 1 : 0.5;
      out += size * (f.showticklabels ? lines : sgn > 0 ? 0.5 : 0);
    }
  }
  // The baseline is one font size into the box, and the glyphs fill all but 0.09 of it.
  let top = cross + sgn * out - size;
  const air = 0.09 * size;
  const edge = (t: number, outer: boolean): number =>
    outer === sgn > 0 ? t + box.height - air : t + air;
  const free = room - sgn * (edge(top, true) - cross);
  let move = Math.min(0, free);
  if (free > 0 && axis.type !== 'multicategory') {
    const gap = title.standoff === undefined ? 2 : 0;
    const mid = (axis.start + axis.end) / 2;
    const inner = edge(top, false);
    for (const p of labels) {
      const [a0, a1] = alongSpan(p, letter);
      const far = cross + sgn * (reach(p, letter, cross, sgn) - 0.09 * p.item.font.size);
      if (a0 - gap < mid + box.width / 2 && a1 + gap > mid - box.width / 2)
        move = Math.max(move, sgn * (far - inner) + gap);
    }
    move = Math.min(move, free);
  }
  top += sgn * move;
  // What a shifted axis next to this one keeps clear of (Plotly's `_fullDepth`).
  const own = sgn > 0 ? 0 : size * (breaks ? breaks + LINE_HEIGHT : 1);
  return { top, extent: out + Math.abs(move) + own };
}

/**
 * Lines, ticks, labels and title of one axis (everything but the grid), plus the outward extent
 * automargin needs. `ticks` are the axis' ticks (see {@link axisTicks}).
 * @internal
 */
export function axisGeometry(
  axis: AxisLike,
  frame: AxisFrame,
  ticks: readonly Tick[],
  options: AxisGeometryOptions,
): AxisGeometry {
  const f = axis.full;
  const letter = axis.letter;
  const { cross, sgn } = frame;
  const rects: RectItem[] = [];
  const labels: LabelItem[] = [];
  const placed: PlacedLabel[] = [];
  let extent = 0;
  const bump = (d: number): void => {
    if (d > extent) extent = d;
  };

  // along = position along the axis, c0/c1 = cross-axis span.
  const rect = (a0: number, a1: number, c0: number, c1: number, color: RGBA): void => {
    const lo = Math.min(a0, a1);
    const hi = Math.max(a0, a1);
    const clo = Math.min(c0, c1);
    const chi = Math.max(c0, c1);
    rects.push(
      letter === 'x'
        ? { x0: lo, x1: hi, y0: clo, y1: chi, color }
        : { x0: clo, x1: chi, y0: lo, y1: hi, color },
    );
  };

  const lo = Math.min(axis.start, axis.end);
  const hi = Math.max(axis.start, axis.end);
  const lw = f.showline ? f.linewidth : 0;
  const lineColor = rgba(f.linecolor);
  const overhang = options.lineOverhang ?? 0;
  if (lw > 0) {
    rect(lo - overhang, hi + overhang, cross, cross + sgn * lw, lineColor);
    bump(lw);
  }
  const mirrors = options.mirrors ?? [];
  for (const m of mirrors) {
    if (lw > 0) rect(lo - overhang, hi + overhang, m.cross, m.cross + m.sgn * lw, lineColor);
  }

  // Tick marks.
  const major = ticks.filter((t) => t.minor !== true);
  const minor = ticks.filter((t) => t.minor === true);
  const tickColor = rgba(f.tickcolor);
  const marks = (
    list: readonly Tick[],
    placement: '' | 'inside' | 'outside',
    len: number,
    width: number,
    color: RGBA,
    fr: AxisFrame,
    lineW: number,
  ): void => {
    if (placement === '' || len <= 0 || width <= 0) return;
    for (const t of list) {
      if (t.noTick === true) continue;
      const p = axis.l2c(t.l);
      if (!Number.isFinite(p) || !inRange(axis, p)) continue;
      const c0 = placement === 'outside' ? fr.cross + fr.sgn * lineW : fr.cross;
      const c1 = placement === 'outside' ? c0 + fr.sgn * len : c0 - fr.sgn * len;
      rect(p - width / 2, p + width / 2, c0, c1, color);
    }
  };
  const ticksPlacement = f.ticks as '' | 'inside' | 'outside';
  const minorPlacement = f.minor.ticks as '' | 'inside' | 'outside';
  const minorLen = f.minor.ticklen ?? f.ticklen * 0.6;
  const minorWidth = f.minor.tickwidth ?? f.tickwidth;
  const minorColor = rgba(f.minor.tickcolor ?? f.tickcolor);
  marks(major, ticksPlacement, f.ticklen, f.tickwidth, tickColor, frame, lw);
  marks(minor, minorPlacement, minorLen, minorWidth, minorColor, frame, lw);
  const mirrorTicks = mirrors.filter((m) => m.ticks);
  for (const m of mirrorTicks) {
    marks(major, ticksPlacement, f.ticklen, f.tickwidth, tickColor, m, lw);
    marks(minor, minorPlacement, minorLen, minorWidth, minorColor, m, lw);
  }
  const outsideTicks = Math.max(
    ticksPlacement === 'outside' ? f.ticklen : 0,
    minorPlacement === 'outside' ? minorLen : 0,
  );
  bump(lw + outsideTicks);

  // Tick labels.
  const plotly = options.titleRoom !== undefined;
  let angle = 0;
  const tickfont = f.tickfont as FullFont;
  const position = String(f.ticklabelposition);
  const inside = position.startsWith('inside');
  const labelSgn = (inside ? -sgn : sgn) as 1 | -1;
  let labelOuter = cross + sgn * (lw + outsideTicks);
  let insideExtent = 0;
  if (f.showticklabels) {
    const shown = ticks.filter((t) => t.text !== '');
    const baseFont = textFont(tickfont);
    const texts = shown.map((t) => styledText(t.text, baseFont).text);
    const positions = shown.map((t) => axis.l2c(t.labelL ?? t.l) + f.ticklabelshift);
    const lineMeasure = (line: string): number => options.measure(line, baseFont);
    const tickangle = f.tickangle as number | 'auto';
    const lay = layoutTickLabels({
      positions,
      texts: texts.map((t) => t.replace(/\n/g, '<br>')),
      measure: lineMeasure,
      fontSize: tickfont.size,
      axisLetter: letter,
      tickangle,
      // Plotly keeps the labels between the powers of ten level.
      autotickangles:
        plotly && shown.some((t) => t.fontScale === 0.75) ? [0] : (f.autotickangles as number[]),
      ...(plotly && { plotly: angleRule(f, axis.type, position) }),
    });
    angle = lay.angle;
    // Labels beside the ticks need no room for them in Plotly's look.
    const beside = plotly && position.includes(' ') && f.tickson !== 'boundaries';
    const startCross = inside
      ? cross - sgn * ((ticksPlacement === 'inside' && !beside ? f.ticklen : 0) + LABEL_GAP)
      : cross + sgn * (lw + (beside ? 0 : outsideTicks) + LABEL_GAP);
    const nudge = beside ? (f.tickwidth + lw) / 2 : 0;
    const base = startCross + labelSgn * f.ticklabelstandoff;
    const color = rgba(tickfont.color);
    const limits: [number, number] =
      f.ticklabeloverflow === 'allow' || options.width === Infinity
        ? [-Infinity, Infinity]
        : f.ticklabeloverflow === 'hide past domain'
          ? [lo - 0.5, hi + 0.5]
          : [-0.5, (letter === 'x' ? options.width : options.height) + 0.5];
    let row1Reach = 0;
    shown.forEach((t, i) => {
      if (lay.visible[i] !== true) return;
      const p = positions[i] as number;
      if (!Number.isFinite(p) || !inRange(axis, axis.l2c(t.labelL ?? t.l))) return;
      const styled = styledText(t.text, textFont(tickfont, t.fontScale ?? 1));
      const { text, font } = styled;
      const box = measureStyled(styled, options.measure);
      // Slanted y labels end (or start) at the tick in Plotly's look, as unrotated ones do.
      const slanted = plotly && letter === 'y' && normAngle(angle) % 90 !== 0;
      const anchor = tickLabelAnchor(letter, labelSgn, slanted ? 0 : angle, box.width, box.height);
      let { anchorX, anchorY } = anchor;
      // `ticklabelposition: '… left' | '… right' | '… top' | '… bottom'` moves labels beside the
      // tick instead of centering them on it (unrotated labels only).
      if (angle === 0) {
        if (letter === 'x' && position.endsWith('left')) anchorX = 'right';
        else if (letter === 'x' && position.endsWith('right')) anchorX = 'left';
        else if (letter === 'y' && position.endsWith('top')) anchorY = 'bottom';
        else if (letter === 'y' && position.endsWith('bottom')) anchorY = 'top';
      }
      const c = base + labelSgn * anchor.shift;
      const item: LabelItem = {
        text,
        x: letter === 'x' ? p + (anchorX === 'left' ? nudge : -nudge) : c,
        y: letter === 'x' ? c : p,
        anchorX,
        anchorY,
        angle,
        font,
        color,
        ...(styled.runs ? { runs: styled.runs } : {}),
      };
      const bounds = labelBounds(box.width, box.height, anchorX, anchorY, angle);
      const candidate = { item, bounds };
      const [s0, s1] = alongSpan(candidate, letter);
      if (s0 < limits[0] || s1 > limits[1]) return;
      place(item, box.width, box.height, placed, labels);
      row1Reach = Math.max(row1Reach, reach(candidate, letter, base, labelSgn));
    });

    // Multicategory: group labels on a second row, dividers between groups.
    let rowsEnd = base + labelSgn * row1Reach;
    if (axis.type === 'multicategory') {
      const levels = multicategoryLevels(axis.scale, ticks);
      // Plotly keeps 2 px to the ink of the labels, which ends above their line box, and a line
      // more to slanted ones.
      const gap =
        plotly && letter === 'x'
          ? 2 + (normAngle(angle) === 0 ? -0.183 : LINE_HEIGHT) * tickfont.size
          : ROW_GAP;
      const row2 = rowsEnd + labelSgn * gap;
      let row2Reach = 0;
      for (const g of levels.groups) {
        const p = axis.l2c(g.l);
        if (g.text === '' || !inRange(axis, p)) continue;
        const styled = styledText(g.text, textFont(tickfont));
        const { text, font } = styled;
        const box = measureStyled(styled, options.measure);
        const anchor = tickLabelAnchor(letter, labelSgn, 0, box.width, box.height);
        const item: LabelItem = {
          text,
          x: letter === 'x' ? p : row2,
          y: letter === 'x' ? row2 : p,
          anchorX: anchor.anchorX,
          anchorY: anchor.anchorY,
          angle: 0,
          font,
          color,
          ...(styled.runs ? { runs: styled.runs } : {}),
        };
        const pl = place(item, box.width, box.height, placed, labels);
        row2Reach = Math.max(row2Reach, reach(pl, letter, row2, labelSgn));
      }
      if (row2Reach > 0) rowsEnd = row2 + labelSgn * row2Reach;
      if (f.showdividers && f.dividerwidth > 0) {
        const dc = rgba(f.dividercolor);
        for (const l of levels.dividers) {
          const p = axis.l2c(l);
          rect(p - f.dividerwidth / 2, p + f.dividerwidth / 2, cross, rowsEnd, dc);
        }
      }
    }
    if (inside) {
      if (placed.length > 0) insideExtent = Math.max(0, labelSgn * (rowsEnd - cross));
    } else labelOuter = rowsEnd;
  }
  const overflow: [number, number] = [0, 0];
  for (const p of placed) {
    if (!inside) bump(reach(p, letter, cross, sgn));
    const [s0, s1] = alongSpan(p, letter);
    overflow[0] = Math.max(overflow[0], lo - s0);
    overflow[1] = Math.max(overflow[1], s1 - hi);
  }
  const labelExtent = Math.max(0, extent);

  // Title.
  const title = f.title as { text?: string; font?: FullFont; standoff?: number };
  const styled = title.font ? styledText(title.text ?? '', textFont(title.font)) : undefined;
  const titleText = styled?.text ?? '';
  if (styled && titleText !== '' && title.font) {
    const font = styled.font;
    const runs = styled.runs ? { runs: styled.runs } : {};
    const box = measureStyled(styled, options.measure);
    const offset = options.titleOffset ?? 0;
    const spot =
      options.titleRoom !== undefined && offset === 0
        ? plotlyTitle(axis, frame, options.titleRoom, box, placed, labelOuter)
        : undefined;
    // Under a range slider Plotly's title is half a font size further out.
    const standoff =
      offset + (title.standoff ?? TITLE_STANDOFF + (offset > 0 ? title.font.size / 2 : 0));
    const outer = sgn * Math.max(sgn * labelOuter, sgn * (cross + sgn * (lw + outsideTicks)));
    const c = spot?.top ?? outer + sgn * standoff;
    const mid = (axis.start + axis.end) / 2;
    const item: LabelItem = {
      text: titleText,
      x: letter === 'x' ? mid : c,
      y: letter === 'x' ? c : mid,
      anchorX: 'center',
      // A y title is rotated −90° (reads upward): the box' bottom faces +x.
      anchorY: spot || sgn > 0 ? 'top' : 'bottom',
      angle: letter === 'x' ? 0 : -90,
      font,
      color: rgba(title.font.color),
      ...runs,
    };
    const pl = place(item, box.width, box.height, placed, labels);
    bump(spot?.extent ?? reach(pl, letter, cross, sgn));
    options.onTitle?.(item);
  }
  return { rects, labels, extent: Math.max(0, extent), labelExtent, overflow, insideExtent, angle };
}

/** Grid lines, minor grid lines and the zero line of an axis across one subplot. @internal */
export interface GridGeometry {
  /** Solid minor, then major grid lines. */
  rects: RectItem[];
  /** The zero line, if shown (drawn above every grid line of the subplot). */
  zero: RectItem[];
  /** Dashed grid lines (`griddash` other than `solid`). */
  dashed: DashItem[];
}

/**
 * Grid geometry of `axis` across the cross-axis span `[c0, c1]` (container px) of one subplot.
 * `edges` are cross positions along the axis (container px) where an axis line sits: grid lines
 * within 1 px of them are skipped, as is a grid line under the zero line.
 * @internal
 */
export function gridGeometry(
  axis: AxisLike,
  ticks: readonly Tick[],
  c0: number,
  c1: number,
  edges: readonly number[] = [],
): GridGeometry {
  const f = axis.full;
  const rects: RectItem[] = [];
  const zero: RectItem[] = [];
  const dashed: DashItem[] = [];
  const letter = axis.letter;
  const near = (p: number, list: readonly number[]): boolean =>
    list.some((e) => Math.abs(e - p) < 1);

  const [r0, r1] = axis.scale.range;
  const zeroOk =
    f.zeroline &&
    axis.type === 'linear' &&
    Math.min(r0, r1) <= 0 &&
    Math.max(r0, r1) >= 0 &&
    f.zerolinewidth > 0 &&
    // Range breaks (E3.8): no zero line when 0 is hidden (raw 0 is linear 0 on such axes).
    axis.scale.breaks?.inBreak(0) !== true;
  const zeroP = zeroOk ? axis.l2c(0) : NaN;
  const showZero = zeroOk && Number.isFinite(zeroP) && !near(zeroP, edges);

  const add = (
    p: number,
    width: number,
    color: RGBA,
    dash: string,
    out: RectItem[] = rects,
  ): void => {
    if (dash !== '' && dash !== 'solid') {
      dashed.push(
        letter === 'x'
          ? { x0: p, x1: p, y0: c0, y1: c1, color, width, dash }
          : { x0: c0, x1: c1, y0: p, y1: p, color, width, dash },
      );
      return;
    }
    const a0 = p - width / 2;
    const a1 = p + width / 2;
    out.push(
      letter === 'x'
        ? { x0: a0, x1: a1, y0: Math.min(c0, c1), y1: Math.max(c0, c1), color }
        : { x0: Math.min(c0, c1), x1: Math.max(c0, c1), y0: a0, y1: a1, color },
    );
  };

  const lines = (minor: boolean): void => {
    // The overlaid axis draws the grid that both share.
    const show = f.tickmode !== 'sync' && (minor ? f.minor.showgrid : f.showgrid);
    const width = minor ? (f.minor.gridwidth ?? f.gridwidth) : f.gridwidth;
    if (!show || width <= 0) return;
    const color = rgba(minor ? (f.minor.gridcolor ?? f.gridcolor) : f.gridcolor);
    const dash = String(minor ? (f.minor.griddash ?? f.griddash) : f.griddash);
    for (const t of ticks) {
      if ((t.minor === true) !== minor || t.noTick === true) continue;
      const p = axis.l2c(t.l);
      if (!Number.isFinite(p) || !inRange(axis, p) || near(p, edges)) continue;
      if (showZero && Math.abs(p - zeroP) < 1) continue;
      add(p, width, color, dash);
    }
  };
  lines(true);
  lines(false);
  if (showZero) {
    add(zeroP, f.zerolinewidth, rgba(f.zerolinecolor), 'solid', zero);
    // On the edge of the plot, half of it is clipped. Of a thin line, both edges can round to the
    // clipped side: keep a pixel of the plot covered.
    const r = zero[0]!;
    const lo = Math.min(axis.start, axis.end) + 1;
    const hi = Math.max(axis.start, axis.end) - 1;
    const [k0, k1] = letter === 'x' ? (['x0', 'x1'] as const) : (['y0', 'y1'] as const);
    r[k0] = Math.min(r[k0], hi);
    r[k1] = Math.max(r[k1], lo);
  }
  return { rects, zero, dashed };
}

/** Line height used for label boxes (matches the text primitive's `lineHeight`). */
export const LABEL_LINE_HEIGHT = LINE_HEIGHT;
