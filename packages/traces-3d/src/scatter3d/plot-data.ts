import { textFontFrom } from '@mk7s/holochart-render';
import {
  isArrayLike,
  richTextLabel,
  type FullLayout,
  type FullTrace,
  type RGBAColor,
} from '@mk7s/holochart-core';
import type { TextLabel } from '@mk7s/holochart-render';
import { formatTemplate } from '@mk7s/holochart-runtime';
import { mapColor, resolveColorMapping } from '@mk7s/holochart-traces-basic';
import type { Scene3D } from '../scene/scene.ts';
import type { Scatter3dCalc } from './calc.ts';
import { hasLines3d } from './mode.ts';
import { ribbonMesh, tubeMesh, type LineMesh } from './line-mesh.ts';
import { at, rgba } from '../shared/values.ts';
type Container = Record<string, unknown>;

/**
 * Drawn px per px of a 3D line's `width`: Plotly's WebGL lines are half as wide as they say, which
 * its default of 2 allows for.
 */
export const LINE_SCALE = 0.5;

/** The px width a trace's `line` is drawn at. */
export function lineWidth3d(line: Container): number {
  return (typeof line['width'] === 'number' ? line['width'] : 2) * LINE_SCALE;
}

export function opacityOf(trace: FullTrace): number {
  return typeof trace['opacity'] === 'number' ? trace['opacity'] : 1;
}

type Range = readonly [number, number];

/**
 * The points a scene shows markers and text for: those outside the axis `ranges` become gaps. As in
 * Plotly a marker or label is drawn whole or not at all. Returns `calc` when every point is inside.
 */
export function pointsInside(
  calc: Pick<Scatter3dCalc, 'length' | 'x' | 'y' | 'z'>,
  ranges: readonly Range[],
): Pick<Scatter3dCalc, 'length' | 'x' | 'y' | 'z'> {
  let x = calc.x;
  [calc.x, calc.y, calc.z].forEach((values, d) => {
    const [a, b] = ranges[d]!;
    // Rounding must not drop a point on the edge of its range.
    const slack = Math.abs(b - a) * 1e-9;
    const lo = Math.min(a, b) - slack;
    const hi = Math.max(a, b) + slack;
    for (let i = 0; i < calc.length; i++) {
      const v = values[i]!;
      if (v >= lo && v <= hi) continue;
      if (x === calc.x) x = calc.x.slice();
      x[i] = NaN;
    }
  });
  return x === calc.x ? calc : { length: calc.length, x, y: calc.y, z: calc.z };
}

/** `c` with its list `key` filled up to `length`: Plotly's defaults for points past the end. */
function filled(
  c: Container | undefined,
  key: 'color' | 'symbol',
  length: number,
): Container | undefined {
  const v = c?.[key];
  return isArrayLike(v) && v.length < length
    ? {
        ...c,
        [key]: Array.from({ length }, (_, i) =>
          i < v.length ? v[i] : key === 'color' ? '#444' : 'circle',
        ),
      }
    : c;
}

/** The trace with short `marker` color and symbol lists filled up to `length`, as Plotly does. */
export function fillMarkerLists(trace: FullTrace, length: number): FullTrace {
  const marker = filled(filled(trace['marker'] as Container, 'color', length), 'symbol', length);
  const line = filled(marker?.['line'] as Container | undefined, 'color', length);
  return { ...trace, marker: { ...marker, line } } as FullTrace;
}

