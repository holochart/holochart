/** Shapes gathered into batches for drawing. Loads with the shapes view. */
import type { LayerPlacement, LayerStack } from '../shared/layers.ts';
import type { Ring, ShapeDim, ShapeGeometry } from './geometry.ts';
import type { FullShape } from './schema.ts';

/** Where a shape sits in Plotly's layer stack. @internal */
export function shapeStack(
  s: Pick<FullShape, 'layer'>,
  x: Pick<ShapeDim, 'paper'>,
  y: Pick<ShapeDim, 'paper'>,
): LayerStack {
  if (s.layer === 'above') return 'upper';
  return x.paper || y.paper ? 'lower' : s.layer;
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
