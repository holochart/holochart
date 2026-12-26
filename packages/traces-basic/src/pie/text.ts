/**
 * Pie labels and title (plan E9.11), ported from plotly.js' `traces/pie/plot.js`: what each slice
 * says (`textinfo` / `texttemplate`, `formatSliceLabel`), its font (`determineInsideTextFont` /
 * `determineOutsideTextFont`), where it goes (`transformInsideText` with `insidetextorientation`,
 * `transformOutsideText`), and the size of the title. Placing the labels of a whole pie is in
 * `label-layout.ts`, which loads with the pie view.
 *
 * Everything here is pure and works in container px (top-left origin, y down, like Plotly's SVG),
 * with angles in Plotly's convention (see `calc.ts`). Text sizes come from the render layer's
 * synchronous metrics oracle, so placement is unit tested without a GPU.
 *
 * Labels and titles may be Plotly pseudo-HTML (E2.10): mixed styles become styled runs (see
 * `shared/rich-text.ts`). With `layout.uniformtext` (E4.6), slice fonts are raised to `minsize`
 * and every label is drawn at the size negotiated across the chart's pies ({@link PieTextLayout}).
 */
import {
  DEFAULT_LOCALE,
  isArrayLike,
  toRGBA,
  type FullLayout,
  type FullTrace,
  type Locale,
  type RGBAColor,
} from '@mk7s/holochart-core';
import { measureText, type TextFont, type TextFontWeight } from '@mk7s/holochart-render';
import { labelContent, measureLabel, type RichLabel } from '../shared/rich-text.ts';
import { formatTemplate } from '../shared/text-template.ts';
import { polar, sliceCenter, type PieCalc, type PieLayout, type PieSlice } from './calc.ts';
import {
  castOption,
  contrastColor,
  DEFAULT_LINE,
  formatPiePercent,
  formatPieValue,
  getFirstFilled,
  isValidTextValue,
} from './helpers.ts';

/** Plotly's `TEXTPAD` (bar constants): px kept between inside labels and the slice edge. */
export const TEXTPAD = 3;

/** Line height of labels as a multiple of the font size (troika block height, as for bars). */
export const LINE_HEIGHT = 1.2;

const TAU = Math.PI * 2;

/** @internal */
export type InsideOrientation = 'horizontal' | 'radial' | 'tangential' | 'auto';

/** A text block size in px (unrotated, unscaled). */
export interface TextBox {
  readonly width: number;
  readonly height: number;
}

// ---- Content ------------------------------------------------------------------------------------

/**
 * Template variables of a slice (also hover fields): Plotly's `makeTemplateVariables`.
 * @internal
 */
export function sliceValues(
  trace: FullTrace,
  calc: PieCalc,
  slice: PieSlice,
): Record<string, unknown> {
  const customdata = trace['customdata'];
  const text = getFirstFilled(trace['text'], slice.pts);
  return {
    label: slice.label,
    value: slice.v,
    percent: calc.vTotal > 0 ? slice.v / calc.vTotal : NaN,
    color: slice.color,
    text: isValidTextValue(text) || text === '' ? text : undefined,
    customdata: isArrayLike(customdata) ? customdata[slice.i] : customdata,
    meta: trace['meta'],
  };
}

/**
 * Formatted `value` and `percent` (Plotly's `valueLabel` / `percentLabel`), with the chart's
 * separators (`locale`, plan E17.6; default en-US).
 * @internal
 */
export function sliceLabels(
  calc: PieCalc,
  slice: PieSlice,
  locale: Locale = DEFAULT_LOCALE,
): Record<string, string> {
  const sep = locale.separators;
  return {
    value: formatPieValue(slice.v, sep),
    percent: calc.vTotal > 0 ? formatPiePercent(slice.v / calc.vTotal, sep) : '',
  };
}

/**
 * The label of a slice (Plotly's `formatSliceLabel`), in pseudo-HTML: `texttemplate` when set,
 * else the `textinfo` parts (label, text, value, percent) joined with `<br>`.
 * @internal
 */
export function sliceText(
  trace: FullTrace,
  calc: PieCalc,
  slice: PieSlice,
  locale: Locale = DEFAULT_LOCALE,
): string {
  const template = trace['texttemplate'];
  if (template && (typeof template === 'string' || isArrayLike(template))) {
    const txt = isArrayLike(template) ? template[slice.i] : template;
    if (typeof txt !== 'string' || !txt) return '';
    return formatTemplate(
      txt,
      { values: sliceValues(trace, calc, slice), labels: sliceLabels(calc, slice, locale) },
      locale,
      trace['texttemplatefallback'],
    );
  }
  const info = trace['textinfo'];
  if (typeof info !== 'string' || !info || info === 'none') return '';
  const flags = new Set(info.split('+'));
  const parts: string[] = [];
  if (flags.has('label')) parts.push(slice.label);
  if (flags.has('text')) {
    const tx = getFirstFilled(trace['text'], slice.pts);
    if (isValidTextValue(tx)) parts.push(String(tx));
  }
  if (flags.has('value')) parts.push(formatPieValue(slice.v, locale.separators));
  if (flags.has('percent') && calc.vTotal > 0) {
    parts.push(formatPiePercent(slice.v / calc.vTotal, locale.separators));
  }
  return parts.join('<br>');
}

