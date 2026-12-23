/**
 * What only maps at `resolution: 50` need, loaded with their basemap (`detail-loader.ts`): the
 * order their layers settle in after a gesture ({@link settleOrder}), and which part of their
 * outlines is drawn ({@link pickLines}, PERF-6).
 *
 * At 1:50m the outlines of the world are over 100,000 segments, and every one costs its quad on
 * every frame, also those far outside a map of one country. The layer keeps the lines it
 * projected; its primitive gets the segments near the subplot. A pan or a zoom that leaves that
 * area picks them again, without projecting.
 *
 * A segment is left out only when its box misses the area. The vertex at which a line is cut
 * belongs to such a segment, so it is outside the area too, and with it the join that is lost:
 * what the subplot shows is the same, but for the rounding of positions. Dashed lines are drawn
 * whole, because their dashes are counted from the start of the line.
 */
import type { DataTransform, ViewportRect } from '@mk7s/holochart-render';
import { isFillLayer, type BaseLayerName } from './base-layers.ts';
import type { ProjectedLines } from './types.ts';

/** Lines with fewer vertices than this are drawn whole: too few to be worth picking from. */
export const MIN_CULLED_VERTICES = 2000;

/** How far the area reaches beyond the subplot, in subplot widths and heights to each side. */
const REACH = 1;

/** An area in the coordinates of the projected lines. */
export interface LineArea {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
}

/**
 * What a subplot of `width` × `height` px shows under `transform`, and `reach` times its size to
 * each side.
 */
function areaOf(
  transform: Readonly<DataTransform>,
  width: number,
  height: number,
  reach: number,
): LineArea {
  const { scaleX, scaleY, offsetX, offsetY } = transform;
  const ax = (-reach * width - offsetX) / scaleX;
  const bx = ((1 + reach) * width - offsetX) / scaleX;
  const ay = (-reach * height - offsetY) / scaleY;
  const by = ((1 + reach) * height - offsetY) / scaleY;
  return {
    x0: Math.min(ax, bx),
    y0: Math.min(ay, by),
    x1: Math.max(ax, bx),
    y1: Math.max(ay, by),
  };
}

function covers(outer: LineArea, inner: LineArea): boolean {
  return (
    outer.x0 <= inner.x0 && outer.y0 <= inner.y0 && outer.x1 >= inner.x1 && outer.y1 >= inner.y1
  );
}

/**
 * The area to pick a layer's lines for, or `undefined` while `current`, the area they were last
 * picked for, still holds everything the subplot shows with `margin` px around it (lines have a
 * width).
 */
export function nextLineArea(
  current: LineArea | undefined,
  transform: Readonly<DataTransform>,
  width: number,
  height: number,
  margin: number,
): LineArea | undefined {
  if (current) {
    const mx = margin / Math.abs(transform.scaleX);
    const my = margin / Math.abs(transform.scaleY);
    const shown = areaOf(transform, width, height, 0);
    const needed = { x0: shown.x0 - mx, y0: shown.y0 - my, x1: shown.x1 + mx, y1: shown.y1 + my };
    if (covers(current, needed)) return undefined;
  }
  // A small subplot with wide lines still gets its margin.
  const reach = Math.max(REACH, (2 * margin) / Math.min(width, height));
  return areaOf(transform, width, height, reach);
}

/**
 * The segments of `lines` whose box meets `area`, in their order, as lines of their own where
 * others were left out between them. Reuses `out`; returns `lines` itself when all are kept.
 */
export function linesIn(
  lines: ProjectedLines,
  area: LineArea,
  out?: ProjectedLines,
): ProjectedLines {
  const { x, y, vertexCount, starts, startCount } = lines;
  const { x0, y0, x1, y1 } = area;
  const size = Math.max(vertexCount, 1);
  // The most there can be is all of it: a cut only drops vertices, and a line has two or more.
  const target =
    out && out.x.length >= size && out.starts.length >= size
      ? out
      : {
          x: new Float64Array(size),
          y: new Float64Array(size),
          vertexCount: 0,
          starts: new Uint32Array(size),
          startCount: 0,
        };
  let n = 0;
  let runs = 0;
  let whole = true;
  for (let line = 0; line <= startCount; line++) {
    const from = line === 0 ? 0 : (starts[line - 1] as number);
    const to = line === startCount ? vertexCount : (starts[line] as number);
    let open = false;
    for (let i = from + 1; i < to; i++) {
      const ax = x[i - 1] as number;
      const ay = y[i - 1] as number;
      const bx = x[i] as number;
      const by = y[i] as number;
      if (
        (ax < x0 && bx < x0) ||
        (ax > x1 && bx > x1) ||
        (ay < y0 && by < y0) ||
        (ay > y1 && by > y1)
      ) {
        open = false;
        whole = false;
        continue;
      }
      if (!open) {
        if (n > 0) target.starts[runs++] = n;
        target.x[n] = ax;
        target.y[n++] = ay;
        open = true;
      }
      target.x[n] = bx;
      target.y[n++] = by;
    }
  }
  if (whole) return lines;
  target.vertexCount = n;
  target.startCount = runs;
  return target;
}

/** What {@link pickLines} remembers of a layer. */
export interface PickedLines {
  /** The lines it picked last, reused. */
  near?: ProjectedLines;
  /** What they were picked for; `true` when all are drawn, unset when the layer is new. */
  area?: LineArea | true | undefined;
  /** `BaseLayerStyle.key`: color, width in px and dash, with `|` between them. */
  readonly style: string;
}

/**
 * The part of a layer's `lines` to draw in the subplot `clip` under `transform`, or `undefined`
 * while what was picked last still does.
 */
export function pickLines(
  layer: PickedLines,
  lines: ProjectedLines,
  transform: Readonly<DataTransform>,
  clip: Readonly<ViewportRect>,
): ProjectedLines | undefined {
  if (layer.area === true) return undefined;
  const [dash, width] = layer.style.split('|').reverse();
  if (lines.vertexCount < MIN_CULLED_VERTICES || dash !== 'solid') {
    layer.area = true;
    return lines;
  }
  // The miter of a base line reaches one width from its vertex; 2 px more for its soft edge.
  const area = nextLineArea(layer.area, transform, clip.width, clip.height, Number(width) + 2);
  if (!area) return undefined;
  const near = linesIn(lines, area, layer.near);
  if (near === lines) layer.area = true;
  else {
    layer.area = area;
    layer.near = near;
  }
  return near;
}

/**
 * The order in which layers go back to the figure's resolution when a rotation has settled
 * (ADR-025): lines first, which are cheap and carry the detail the eye follows, then fills.
 */
export function settleOrder(names: readonly BaseLayerName[]): BaseLayerName[] {
  return [...names.filter((n) => !isFillLayer(n)), ...names.filter((n) => isFillLayer(n))];
}
