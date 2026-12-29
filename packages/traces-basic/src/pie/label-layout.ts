/**
 * Where a pie's labels and title go (plan E9.11), ported from plotly.js' `traces/pie/plot.js`:
 * outside labels (`transformOutsideText`), how they avoid each other (`scootLabels`), the leader
 * lines to moved labels (`plotTextLines`) and the title (`positionTitleInside` / `…Outside`).
 *
 * Holochart addition: after scooting, outside labels are kept inside the figure and apart from
 * each other ({@link fitOutsideLabels}); Plotly lets them overflow. With `automargin` the margins
 * grow to hold them first (`margins.ts`).
 *
 * With `layout.uniformtext` (E4.6), slice fonts are raised to `minsize` and every label is drawn at
 * the size negotiated across the chart's pies ({@link PieTextLayout}).
 *
 * Pure, in container px like `text.ts`.
 */
import {
  isArrayLike,
  localeOf,
  uniformFontSize,
  uniformTextOf,
  uniformTextScale,
  uniformTextSize,
  type FullLayout,
  type FullTrace,
  type RGBAColor,
  type UniformText,
  type UniformTextItem,
} from '@mk7s/holochart-core';
import { type TextFont, type TextRunLines } from '@mk7s/holochart-render';
import { labelContent, scaleRuns, type RichLabel } from '../shared/rich-text.ts';
import { sliceCenter, type PieCalc, type PieLayout, type PieSlice } from './calc.ts';
import { castOption, DEFAULT_LINE } from './helpers.ts';
import {
  type InsideOrientation,
  type TextBox,
  sliceText,
  type FontContainer,
  container,
  chain,
  toFont,
  colorOf,
  type LabelFont,
  insideFont,
  titleFont,
  labelBox,
  type SliceTextTransform,
  transformInsideText,
} from './text.ts';

export type PieTextPosition = 'inside' | 'outside' | 'auto' | 'none';
/** The `textposition` of a slice (first filled entry of an array; `undefined` for a gap). */
export function slicePosition(trace: FullTrace, slice: PieSlice): PieTextPosition | undefined {
  const v = castOption(trace['textposition'], slice.pts);
  return v === 'inside' || v === 'outside' || v === 'auto' || v === 'none' ? v : undefined;
}

/** Font of an outside label (Plotly's `determineOutsideTextFont`). */
export function outsideFont(trace: FullTrace, slice: PieSlice, fullLayout: FullLayout): LabelFont {
  const fonts = [
    container(trace, 'outsidetextfont'),
    container(trace, 'textfont'),
    fullLayout.font as unknown as FontContainer,
  ];
  return {
    font: toFont(fonts, slice.pts),
    color: colorOf(chain(fonts, 'color', slice.pts)) ?? DEFAULT_LINE,
  };
}

/**
 * An outside label next to the slice's outer edge midpoint `pxmid` (px relative to the center,
 * y down), pushed away diagonally so it clears the edge (Plotly's `transformOutsideText`).
 */
export function transformOutsideText(
  box: TextBox,
  pxmid: readonly [number, number],
): SliceTextTransform {
  const [x, y] = pxmid;
  let dx = box.width / 2;
  let dy = box.height / 2;
  if (x < 0) dx *= -1;
  if (y < 0) dy *= -1;
  const ratio = y === 0 ? (x === 0 ? 0 : Infinity) : (x * x) / (y * y);
  return {
    scale: 1,
    rCenter: 1,
    rotate: 0,
    x: dx + (Math.abs(dy) * (dx > 0 ? 1 : -1)) / 2,
    y: Number.isFinite(ratio) ? dy / (1 + ratio) : 0,
    outside: true,
  };
}

// ---- Outside label collisions (Plotly's scootLabels) --------------------------------------------