// ---- Fonts --------------------------------------------------------------------------------------

export type FontContainer = Readonly<Record<string, unknown>> | undefined;

export function container(trace: FullTrace, key: string): FontContainer {
  const c = trace[key];
  return c !== null && typeof c === 'object' ? (c as Record<string, unknown>) : undefined;
}

/** The first truthy value of `key` along a font chain (Plotly's `castOption(a) || castOption(b)…`). */
export function chain(
  fonts: readonly FontContainer[],
  key: string,
  pts: readonly number[],
): unknown {
  for (const f of fonts) {
    const v = castOption(f?.[key], pts);
    if (v) return v;
  }
  return undefined;
}

export function toFont(fonts: readonly FontContainer[], pts: readonly number[]): TextFont {
  const family = chain(fonts, 'family', pts);
  const size = Number(chain(fonts, 'size', pts));
  const weight = chain(fonts, 'weight', pts);
  const style = chain(fonts, 'style', pts);
  return {
    family: typeof family === 'string' ? family : 'sans-serif',
    size: Number.isFinite(size) && size > 0 ? size : 12,
    ...(weight === 'normal' || weight === 'bold' || typeof weight === 'number'
      ? { weight: weight as TextFontWeight }
      : {}),
    ...(style === 'italic' ? { style: 'italic' as const } : {}),
  };
}

export function colorOf(v: unknown): RGBAColor | null {
  return typeof v === 'string' ? toRGBA(v) : null;
}

/** A resolved label font and color. */
export interface LabelFont {
  readonly font: TextFont;
  readonly color: RGBAColor;
}

/**
 * Font of an inside label (Plotly's `determineInsideTextFont`): `insidetextfont`, then `textfont`,
 * then `layout.font`; the color contrasts with the slice unless one was set.
 * @internal
 */
export function insideFont(trace: FullTrace, slice: PieSlice, fullLayout: FullLayout): LabelFont {
  const fonts = [
    container(trace, 'insidetextfont'),
    container(trace, 'textfont'),
    fullLayout.font as unknown as FontContainer,
  ];
  const custom = colorOf(castOption(container(trace, 'insidetextfont')?.['color'], slice.pts));
  const fill = toRGBA(slice.color) ?? DEFAULT_LINE;
  return { font: toFont(fonts, slice.pts), color: custom ?? contrastColor(fill) };
}

export function titleFont(trace: FullTrace): LabelFont {
  const title = container(trace, 'title');
  const font = (title?.['font'] ?? undefined) as FontContainer;
  return {
    font: toFont([font], [0]),
    color: colorOf(castOption(font?.['color'], [0])) ?? DEFAULT_LINE,
  };
}

/** Label block size of plain `text` in `font`, px (unrotated). */
export function textBox(text: string, font: TextFont): TextBox {
  const m = measureText(text, font, LINE_HEIGHT);
  return { width: m.width, height: m.height };
}

/** Block size of a label (plain, or rich runs laid out as drawn), px (unrotated). */
export function labelBox(label: Pick<RichLabel, 'text' | 'font' | 'runs'>): TextBox {
  return measureLabel(label, LINE_HEIGHT);
}

/** Size of the title block (Plotly's `prerenderTitles`), pseudo-HTML resolved. */
export function titleBlockSize(trace: FullTrace, text: string): TextBox {
  return labelBox(labelContent(text, titleFont(trace).font));
}

// ---- Inside text (Plotly's transformInsideText) -------------------------------------------------

/** Where a label goes relative to its slice (Plotly's text transform). @internal */
export interface SliceTextTransform {
  /** Font scale, ≤ 1 when shrunk to fit (0 = not drawn). */
  scale: number;
  /** Radius fraction of the text center along `textPosAngle` (or the bisector). */
  rCenter: number;
  /** Rotation, degrees clockwise. */
  rotate: number;
  /** Angle (Plotly convention) of the radius the label sits on; the bisector when unset. */
  textPosAngle?: number;
  /** Extra offset in px (outside labels). */
  x?: number;
  y?: number;
  outside?: boolean;
}

/** The slice geometry inside-text placement needs. @internal */
export interface SliceShape {
  readonly startAngle: number;
  readonly stopAngle: number;
  readonly midAngle: number;
  readonly halfAngle: number;
  /** `1 − hole`. */
  readonly ring: number;
  readonly rInscribed: number;
}

function isCrossing(s: SliceShape, angle: number): boolean {
  const a = s.startAngle;
  const b = s.stopAngle;
  return (a > angle && angle > b) || (a < angle && angle < b);
}

function calcRCenter(a: number, b: number): number {
  return Math.cos(b) - a * b;
}

function calcRotate(t: number): number {
  return (((180 / Math.PI) * t + 720) % 180) - 90;
}

