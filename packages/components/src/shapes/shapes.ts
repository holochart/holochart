import { isDrawDragmode, type ComponentModule, type SubplotInfo } from '@mk7s/holochart-runtime';
import type { LayerPlacement, LayerStack } from '../shared/layers.ts';
import { LEGENDS, supplyLegendDefaults } from '../legend/schema.ts';
import { lazyRenderer } from '../shared/lazy-view.ts';
import {
  cachedPath,
  shapeDim,
  shapeExtremes,
  type Ring,
  type ShapeDim,
  type ShapeEnv,
  type ShapeGeometry,
} from './geometry.ts';
import { activeshapeAttributes, newshapeAttributes, supplyNewshapeDefaults } from './draw.ts';
import type { PathValue } from './path.ts';
import { shapesAttributes, supplyShapeDefaults, type FullShape } from './schema.ts';

/** The defaulted shapes of a layout. @internal */
export function shapesOf(fullLayout: Record<string, unknown> | undefined): FullShape[] {
  const list = fullLayout?.['shapes'];
  return Array.isArray(list) ? (list as FullShape[]) : [];
}

/** Where a shape sits in Plotly's layer stack. @internal */
export function shapeStack(
  s: Pick<FullShape, 'layer'>,
  x: Pick<ShapeDim, 'paper'>,
  y: Pick<ShapeDim, 'paper'>,
): LayerStack {
  if (s.layer === 'above') return 'upper';
  return x.paper || y.paper ? 'lower' : s.layer;
}

/** The subplot drawn with axes `x` and `y`. */
export function subplotOf(
  subplots: ReadonlyMap<string, SubplotInfo>,
  x: { id: string } | undefined,
  y: { id: string } | undefined,
): SubplotInfo | undefined {
  if (!x || !y) return undefined;
  for (const sp of subplots.values()) if (sp.xaxis.id === x.id && sp.yaxis.id === y.id) return sp;
  return undefined;
}

interface FillAcc {
  x: number[];
  y: number[];
  rings: number[];
  polygons: number[];
  color: number[];
}

interface LineAcc {
  x: number[];
  y: number[];
  starts: number[];
  color: number[];
  width: number[];
}

/** One group's geometry before upload. */
export interface Group {
  placement: LayerPlacement;
  x: ShapeDim['axis'];
  y: ShapeDim['axis'];
  rule: 'simple' | 'evenodd' | 'nonzero';
  dash: string;
  fill?: FillAcc;
  line?: LineAcc;
}

/**
 * A closed ring as one polyline that starts and ends mid-edge, so its ends meet on a straight
 * segment (butt caps line up) instead of leaving a notch at a corner.
 * @internal
 */
export function closedPolyline(r: Pick<Ring, 'x' | 'y'>): { x: number[]; y: number[] } {
  const n = r.x.length;
  if (n < 3) return { x: [...r.x], y: [...r.y] };
  const mx = ((r.x[0] as number) + (r.x[1] as number)) / 2;
  const my = ((r.y[0] as number) + (r.y[1] as number)) / 2;
  const x = [mx, ...r.x.slice(1), r.x[0] as number, mx];
  const y = [my, ...r.y.slice(1), r.y[0] as number, my];
  return { x, y };
}

/** Append one shape to its fill and line accumulators (pure; exported for tests). @internal */
export function accumulateShape(
  g: ShapeGeometry,
  fill: FillAcc | undefined,
  line: LineAcc | undefined,
): void {
  if (fill && g.filled) {
    const first = fill.rings.length;
    for (const r of g.rings) {
      if (r.x.length < 3) continue;
      fill.rings.push(fill.x.length);
      fill.x.push(...r.x);
      fill.y.push(...r.y);
    }
    if (fill.rings.length > first) {
      fill.polygons.push(first);
      fill.color.push(...g.fillColor);
    }
  }
  if (line && g.lineWidth > 0 && g.lineColor[3] > 0) {
    for (const r of g.rings) {
      const p = r.closed ? closedPolyline(r) : r;
      if (p.x.length < 2) continue;
      if (line.x.length > 0) line.starts.push(line.x.length);
      line.x.push(...p.x);
      line.y.push(...p.y);
      for (let i = 0; i < p.x.length; i++) {
        line.color.push(...g.lineColor);
        line.width.push(g.lineWidth);
      }
    }
  }
}