/** Placement state of one visible slice's label (Plotly's calcdata point fields). */
export interface LabelPoint {
  /** Index in `calc.slices`. */
  readonly index: number;
  readonly pts: readonly number[];
  readonly pull: number;
  /** Outer edge points relative to the center (y down): bisector, and both ends. */
  readonly pxmid: readonly [number, number];
  readonly px0: readonly [number, number];
  readonly px1: readonly [number, number];
  /** The slice's (pulled) center. */
  readonly cxFinal: number;
  readonly cyFinal: number;
  /** Outside labels only: vertical extent of the label, before `labelExtraY`. */
  yLabelMin?: number;
  yLabelMid?: number;
  yLabelMax?: number;
  /** Outside labels: horizontal extent, before `labelExtraX`. */
  xLabelMin?: number;
  xLabelMax?: number;
  labelExtraX: number;
  labelExtraY: number;
}

/**
 * Move outside labels apart vertically, quadrant by quadrant from the equator outwards, and (with
 * a `pull` array) away from slices pulled further than theirs (Plotly's `scootLabels`). Mutates
 * `labelExtraX` / `labelExtraY`.
 *
 * @param quadrants Visible slices by `[pxmid.y < 0 ? 0 : 1][pxmid.x < 0 ? 0 : 1]`.
 */
export function scootLabels(quadrants: LabelPoint[][][], pull: unknown): void {
  const pullArray = isArrayLike(pull);
  const pullOf = (p: LabelPoint): number => Number(castOption(pull, p.pts)) || 0;
  let yHalf = 0;
  let farthestY: (a: number, b: number) => number = Math.min;
  let farthestX: (a: number, b: number) => number = Math.min;
  let yDiffSign = -1;
  let xDiffSign = -1;
  let wholeSide: LabelPoint[] = [];

  const scootOne = (thisPt: LabelPoint, prevPt: LabelPoint | undefined): void => {
    const thisInnerY = (yHalf ? thisPt.yLabelMin : thisPt.yLabelMax)!;
    const thisOuterY = (yHalf ? thisPt.yLabelMax : thisPt.yLabelMin)!;
    const thisSliceOuterY = thisPt.cyFinal + farthestY(thisPt.px0[1], thisPt.px1[1]);
    if (prevPt) {
      const prevOuterY = prevPt.labelExtraY + (yHalf ? prevPt.yLabelMax! : prevPt.yLabelMin!);
      const newExtraY = prevOuterY - thisInnerY;
      // Only move labels vertically to clear other labels.
      if (newExtraY * yDiffSign > 0) thisPt.labelExtraY = newExtraY;
    }
    // Clearing slices is only needed with array pulls.
    if (!pullArray) return;
    for (let i = 0; i < wholeSide.length; i++) {
      const otherPt = wholeSide[i]!;
      // Only a slice pulled more than this one can overlap its label.
      if (otherPt === thisPt || pullOf(thisPt) >= pullOf(otherPt)) continue;
      if ((thisPt.pxmid[1] - otherPt.pxmid[1]) * yDiffSign > 0) {
        // Closer to the equator (all of these come first): move the label vertically away.
        const otherOuterY = otherPt.cyFinal + farthestY(otherPt.px0[1], otherPt.px1[1]);
        const newExtraY = otherOuterY - thisInnerY - thisPt.labelExtraY;
        if (newExtraY * yDiffSign > 0) thisPt.labelExtraY += newExtraY;
      } else if ((thisOuterY + thisPt.labelExtraY - thisSliceOuterY) * yDiffSign > 0) {
        // Farther from the equator: move horizontally, with room for the leader lines between.
        const xBuffer = 3 * xDiffSign * Math.abs(i - wholeSide.indexOf(thisPt));
        const otherOuterX = otherPt.cxFinal + farthestX(otherPt.px0[0], otherPt.px1[0]);
        const newExtraX =
          otherOuterX + xBuffer - (thisPt.cxFinal + thisPt.pxmid[0]) - thisPt.labelExtraX;
        if (newExtraX * xDiffSign > 0) thisPt.labelExtraX += newExtraX;
      }
    }
  };

  for (yHalf = 0; yHalf < 2; yHalf++) {
    const equatorFirst = yHalf
      ? (a: LabelPoint, b: LabelPoint) => a.pxmid[1] - b.pxmid[1]
      : (a: LabelPoint, b: LabelPoint) => b.pxmid[1] - a.pxmid[1];
    farthestY = yHalf ? Math.max : Math.min;
    yDiffSign = yHalf ? 1 : -1;
    for (let xHalf = 0; xHalf < 2; xHalf++) {
      farthestX = xHalf ? Math.max : Math.min;
      xDiffSign = xHalf ? 1 : -1;
      const thisQuad = quadrants[yHalf]![xHalf]!;
      thisQuad.sort(equatorFirst);
      const oppositeQuad = quadrants[1 - yHalf]![xHalf]!;
      wholeSide = oppositeQuad.concat(thisQuad);
      const outside = thisQuad.filter((p) => p.yLabelMid !== undefined);
      // The bottom half avoids the first label of the top half.
      const firstOpposite = yHalf ? oppositeQuad.find((p) => p.yLabelMid !== undefined) : undefined;
      for (let i = 0; i < outside.length; i++) {
        const prev = i ? outside[i - 1] : firstOpposite;
        scootOne(outside[i]!, prev);
      }
    }
  }
}

