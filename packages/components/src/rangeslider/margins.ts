/**
 * Range slider margins (plan E5.9; plotly.js `components/rangeslider/draw.js`): the slider's
 * height, the depth of its axis and the bottom margin it needs, which layout computes
 * synchronously. The rest of the geometry and the drag math (`geometry.ts`) load with the view
 * (`shared/lazy-view.ts`).
 */
import type { FullLayout, Scale } from '@mk7s/holochart-core';
import type { MarginPush } from '@mk7s/holochart-runtime';
import { axisGeometry, axisTicks, cloneScale, type AxisLike } from '../axes/geometry.ts';
import type { MeasureLine } from '../shared/text.ts';

/** Gap between the axis (tick labels, title) and the slider, px (Plotly's `extraPad`). @internal */
export const RANGESLIDER_PAD = 15;
/** A defaulted `xaxis.rangeslider` (see core's `rangesliderSchema`). @internal */
export interface FullRangeslider {
  readonly visible: boolean;
  readonly thickness: number;
  readonly bgcolor: string;
  readonly bordercolor: string;
  readonly borderwidth: number;
  readonly autorange: boolean;
  readonly range?: readonly unknown[];
  /** Per y axis (`yaxis`, `yaxis2`, …): the thumbnail's y range. */
  readonly [yaxis: string]: unknown;
}

/** The visible range slider of an axis, if any. @internal */
export function rangesliderOf(full: unknown): FullRangeslider | undefined {
  const rs = (full as { rangeslider?: FullRangeslider } | undefined)?.rangeslider;
  return rs?.visible === true ? rs : undefined;
}

/**
 * Slider height, px (Plotly's `_height`): `thickness` of the figure height minus the layout's own
 * top and bottom margins (before any component grows them, so it does not change as they grow).
 * @internal
 */
export function sliderHeight(
  figureHeight: number,
  margin: { readonly t: number; readonly b: number },
  thickness: number,
): number {
  return Math.max(0, (figureHeight - margin.t - margin.b) * thickness);
}

/**
 * Room between the tick labels of an axis and its title that its range slider takes, px: the title
 * is drawn under the slider, as in Plotly. 0 without a slider, and for a top axis, whose title is
 * on the other side.
 * @internal
 */
export function sliderTitleOffset(
  full: unknown,
  margin: { readonly t: number; readonly b: number },
  figureHeight: number,
): number {
  const rs = rangesliderOf(full);
  if (!rs || String((full as { side?: unknown }).side) === 'top') return 0;
  const border = 2 * Math.floor(Math.max(0, rs.borderwidth) / 2);
  return RANGESLIDER_PAD + sliderHeight(figureHeight, margin, rs.thickness) + border;
}

/**
 * How far an axis reaches below (or beyond) its plot edge, up to its range slider: `margin.pad`,
 * ticks and tick labels. The title is under the slider. A scale not laid out yet is measured at
 * `lengthHint` px on a copy.
 * @internal
 */
export function axisDepth(
  axis: AxisLike,
  fullLayout: Pick<FullLayout, 'margin'>,
  size: { readonly width: number; readonly height: number },
  measure: MeasureLine,
  lengthHint?: number,
): number {
  if (axis.full.visible === false) return 0;
  let subject: AxisLike = axis;
  if (!(axis.scale.length > 1) && lengthHint !== undefined) {
    const scale: Scale = cloneScale(axis.scale, Math.max(1, lengthHint));
    subject = {
      id: axis.id,
      letter: axis.letter,
      type: axis.type,
      full: axis.full,
      scale,
      start: 0,
      end: scale.length,
      l2c: (l) => scale.l2p(l),
    };
  }
  const geo = axisGeometry(subject, { cross: 0, sgn: 1 }, axisTicks(subject), {
    measure,
    width: size.width,
    height: size.height,
  });
  return fullLayout.margin.pad + geo.labelExtent;
}

/**
 * The bottom margin a slider needs (Plotly's `autoMarginOpts`): the axis depth (bottom axes), the
 * gap, the slider and its border, then below it the layout's `margin.b` or the axis title, if that
 * needs more. `bottom` is the paper fraction of the lowest subplot edge on the axis (0 at the
 * plot-area bottom); room the plot area already has below it counts, solved like Plotly for the
 * plot height the margin leaves.
 * @internal
 */
export function sliderMarginPush(opts: {
  readonly height: number;
  readonly depth: number;
  readonly borderwidth: number;
  readonly marginB: number;
  readonly marginT: number;
  readonly figureHeight: number;
  readonly bottom: number;
  /** The title under the slider. */
  readonly title?: { readonly text?: string; readonly font?: { readonly size: number } };
}): MarginPush | undefined {
  const shift = Math.floor(Math.max(0, opts.borderwidth) / 2);
  const { text = '', font } = opts.title ?? {};
  const breaks = text.split(/<br(?:\s[^<>]*)?\/?>/i).length - 1;
  const title = text !== '' && font ? font.size * (1.5 + 1.3 * breaks) + 10 + shift : 0;
  const size =
    opts.height + opts.depth + Math.max(opts.marginB, title) + RANGESLIDER_PAD + 2 * shift;
  const y = Math.min(Math.max(opts.bottom, 0), 0.99);
  const need = y > 0 ? (size - y * (opts.figureHeight - opts.marginT)) / (1 - y) : size;
  // The margin below the slider is in `size` already.
  return need > 0 ? { b: Math.ceil(need), pad: 0 } : undefined;
}
