/** Dragging shapes: what the pointer grabbed, and where that moves the shape. Loads with the view. */
import {
  cachedPath,
  shapeDim,
  type Ring,
  type ShapeDim,
  type ShapeEnv,
  type ShapeGeometry,
} from './geometry.ts';
import { pathText } from './outline.ts';
import type { PathValue } from './path.ts';
import type { FullShape } from './schema.ts';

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
function shiftValue(dim: ShapeDim, u: number, d: number, i = 0): unknown {
  return dim.fromPx(dim.toPx(u) + d, i);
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
      const [atX, atY] = seg.at ?? [0, 0];
      const nx = shiftValue(x, x.toClass(vx, atX), dx, atX);
      const ny = shiftValue(y, y.toClass(seg.y[i] as PathValue, atY), dy, atY);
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
    const i = which === 'x0' ? 0 : 1;
    const u = (i ? x1 : x0) - g.x.shift(s[`${which}shift`] ?? 0, i);
    out[which] = shiftValue(g.x, u, d, i);
  };
  const moveY = (which: 'y0' | 'y1', d: number): void => {
    const i = which === 'y0' ? 0 : 1;
    const u = (i ? y1 : y0) - g.y.shift(s[`${which}shift`] ?? 0, i);
    out[which] = shiftValue(g.y, u, d, i);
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