/**
 * Keep outside labels inside the figure and apart from each other (Holochart addition, after
 * {@link scootLabels}): labels are shifted horizontally into `[0, width]`, then vertically — top
 * to bottom so none crosses the top edge or overlaps a label above it, then bottom to top for the
 * bottom edge. Labels that overlap horizontally end up separated vertically.
 */
export function fitOutsideLabels(
  points: readonly LabelPoint[],
  size: { readonly width: number; readonly height: number },
): void {
  const labels = points.filter((p) => p.yLabelMid !== undefined);
  for (const p of labels) {
    const x0 = p.xLabelMin! + p.labelExtraX;
    const x1 = p.xLabelMax! + p.labelExtraX;
    if (x1 - x0 >= size.width) p.labelExtraX += size.width / 2 - (x0 + x1) / 2;
    else if (x0 < 0) p.labelExtraX -= x0;
    else if (x1 > size.width) p.labelExtraX -= x1 - size.width;
  }
  const top = (p: LabelPoint): number => p.yLabelMin! + p.labelExtraY;
  const bottom = (p: LabelPoint): number => p.yLabelMax! + p.labelExtraY;
  const overlapX = (a: LabelPoint, b: LabelPoint): boolean =>
    a.xLabelMin! + a.labelExtraX < b.xLabelMax! + b.labelExtraX &&
    b.xLabelMin! + b.labelExtraX < a.xLabelMax! + a.labelExtraX;
  const sorted = [...labels].sort(
    (a, b) => a.yLabelMid! + a.labelExtraY - (b.yLabelMid! + b.labelExtraY),
  );
  for (let i = 0; i < sorted.length; i++) {
    const p = sorted[i]!;
    let minTop = 0;
    for (let j = 0; j < i; j++) {
      const q = sorted[j]!;
      if (overlapX(p, q)) minTop = Math.max(minTop, bottom(q));
    }
    if (top(p) < minTop) p.labelExtraY += minTop - top(p);
  }
  for (let i = sorted.length - 1; i >= 0; i--) {
    const p = sorted[i]!;
    let maxBottom = size.height;
    for (let j = i + 1; j < sorted.length; j++) {
      const q = sorted[j]!;
      if (overlapX(p, q)) maxBottom = Math.min(maxBottom, top(q));
    }
    if (bottom(p) > maxBottom) p.labelExtraY -= bottom(p) - maxBottom;
  }
}

/**
 * The leader line from a slice's outer edge to its moved label (Plotly's `plotTextLines`), as
 * container px points; `null` when the label did not move.
 */