/** Line colors: one color, or per point through `line.colorscale` (mapped on the CPU). */
export function lineColors(
  trace: FullTrace,
  length: number,
  fullLayout: FullLayout | undefined,
): RGBAColor | Float32Array {
  const line = filled((trace['line'] ?? {}) as Container, 'color', length)!;
  const mapping = resolveColorMapping(line, fullLayout);
  const c = line['color'];
  if (Array.isArray(c) || ArrayBuffer.isView(c)) {
    const values = c as ArrayLike<unknown>;
    const out = new Float32Array(length * 4);
    for (let i = 0; i < length; i++) {
      const v = values[i];
      const color =
        typeof v === 'string'
          ? rgba(v, [0, 0, 0, 1])
          : mapping
            ? mapColor(typeof v === 'number' ? v : NaN, mapping)
            : ([0.5, 0.5, 0.5, 1] as RGBAColor);
      out.set(color, i * 4);
    }
    return out;
  }
  return rgba(c, [0.12, 0.47, 0.71, 1]);
}

/**
 * Text anchors and px offset for a `textposition`. Plotly's 3D text keeps one font `size` away from
 * its point, whatever the marker's size (the label's line box is taller than its letters).
 */
export function textAnchor3d(
  position: string,
  size: number,
): Pick<TextLabel, 'anchorX' | 'anchorY' | 'offset'> {
  const v = position.includes('top') ? -1 : position.includes('bottom') ? 1 : 0;
  const h = position.includes('left') ? -1 : position.includes('right') ? 1 : 0;
  return {
    anchorX: h < 0 ? 'right' : h > 0 ? 'left' : 'center',
    anchorY: v < 0 ? 'bottom' : v > 0 ? 'top' : 'middle',
    offset: [h * size, v * size * 0.7],
  };
}

/** Text labels of `mode` `text` (texttemplate over text), at the points, facing the camera. */
export function textLabels3d(
  trace: FullTrace,
  calc: Pick<Scatter3dCalc, 'length' | 'x' | 'y' | 'z'>,
): TextLabel[] {
  const out: TextLabel[] = [];
  const font = (trace['textfont'] ?? {}) as Container;
  const template = trace['texttemplate'];
  const opacity = opacityOf(trace);
  for (let i = 0; i < calc.length; i++) {
    const x = calc.x[i]!;
    const y = calc.y[i]!;
    const z = calc.z[i]!;
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) continue;
    const tpl = at(template, i);
    let raw: string;
    if (typeof tpl === 'string' && tpl !== '') {
      raw = formatTemplate(
        tpl,
        {
          values: {
            x: at(trace['x'], i),
            y: at(trace['y'], i),
            z: at(trace['z'], i),
            text: at(trace['text'], i),
            customdata: at(trace['customdata'], i),
            pointNumber: i,
          },
          fullData: trace,
          data: trace._input,
          pointIndex: i,
        },
        { fallback: trace['texttemplatefallback'] },
      );
    } else {
      const t = at(trace['text'], i);
      raw = t === undefined || t === null ? '' : String(t);
    }
    if (raw === '') continue;
    const base = textFontFrom((field) => at(font[field], i));
    const rich = richTextLabel(raw, base, { newlines: 'break' });
    const color = rgba(at(font['color'], i), [0.27, 0.27, 0.27, 1]);
    const pos = at(trace['textposition'], i);
    out.push({
      text: rich ? rich.text : raw,
      x,
      y,
      z,
      font: rich ? rich.font : base,
      color: [color[0], color[1], color[2], color[3] * opacity],
      lineHeight: 1.3,
      ...textAnchor3d(typeof pos === 'string' ? pos : 'top center', base.size),
      ...(rich?.runs ? { runs: rich.runs } : {}),
    });
  }
  return out;
}