type DragMode = 'move' | 'start' | 'end' | `resize-${string}`;

/** @internal */
export interface Drag {
  index: number;
  mode: DragMode;
  base: ShapeGeometry;
  x0: number;
  y0: number;
  dx: number;
  dy: number;
}

/** @internal */
type Override = Partial<
  Pick<FullShape, 'x0' | 'x1' | 'y0' | 'y1' | 'path' | 'xanchor' | 'yanchor'>
>;

/** Distance from `p` to the segment `a`–`b`. */
function segmentDistance(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax;
  const dy = by - ay;
  const len = dx * dx + dy * dy;
  const t = len > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len)) : 0;
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}

/** Rings of a geometry in container px. */
function pxRings(g: ShapeGeometry): Ring[] {
  return g.rings.map((r) => ({
    x: r.x.map((u) => g.x.toPx(u)),
    y: r.y.map((v) => g.y.toPx(v)),
    closed: r.closed,
  }));
}

/** Handle size, px: how close to an end or edge a pointer must be to grab it. */
const GRAB = 6;

/**
 * What dragging at (`px`, `py`) does to a shape: move it, move a line end, or resize a box along
 * the edges it is near (`resize-nw`, `resize-e`, …). `undefined` when the point misses the shape.
 * @internal
 */
export function hitShape(g: ShapeGeometry, px: number, py: number): DragMode | undefined {
  const slop = Math.max(GRAB, g.lineWidth / 2 + 2);
  const t = g.shape.type;
  if (g.ends && t === 'line') {
    const [x0, y0, x1, y1] = [
      g.x.toPx(g.ends[0]),
      g.y.toPx(g.ends[1]),
      g.x.toPx(g.ends[2]),
      g.y.toPx(g.ends[3]),
    ];
    if (Math.hypot(px - x0, py - y0) <= slop + 2) return 'start';
    if (Math.hypot(px - x1, py - y1) <= slop + 2) return 'end';
    return segmentDistance(px, py, x0, y0, x1, y1) <= slop ? 'move' : undefined;
  }
  if (g.ends) {
    const xs = [g.x.toPx(g.ends[0]), g.x.toPx(g.ends[2])];
    const ys = [g.y.toPx(g.ends[1]), g.y.toPx(g.ends[3])];
    const [l, r] = [Math.min(...xs), Math.max(...xs)];
    const [tp, b] = [Math.min(...ys), Math.max(...ys)];
    if (px < l - slop || px > r + slop || py < tp - slop || py > b + slop) return undefined;
    // Small boxes only move (Plotly: resizing needs room for the handles).
    if (r - l < 3 * GRAB || b - tp < 3 * GRAB) return 'move';
    const v = Math.abs(py - tp) <= slop ? 'n' : Math.abs(py - b) <= slop ? 's' : '';
    const h = Math.abs(px - l) <= slop ? 'w' : Math.abs(px - r) <= slop ? 'e' : '';
    return v || h ? `resize-${v}${h}` : 'move';
  }
  // Paths: the stroke, or inside a closed subpath (even-odd).
  let inside = false;
  for (const r of pxRings(g)) {
    const n = r.x.length;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      if (!r.closed && j === 0) break;
      const [ax, ay, bx, by] = [r.x[i]!, r.y[i]!, r.x[j]!, r.y[j]!];
      if (segmentDistance(px, py, ax, ay, bx, by) <= slop) return 'move';
      if (r.closed && ay > py !== by > py && px < ax + ((py - ay) * (bx - ax)) / (by - ay)) {
        inside = !inside;
      }
    }
  }
  return inside ? 'move' : undefined;
}

/** Shift a value of `dim` by `d` px, in its reference units. */
function shiftValue(dim: ShapeDim, u: number, d: number): unknown {
  return dim.fromPx(dim.toPx(u) + d);
}

/** Path value → text: numbers as-is, dates with `_` between date and time (Plotly). */
function pathText(v: unknown): string {
  return typeof v === 'string' ? v.replace(' ', '_') : String(v);
}

/**
 * A path with every coordinate moved by (`dx`, `dy`) px, written with absolute commands.
 * @internal
 */
