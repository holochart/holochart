/**
 * Placing a box by an anchor point in container or paper fractions (legend, colorbar, …) and the
 * margin such a box needs to stay inside the figure.
 */
import type { ViewportRect } from '@mk7s/holochart-render';
import type { MarginPush } from '@mk7s/holochart-runtime';

/** A box anchored at `x`/`y` (fractions of the container or of the plot area). @internal */
export interface AnchoredBox {
  readonly x: number;
  readonly y: number;
  readonly xref: 'container' | 'paper';
  readonly yref: 'container' | 'paper';
  /** Resolved anchors (no `auto`). */
  readonly xanchor: 'left' | 'center' | 'right';
  readonly yanchor: 'top' | 'middle' | 'bottom';
}

/** Fraction of the box on the far side of the anchor point, per anchor. @internal */
export function anchorFraction(anchor: string): number {
  return anchor === 'right' || anchor === 'bottom'
    ? 1
    : anchor === 'center' || anchor === 'middle'
      ? 0.5
      : 0;
}

/** Resolve `auto` anchors from the position (Plotly `Lib.isRightAnchor`, …). @internal */
export function resolveXAnchor(xanchor: string, x: number): 'left' | 'center' | 'right' {
  if (xanchor === 'left' || xanchor === 'center' || xanchor === 'right') return xanchor;
  return x >= 2 / 3 ? 'right' : x > 1 / 3 ? 'center' : 'left';
}

/** @internal */
export function resolveYAnchor(yanchor: string, y: number): 'top' | 'middle' | 'bottom' {
  if (yanchor === 'top' || yanchor === 'middle' || yanchor === 'bottom') return yanchor;
  return y >= 2 / 3 ? 'top' : y > 1 / 3 ? 'middle' : 'bottom';
}

/** The anchor point in container px. @internal */
export function anchorPoint(
  a: Pick<AnchoredBox, 'x' | 'y' | 'xref' | 'yref'>,
  size: { width: number; height: number },
  plotArea: Readonly<ViewportRect>,
): { x: number; y: number } {
  return {
    x: a.xref === 'paper' ? plotArea.x + a.x * plotArea.width : a.x * size.width,
    y: a.yref === 'paper' ? plotArea.y + (1 - a.y) * plotArea.height : (1 - a.y) * size.height,
  };
}

/**
 * The position that moves `box` (container px), anchored as `a`, by a screen-space delta, in the
 * same reference frame.
 */
export function shiftedAnchor(
  a: Pick<AnchoredBox, 'x' | 'y' | 'xref' | 'yref'> & { xanchor: string; yanchor: string },
  ctx: { width: number; height: number; plotArea: Readonly<ViewportRect> },
  dx: number,
  dy: number,
  box: { left: number; top: number; width: number; height: number },
): { x: number; y: number } {
  const frame = (ref: string) =>
    ref === 'paper' ? ctx.plotArea : { x: 0, y: 0, width: ctx.width, height: ctx.height };
  const h = frame(a.xref);
  const v = frame(a.yref);
  // A plot area without room has no size.
  const w = h.width || 1;
  const t = v.height || 1;
  return {
    x:
      a.xanchor === 'auto'
        ? autoAnchorAt((f) => (box.left + dx + f * box.width - h.x) / w)
        : a.x + dx / w,
    y:
      a.yanchor === 'auto'
        ? autoAnchorAt((f) => 1 - (box.top + dy + (1 - f) * box.height - v.y) / t)
        : a.y - dy / t,
  };
}

/**
 * The position to write for an `auto`-anchored box that moved. `auto` picks the anchor by thirds of
 * the reference, so a move across a third changes the anchor, and shifting the old position would
 * make the box jump by half its length. `at(f)` is the position of the point a fraction `f` along
 * the moved box (0: left or bottom): the one whose own `auto` anchor is that point is returned.
 */
export function autoAnchorAt(at: (f: number) => number): number {
  const auto = (v: number): number => (v <= 1 / 3 ? 0 : v >= 2 / 3 ? 1 : 0.5);
  return at([0, 1].find((f) => auto(at(f)) === f) ?? 0.5);
}

/** Top-left corner of a `box`-sized box anchored as `a`, container px. @internal */
export function anchoredOrigin(
  a: AnchoredBox,
  size: { width: number; height: number },
  plotArea: Readonly<ViewportRect>,
  box: { width: number; height: number },
): { left: number; top: number } {
  const p = anchorPoint(a, size, plotArea);
  return {
    left: p.x - anchorFraction(a.xanchor) * box.width,
    top: p.y - anchorFraction(a.yanchor) * box.height,
  };
}

/**
 * Margin a paper-anchored box needs to stay inside the figure, solving Plotly-style for the plot
 * size the pushed margin leaves: e.g. a box at `x = 1.02` anchored left needs
 * `r = (0.02·(W − l) + w) / 1.02`. `margin` holds the figure's base margins.
 *
 * With an `orientation`, a vertical box with `xref: 'container'` or a horizontal one with
 * `yref: 'container'` reserves the room up to its inner edge on the side it is at, as in Plotly.
 * Other container-referenced directions push nothing. (Plotly makes room above or below a vertical
 * box with only `yref: 'container'`, and none beside the plot, where the box is.)
 *
 * In Plotly's look (no `margin.gutter`) the room Plotly keeps to the figure edge is solved for too;
 * else the layout adds the gutter.
 * @internal
 */
export function anchoredMarginPush(
  a: AnchoredBox,
  size: { width: number; height: number },
  margin: { l: number; r: number; t: number; b: number; gutter?: number },
  box: { width: number; height: number },
  orientation?: string,
): MarginPush | undefined {
  if (box.width <= 0 || box.height <= 0) return undefined;
  const vertical = orientation === 'h';
  if (orientation !== undefined && (vertical ? a.yref : a.xref) === 'container') {
    const { left, top } = anchoredOrigin(a, size, { x: 0, y: 0, ...size }, box);
    const room = vertical
      ? a.y < 0.5
        ? { b: size.height - top }
        : { t: top + box.height }
      : a.x < 0.5
        ? { l: left + box.width }
        : { r: size.width - left };
    return { ...room, reserved: true };
  }
  const plotly = margin.gutter === undefined;
  const pad = plotly ? Math.min(12, margin.l, margin.r, margin.t, margin.b) : 0;
  const push: { l?: number; r?: number; t?: number; b?: number } = {};
  const need = (side: 'l' | 'r' | 't' | 'b', px: number): void => {
    if (px > 0 && Number.isFinite(px)) push[side] = plotly ? Math.round(px) : Math.ceil(px);
  };
  if (a.xref === 'paper') {
    const fx = anchorFraction(a.xanchor);
    const { x } = a;
    if (x > 0) need('r', ((x - 1) * (size.width - margin.l) + (1 - fx) * box.width + pad) / x);
    if (x < 1) need('l', (fx * box.width + pad - x * (size.width - margin.r)) / (1 - x));
  }
  if (a.yref === 'paper') {
    const fy = anchorFraction(a.yanchor);
    const { y } = a;
    if (y < 1) need('b', ((1 - fy) * box.height + pad - y * (size.height - margin.t)) / (1 - y));
    if (y > 0) need('t', (fy * box.height + pad - (1 - y) * (size.height - margin.b)) / y);
  }
  if (Object.keys(push).length === 0) return undefined;
  return plotly ? { ...push, pad: 0 } : push;
}