export function leaderLine(p: LabelPoint): [number, number][] | null {
  if (!p.labelExtraX && !p.labelExtraY) return null;
  const sx = p.cxFinal + p.pxmid[0];
  const sy = p.cyFinal + p.pxmid[1];
  const finalX = ((p.yLabelMax! - p.yLabelMin!) * (p.pxmid[0] < 0 ? -1 : 1)) / 4;
  const pts: [number, number][] = [[sx, sy]];
  if (p.labelExtraX) {
    const yFromX = (p.labelExtraX * p.pxmid[1]) / p.pxmid[0];
    const yNet = p.yLabelMid! + p.labelExtraY - sy;
    if (Math.abs(yFromX) > Math.abs(yNet)) {
      const x1 = sx + (yNet * p.pxmid[0]) / p.pxmid[1];
      pts.push([x1, sy + yNet], [sx + p.labelExtraX + finalX, sy + yNet]);
    } else {
      const x1 = sx + p.labelExtraX;
      pts.push([x1, sy + yFromX], [x1, sy + yNet], [x1 + finalX, sy + yNet]);
    }
  } else {
    const y = p.yLabelMid! + p.labelExtraY;
    pts.push([sx, y], [sx + finalX, y]);
  }
  // Stop at the label's near edge (labels are centered on their anchor, unlike Plotly's
  // start/end-anchored text), so the line never runs through the text.
  if (p.xLabelMin !== undefined && p.xLabelMax !== undefined) {
    const left = p.pxmid[0] < 0;
    const edge = left ? p.xLabelMax + p.labelExtraX + 2 : p.xLabelMin + p.labelExtraX - 2;
    for (let i = 1; i < pts.length; i++) {
      const q = pts[i]!;
      if (left ? q[0] < edge : q[0] > edge) q[0] = edge;
    }
  }
  return pts;
}

// ---- Whole-trace layout -------------------------------------------------------------------------

/** One placed label, in container px. */
export interface PieLabel {
  /** Plain text (pseudo-HTML simplified). */
  readonly text: string;
  /** Anchor point in container px (y down). */
  readonly x: number;
  readonly y: number;
  readonly anchorX: 'left' | 'center' | 'right';
  readonly anchorY: 'top' | 'middle' | 'bottom';
  /** Degrees clockwise. */
  readonly angle: number;
  /** Font with the fitted size. */
  readonly font: TextFont;
  /** Styled runs at the fitted size (E2.10), when the label mixes styles. */
  readonly runs?: TextRunLines;
  readonly color: RGBAColor;
  /** Index in `calc.slices`, or -1 for the title. */
  readonly slice: number;
  readonly outside: boolean;
}

/** One leader line. */
export interface PieLeaderLine {
  readonly points: readonly (readonly [number, number])[];
  readonly color: RGBAColor;
  readonly width: number;
}

/** Everything the view draws as text. */
export interface PieTextLayout {
  readonly labels: PieLabel[];
  readonly lines: PieLeaderLine[];
  /**
   * `uniformtext` (E4.6): `{ fontSize, scale }` of every slice label, hidden candidates included,
   * for the size negotiated across pies (Plotly's `recordMinTextSize`); empty when off.
   */
  readonly items: readonly UniformTextItem[];
  /** The uniform size the slice labels were drawn with (`undefined` when off). */
  readonly uniformSize: number | undefined;
  /** Where each visible slice and its label are. */
  readonly points: readonly LabelPoint[];
}

/** Options of {@link layoutPieText}. */
export interface PieTextOptions {
  /** `layout.uniformtext` to apply; default: the one of `fullLayout`. */
  readonly uniformText?: UniformText;
  /** The size negotiated across pies; default: this trace's own ({@link PieTextLayout.items}). */
  readonly uniformSize?: number;
  /** Leave outside labels where they fall, even beyond the figure (to measure `automargin`). */
  readonly unfitted?: boolean;
}

function orientationOf(trace: FullTrace): InsideOrientation {
  const o = trace['insidetextorientation'];
  return o === 'horizontal' || o === 'radial' || o === 'tangential' ? o : 'auto';
}

function scaledFont(font: TextFont, scale: number): TextFont {
  const s = Number.isFinite(scale) ? Math.min(1, Math.max(0, scale)) : 1;
  // Quantized so tiny layout changes don't re-typeset labels.
  return { ...font, size: Math.max(1, Math.floor(font.size * s * 4) / 4) };
}

/**
 * A label's content drawn at `scale` (≤ 1, as Plotly only ever scales text down): the scaled font
 * and, for rich labels, runs scaled alike (their sizes and shifts are absolute px).
 */
