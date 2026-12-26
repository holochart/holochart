/**
 * The room a range slider takes between its axis' tick labels and title. The axes need it to place
 * the title, so it is here rather than in `rangeslider/`, which loads only with a range slider.
 */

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