export function movePath(d: string, x: ShapeDim, y: ShapeDim, dx: number, dy: number): string {
  const out: string[] = [];
  for (const seg of cachedPath(d).segments) {
    const parts: string[] = [seg.type];
    seg.x.forEach((vx: PathValue, i) => {
      const nx = shiftValue(x, x.toClass(vx), dx);
      const ny = shiftValue(y, y.toClass(seg.y[i] as PathValue), dy);
      parts.push(`${pathText(nx)},${pathText(ny)}`);
    });
    out.push(parts.join(''));
  }
  return out.join('');
}

/** New positions of a dragged shape, in reference units (the `relayout` values). @internal */
export function dragOverride(drag: Drag, env: ShapeEnv): Override {
  const { base: g, mode, dx, dy } = drag;
  const s = g.shape;
  if (s.type === 'path') {
    return typeof s.path === 'string' ? { path: movePath(s.path, g.x, g.y, dx, dy) } : {};
  }
  if (!g.ends) return {};
  const [x0, y0, x1, y1] = g.ends;
  const out: Override = {};
  const moveX = (which: 'x0' | 'x1', d: number): void => {
    out[which] = shiftValue(g.x, which === 'x0' ? x0 : x1, d);
  };
  const moveY = (which: 'y0' | 'y1', d: number): void => {
    out[which] = shiftValue(g.y, which === 'y0' ? y0 : y1, d);
  };
  if (mode === 'move') {
    // Pixel-sized dimensions move their anchor; the px offsets stay.
    for (const [letter, d] of [
      ['x', dx],
      ['y', dy],
    ] as const) {
      const dim = letter === 'x' ? g.x : g.y;
      if (dim.pixel) {
        const scaled = shapeDim(s[`${letter}ref`], letter, false, undefined, env);
        const a = s[`${letter}anchor`];
        if (!scaled) continue;
        const u = a === undefined || a === null ? scaled.at(0.5) : scaled.toClass(a);
        out[`${letter}anchor`] = shiftValue(scaled, u, d);
      } else if (letter === 'x') {
        moveX('x0', d);
        moveX('x1', d);
      } else {
        moveY('y0', d);
        moveY('y1', d);
      }
    }
    return out;
  }
  if (mode === 'start' || mode === 'end') {
    moveX(mode === 'start' ? 'x0' : 'x1', dx);
    moveY(mode === 'start' ? 'y0' : 'y1', dy);
    return out;
  }
  const edges = mode.slice('resize-'.length);
  const left = g.x.toPx(x0) <= g.x.toPx(x1) ? 'x0' : 'x1';
  const top = g.y.toPx(y0) <= g.y.toPx(y1) ? 'y0' : 'y1';
  if (edges.includes('w')) moveX(left, dx);
  if (edges.includes('e')) moveX(left === 'x0' ? 'x1' : 'x0', dx);
  if (edges.includes('n')) moveY(top, dy);
  if (edges.includes('s')) moveY(top === 'y0' ? 'y1' : 'y0', dy);
  return out;
}

/** The shapes component (`layout.shapes`, E5.5). */
export const shapesComponent: ComponentModule = {
  name: 'shapes',
  order: 35,
  layoutSchema: {
    shapes: shapesAttributes,
    newshape: newshapeAttributes,
    activeshape: activeshapeAttributes,
  },
  supplyLayoutDefaults(layoutIn, layoutOut, ctx) {
    supplyShapeDefaults(layoutOut);
    supplyNewshapeDefaults(layoutOut);
    // In the runtime the legend is defaulted before shapes (which draw above traces).
    // Shapes can introduce legend IDs and groups, including through templates.
    if (shapesOf(layoutOut).some((s) => s.showlegend && s.visible !== false)) {
      layoutOut.showlegend = true;
      if (layoutOut[LEGENDS]) supplyLegendDefaults(layoutIn, layoutOut, ctx);
    }
  },
  extremes: (ctx) => shapeExtremes(shapesOf(ctx.fullLayout), ctx.axes, ctx.fullData.length),
  draw: lazyRenderer({
    name: 'shapes',
    used: (ctx) =>
      shapesOf(ctx.fullLayout).some((shape) => shape.visible) ||
      isDrawDragmode(ctx.fullLayout['dragmode']),
    load: () =>
      import('./view.ts').then(
        ({ ShapesView }) =>
          (ctx) =>
            new ShapesView(ctx),
      ),
  }),
};