function calcMaxHalfSize(a: number, halfAngle: number, r: number, ring: number): number {
  const q = a + 1 / (2 * Math.tan(halfAngle));
  return r * Math.min(1 / (Math.sqrt(q * q + 0.5) + q), ring / (Math.sqrt(a * a + ring / 2) + a));
}

function calcRadTransform(
  box: TextBox,
  r: number,
  ring: number,
  halfAngle: number,
  midAngle: number,
): SliceTextTransform {
  const rr = Math.max(0, r - 2 * TEXTPAD);
  const a = box.width / box.height;
  const s = calcMaxHalfSize(a, halfAngle, rr, ring);
  return {
    scale: (s * 2) / box.height,
    rCenter: calcRCenter(a, s / rr),
    rotate: calcRotate(midAngle),
  };
}

function calcTanTransform(
  box: TextBox,
  r: number,
  ring: number,
  halfAngle: number,
  midAngle: number,
): SliceTextTransform {
  const rr = Math.max(0, r - 2 * TEXTPAD);
  const a = box.height / box.width;
  const s = calcMaxHalfSize(a, halfAngle, rr, ring);
  return {
    scale: (s * 2) / box.width,
    rCenter: calcRCenter(a, s / rr),
    rotate: calcRotate(midAngle + Math.PI / 2),
  };
}

/**
 * The largest placement of a label inside its slice for `orientation` (Plotly's
 * `transformInsideText`): horizontal text inscribed in the slice's inscribed circle, radial or
 * tangential text as large as the ring allows; `auto` takes the largest. A scale < 1 means the
 * label must shrink to fit.
 * @internal
 */
export function transformInsideText(
  box: TextBox,
  s: SliceShape,
  r: number,
  orientation: InsideOrientation,
): SliceTextTransform {
  if (s.startAngle === s.stopAngle) {
    return { rCenter: 1 - s.rInscribed, scale: 0, rotate: 0, textPosAngle: 0 };
  }
  const isCircle = s.ring === 1 && Math.abs(Math.abs(s.startAngle - s.stopAngle) - TAU) < 1e-9;
  const isAuto = orientation === 'auto';
  const isHorizontal = orientation === 'horizontal';
  const isTangential = orientation === 'tangential';
  const isRadial = orientation === 'radial';
  const all: SliceTextTransform[] = [];

  if (!isAuto) {
    const consider = (angle: number, key: 'tan' | 'rad'): void => {
      if (!isCrossing(s, angle)) return;
      const dStart = Math.abs(angle - s.startAngle);
      const dStop = Math.abs(angle - s.stopAngle);
      const closest = dStart < dStop ? dStart : dStop;
      const t =
        key === 'tan'
          ? calcTanTransform(box, r, s.ring, closest, 0)
          : calcRadTransform(box, r, s.ring, closest, Math.PI / 2);
      t.textPosAngle = angle;
      all.push(t);
    };
    if (isHorizontal || isTangential) {
      for (let i = 4; i >= -4; i -= 2) consider(Math.PI * i, 'tan'); // top
      for (let i = 4; i >= -4; i -= 2) consider(Math.PI * (i + 1), 'tan'); // bottom
    }
    if (isHorizontal || isRadial) {
      for (let i = 4; i >= -4; i -= 2) consider(Math.PI * (i + 1.5), 'rad'); // left
      for (let i = 4; i >= -4; i -= 2) consider(Math.PI * (i + 0.5), 'rad'); // right
    }
  }

  const mid = (s.startAngle + s.stopAngle) / 2;
  if (isCircle || isAuto || isHorizontal) {
    // The text rectangle inscribed in a circle inscribed in the slice (an underestimate).
    const diameter = Math.hypot(box.width, box.height);
    const t: SliceTextTransform = {
      scale: (s.rInscribed * r * 2) / diameter,
      rCenter: 1 - s.rInscribed,
      rotate: 0,
      textPosAngle: mid,
    };
    if (t.scale >= 1) return t;
    all.push(t);
  }
  if (isAuto || isRadial) {
    all.push({ ...calcRadTransform(box, r, s.ring, s.halfAngle, s.midAngle), textPosAngle: mid });
  }
  if (isAuto || isTangential) {
    all.push({ ...calcTanTransform(box, r, s.ring, s.halfAngle, s.midAngle), textPosAngle: mid });
  }

  let id = 0;
  let maxScale = 0;
  for (let k = 0; k < all.length; k++) {
    const scale = all[k]!.scale;
    if (maxScale < scale) {
      maxScale = scale;
      id = k;
    }
    // Non-auto orientations respect the test order.
    if (!isAuto && maxScale >= 1) break;
  }
  return all[id] ?? { rCenter: 1 - s.rInscribed, scale: 0, rotate: 0, textPosAngle: mid };
}

/** Container px of a slice's hover anchor (Plotly: along the bisector, `1 − rInscribed` out). */
export function hoverAnchor(slice: PieSlice, layout: PieLayout): [number, number] {
  const [x, y] = sliceCenter(slice, layout);
  return polar(x, y, layout.r * (1 - slice.rInscribed), slice.midAngle);
}