function scaledContent(content: RichLabel, scale: number): { font: TextFont; runs?: TextRunLines } {
  const font = scaledFont(content.font, scale);
  if (!content.runs) return { font };
  return { font, runs: scaleRuns(content.runs, font.size / content.font.size) };
}

function ensureFont(font: LabelFont, u: UniformText): LabelFont {
  if (!u.mode) return font;
  return { ...font, font: { ...font.font, size: uniformFontSize(font.font.size, u) } };
}

/**
 * Place every slice label and the title of a laid-out pie (Plotly's pie `plot` text part), in
 * container px. Hidden slices and slices without text get no label.
 */
export function layoutPieText(
  trace: FullTrace,
  calc: PieCalc,
  fullLayout: FullLayout,
  options: PieTextOptions = {},
): PieTextLayout {
  const layout = calc.layout;
  const labels: PieLabel[] = [];
  const lines: PieLeaderLine[] = [];
  const items: UniformTextItem[] = [];
  const u = options.uniformText ?? uniformTextOf(fullLayout);
  if (!layout) return { labels, lines, items, uniformSize: undefined, points: [] };
  const { r } = layout;
  const orientation = orientationOf(trace);
  const quadrants: LabelPoint[][][] = [
    [[], []],
    [[], []],
  ];
  const points: LabelPoint[] = [];
  const pending: {
    point: LabelPoint;
    content: RichLabel;
    box: TextBox;
    font: LabelFont;
    t: SliceTextTransform;
    slice: PieSlice;
  }[] = [];

  calc.slices.forEach((slice, index) => {
    if (slice.hidden || !Number.isFinite(slice.midAngle)) return;
    const [cxFinal, cyFinal] = sliceCenter(slice, layout);
    const lo = Math.min(slice.startAngle, slice.stopAngle);
    const hi = Math.max(slice.startAngle, slice.stopAngle);
    const rel = (a: number): [number, number] => [r * Math.sin(a), -r * Math.cos(a)];
    const point: LabelPoint = {
      index,
      pts: slice.pts,
      pull: slice.pull,
      pxmid: rel(slice.midAngle),
      px0: rel(lo),
      px1: rel(hi),
      cxFinal,
      cyFinal,
      labelExtraX: 0,
      labelExtraY: 0,
    };
    quadrants[point.pxmid[1] < 0 ? 0 : 1]![point.pxmid[0] < 0 ? 0 : 1]!.push(point);
    points.push(point);

    const position = slicePosition(trace, slice);
    if (position === 'none') return;
    const raw = sliceText(trace, calc, slice, localeOf(fullLayout));
    if (!raw) return;
    // Plotly's `ensureUniformFontSize` (no-op without `uniformtext`), before the fit tests.
    let font = ensureFont(
      position === 'outside'
        ? outsideFont(trace, slice, fullLayout)
        : insideFont(trace, slice, fullLayout),
      u,
    );
    let content = labelContent(raw, font.font);
    if (!content.text) return;
    let box = labelBox(content);
    let t: SliceTextTransform;
    if (position === 'outside') t = transformOutsideText(box, point.pxmid);
    else {
      t = transformInsideText(box, { ...slice, ring: calc.ring }, r, orientation);
      if (position === 'auto' && t.scale < 1) {
        font = ensureFont(outsideFont(trace, slice, fullLayout), u);
        content = labelContent(raw, font.font);
        box = labelBox(content);
        t = transformOutsideText(box, point.pxmid);
      }
    }
    const xy =
      t.textPosAngle === undefined
        ? point.pxmid
        : ([r * Math.sin(t.textPosAngle), -r * Math.cos(t.textPosAngle)] as const);
    const targetX = cxFinal + xy[0] * t.rCenter + (t.x ?? 0);
    const targetY = cyFinal + xy[1] * t.rCenter + (t.y ?? 0);
    if (t.outside) {
      point.yLabelMin = targetY - box.height / 2;
      point.yLabelMid = targetY;
      point.yLabelMax = targetY + box.height / 2;
      point.xLabelMin = targetX - box.width / 2;
      point.xLabelMax = targetX + box.width / 2;
    }
    pending.push({ point, content, box, font, t: { ...t, x: targetX, y: targetY }, slice });
    // Plotly records every slice label, squeezed-out ones included (hidden candidates).
    if (u.mode) items.push({ fontSize: content.font.size, scale: t.scale });
  });

  if (pending.some((p) => p.t.outside)) {
    scootLabels(quadrants, trace['pull']);
    if (!options.unfitted) fitOutsideLabels(points, layout);
  }

  const uniformSize = u.mode ? (options.uniformSize ?? uniformTextSize(items, u)) : undefined;
  pending.forEach(({ point, content, font, t, slice }, k) => {
    // Plotly's `resizeText`: every label at the uniform size, hidden candidates dropped in `hide`.
    const scale = u.mode ? uniformTextScale(items[k]!, uniformSize, u) : t.scale;
    if (!(scale > 0)) return;
    const drawn = scaledContent(content, scale);
    labels.push({
      text: content.text,
      x: t.x! + (t.outside ? point.labelExtraX : 0),
      y: t.y! + (t.outside ? point.labelExtraY : 0),
      anchorX: 'center',
      anchorY: 'middle',
      angle: t.rotate,
      font: drawn.font,
      ...(drawn.runs ? { runs: drawn.runs } : {}),
      color: font.color,
      slice: point.index,
      outside: t.outside === true,
    });
    if (!t.outside) return;
    const line = leaderLine(point);
    if (!line) return;
    const lineFont = outsideFont(trace, slice, fullLayout);
    lines.push({ points: line, color: lineFont.color, width: Math.min(2, lineFont.font.size / 8) });
  });

  const title = titleLabel(trace, calc, layout);
  if (title) labels.push(title);
  return { labels, lines, items, uniformSize, points };
}