/** The error bars as one gapped polyline with per-vertex colors and widths (linear space). */
export function errorSegments(
  trace: FullTrace,
  calc: Scatter3dCalc,
):
  | { x: Float64Array; y: Float64Array; z: Float64Array; color: Float32Array; width: Float32Array }
  | undefined {
  const total = calc.errors.reduce((n, e) => n + e.count, 0);
  if (total === 0) return undefined;
  const x = new Float64Array(total * 3);
  const y = new Float64Array(total * 3);
  const z = new Float64Array(total * 3);
  const color = new Float32Array(total * 12);
  const width = new Float32Array(total * 3);
  const opacity = opacityOf(trace);
  let k = 0;
  for (const bars of calc.errors) {
    let style = (trace[`error_${bars.letter}`] ?? {}) as Container;
    if (style['copy_zstyle'] === true) style = (trace['error_z'] ?? {}) as Container;
    const c = rgba(style['color'], [0.27, 0.27, 0.27, 1]);
    const rgbaOut: RGBAColor = [c[0], c[1], c[2], c[3] * opacity];
    const w = (typeof style['thickness'] === 'number' ? style['thickness'] : 2) * LINE_SCALE;
    const d = bars.letter === 'x' ? 0 : bars.letter === 'y' ? 1 : 2;
    for (let i = 0; i < calc.length; i++) {
      const lo = bars.minus[i]!;
      const hi = bars.plus[i]!;
      if (Number.isNaN(lo) || Number.isNaN(hi)) continue;
      for (let v = 0; v < 3; v++) {
        const j = k + v;
        const end = v === 0 ? lo : hi;
        x[j] = d === 0 ? end : calc.x[i]!;
        y[j] = d === 1 ? end : calc.y[i]!;
        z[j] = d === 2 ? end : calc.z[i]!;
        if (v === 2) x[j] = y[j] = z[j] = NaN;
        color.set(rgbaOut, j * 4);
        width[j] = w;
      }
      k += 3;
    }
  }
  // Lower ends clipped on log axes (−∞) run to far below the range: clamp to a finite value.
  for (const arr of [x, y, z]) {
    for (let j = 0; j < arr.length; j++) if (arr[j] === -Infinity) arr[j] = -1e300;
  }
  return { x, y, z, color, width };
}

/** `line.render` of a defaulted trace drawing lines (`'screen'` without lines too). */
export function lineRender3d(trace: FullTrace): 'screen' | 'tube' | 'ribbon' {
  const r = ((trace['line'] ?? {}) as Container)['render'];
  return hasLines3d(trace['mode']) && (r === 'tube' || r === 'ribbon') ? r : 'screen';
}

/**
 * The tube or ribbon mesh of a trace's line in scene units (`line-mesh.ts`): the points through
 * the scene's transform, the tube radius as a fraction of the axis box's longest side, the ribbon
 * width in axis units (default a twentieth of the axis range).
 */
export function lineMesh3d(
  trace: FullTrace,
  calc: Scatter3dCalc,
  scene: Pick<Scene3D, 'transform' | 'layout'>,
  fullLayout: FullLayout | undefined,
): LineMesh {
  const t = scene.transform;
  const n = calc.length;
  const x = new Float64Array(n);
  const y = new Float64Array(n);
  const z = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    x[i] = calc.x[i]! * t.scaleX + t.offsetX;
    y[i] = calc.y[i]! * t.scaleY + t.offsetY;
    z[i] = calc.z[i]! * t.scaleZ + t.offsetZ;
  }
  const line = (trace['line'] ?? {}) as Container;
  const input = {
    x,
    y,
    z,
    color: lineColors(trace, n, fullLayout),
    connectGaps: trace['connectgaps'] === true,
  };
  if (lineRender3d(trace) === 'tube') {
    const r = typeof line['radius'] === 'number' ? line['radius'] : 0.01;
    return tubeMesh(input, r * Math.max(...scene.layout.aspect));
  }
  const ribbon = (line['ribbon'] ?? {}) as Container;
  const d = ribbon['axis'] === 'x' ? 0 : ribbon['axis'] === 'z' ? 2 : 1;
  const range = scene.layout.axes[d].range;
  const width =
    typeof ribbon['width'] === 'number' ? ribbon['width'] : Math.abs(range[1] - range[0]) / 20;
  const scale = Math.abs(d === 0 ? t.scaleX : d === 1 ? t.scaleY : t.scaleZ);
  return ribbonMesh(input, d, (width * scale) / 2);
}