/**
 * The title label (Plotly's `positionTitleInside` / `positionTitleOutside`): centered in the hole
 * for `middle center`, else above or below the pie (clear of the largest pull), aligned with its
 * left edge, center or right edge; shrunk to fit the hole, or the domain width and title space.
 */
export function titleLabel(trace: FullTrace, calc: PieCalc, layout: PieLayout): PieLabel | null {
  const title = container(trace, 'title');
  const text = typeof title?.['text'] === 'string' ? title['text'] : '';
  if (!text) return null;
  const position = typeof title?.['position'] === 'string' ? title['position'] : 'top center';
  const { font, color } = titleFont(trace);
  const content = labelContent(text, font);
  const box = calc.titleBox ?? labelBox(content);
  if (!(box.width > 0 && box.height > 0)) return null;
  const { cx, cy, r } = layout;
  const hole = 1 - calc.ring;
  if (position === 'middle center') {
    const scale = (hole * r * 2) / Math.hypot(box.width, box.height);
    if (!(scale > 0)) return null;
    return {
      text: content.text,
      x: cx,
      y: cy,
      anchorX: 'center',
      anchorY: 'middle',
      angle: 0,
      ...scaledContent(content, scale),
      color,
      slice: -1,
      outside: false,
    };
  }
  const reach = (1 + calc.maxPull) * r;
  let x = cx;
  let y = cy;
  let anchorY: PieLabel['anchorY'] = 'middle';
  if (position.includes('top')) {
    y -= reach;
    anchorY = 'bottom';
  } else if (position.includes('bottom')) {
    y += reach;
    anchorY = 'top';
  }
  let maxWidth = layout.domain.width / 2;
  let anchorX: PieLabel['anchorX'] = 'center';
  if (position.includes('left')) {
    maxWidth += r;
    x -= reach;
    anchorX = 'left';
  } else if (position.includes('right')) {
    maxWidth += r;
    x += reach;
    anchorX = 'right';
  } else maxWidth *= 2;
  const space = Math.min(box.height, layout.domain.height / 2);
  const scale = Math.min(maxWidth / box.width, space / box.height);
  if (!(scale > 0)) return null;
  return {
    text: content.text,
    x,
    y,
    anchorX,
    anchorY,
    angle: 0,
    ...scaledContent(content, scale),
    color,
    slice: -1,
    outside: true,
  };
}
