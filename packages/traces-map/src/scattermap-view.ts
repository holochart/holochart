import {
  isArrayLike,
  toNumber,
  toRGBA,
  type FullLayout,
  type FullTrace,
} from '@mk7s/holochart-core';
import {
  createLazyFillPrimitive,
  LinePrimitive,
  MarkerSet,
  type LazyFillPrimitive,
  type MarkerData,
  type Primitive,
  type Viewport,
} from '@mk7s/holochart-render';
import {
  domainRect,
  type TracePlotContext,
  type TraceRenderer,
  type TraceUpdatePlan,
  type TraceView,
} from '@mk7s/holochart-runtime';
import { createLazyTraceRenderer } from '@mk7s/holochart-runtime/view';
import { mapColor, resolveColorMapping } from '@mk7s/holochart-traces-basic';
import { Object3D } from 'three';
import { mapOf, readMapLayout } from './layout.ts';
import type { MapScatterDetails, MapScatterDetailsInput } from './map-scatter-details.ts';
import type { MapDensityInput } from './scattermap-density.ts';
import {
  sampleAnchor,
  samplePoint,
  scatterMapDensityMode,
  type MapScatterCalc,
} from './scattermap.ts';
import { DESELECT_DIM, selectionMarker } from './selection.ts';

const fallback: NonNullable<ReturnType<typeof toRGBA>> = [0.12, 0.36, 0.72, 1];
const color = (v: unknown) => (typeof v === 'string' ? toRGBA(v) : null) ?? fallback;
const number = (v: unknown, dflt: number) =>
  typeof v === 'number' && Number.isFinite(v) ? v : dflt;

function markerColors(marker: Readonly<Record<string, unknown>> | undefined, layout: FullLayout) {
  const values = marker?.['color'];
  if (!isArrayLike(values)) return color(values);
  const mapping = resolveColorMapping(marker, layout);
  const rgba = new Float32Array(values.length * 4);
  for (let i = 0; i < values.length; i++) {
    const value = values[i];
    rgba.set(
      mapping && typeof value === 'number' ? mapColor(value, mapping, fallback) : color(value),
      i * 4,
    );
  }
  return rgba;
}
/** Diameters in pixels. As in Plotly, `sizeref`, `sizemin` and `sizemode` apply to arrays. */
function markerSizes(marker: Readonly<Record<string, unknown>> | undefined) {
  const size = marker?.['size'];
  if (!isArrayLike(size)) return number(size, 8);
  const ref = number(marker!['sizeref'], 1) || 1;
  const min = number(marker!['sizemin'], 0);
  return Float32Array.from(size, (value) => {
    const radius = (toNumber(value) ?? 0) / 2 / ref;
    return radius > 0
      ? 2 * Math.max(marker!['sizemode'] === 'area' ? Math.sqrt(radius) : radius, min)
      : 0;
  });
}

/** Only expand the marker attributes that a selection actually changes. */
function styleSelection(
  data: Pick<MarkerData, 'color' | 'opacity' | 'size'>,
  trace: FullTrace,
  selectedPoints: readonly number[],
  count: number,
  traceOpacity: number,
) {
  const on = selectionMarker(trace, 'selected');
  const off = selectionMarker(trace, 'unselected');
  const selected = new Set(selectedPoints);
  const at = (value: number | ArrayLike<number> | undefined, i: number, fallback: number) =>
    isArrayLike(value) ? (value[i] ?? fallback) : (value ?? fallback);

  if (
    (!on && !off) ||
    isArrayLike(data.opacity) ||
    on?.opacity !== undefined ||
    off?.opacity !== undefined
  ) {
    const base = data.opacity;
    data.opacity = Float32Array.from({ length: count }, (_, i) => {
      const opacity = at(base, i, traceOpacity);
      const override = (selected.has(i) ? on : off)?.opacity;
      return override === undefined
        ? opacity * (selected.has(i) ? 1 : DESELECT_DIM)
        : override * traceOpacity;
    });
  }

  if (on?.size !== undefined || off?.size !== undefined) {
    const base = data.size;
    data.size = Float32Array.from(
      { length: count },
      (_, i) => (selected.has(i) ? on : off)?.size ?? at(base, i, 8),
    );
  }

  if (on?.color || off?.color) {
    const base = data.color ?? fallback;
    const selectedColor = on?.color ? color(on.color) : undefined;
    const unselectedColor = off?.color ? color(off.color) : undefined;
    const colors = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      const start = i * 4;
      const original =
        base instanceof Float32Array
          ? start + 4 <= base.length
            ? base.subarray(start, start + 4)
            : fallback
          : base;
      colors.set((selected.has(i) ? selectedColor : unselectedColor) ?? original, start);
    }
    data.color = colors;
  }
}

const warnedBelow = new WeakSet<Viewport>();
const mapDensity = /* @__PURE__ */ createLazyTraceRenderer<MapDensityInput>(
  'scattermap density',
  () => import('./scattermap-density.ts').then((module) => module.scatterMapDensityRenderer),
);

/** Track the lazy load in chart readiness, and keep only the latest inputs while it loads. */
class LazyMapScatterDetails implements Primitive<MapScatterDetailsInput> {
  readonly object = new Object3D();
  ready: Promise<void>;
  #input?: MapScatterDetailsInput;
  #details?: MapScatterDetails;

  constructor(input: MapScatterDetailsInput) {
    this.#input = input;
    this.ready = import('./map-scatter-details.ts').then(
      ({ MapScatterDetails }) => {
        if (!this.#input) return;
        this.#details = new MapScatterDetails();
        return this.#details.update(this.#input);
      },
      () => console.warn('[holochart] Could not load map marker icons and labels.'),
    );
  }

  update(input: MapScatterDetailsInput) {
    this.#input = input;
    if (this.#details) this.ready = this.#details.update(input);
  }

  setTransform() {}
  setViewport() {}
  dispose() {
    this.#input = undefined;
    this.#details?.dispose();
  }
}

class ScatterMapView {
  #markers: MarkerSet | undefined;
  #line: LinePrimitive | undefined;
  #fill: LazyFillPrimitive | undefined;
  #details?: LazyMapScatterDetails;
  #density?: TraceView<MapDensityInput>;
  #viewport: Viewport | undefined;
  #ctx!: TracePlotContext<MapScatterCalc>;

  constructor(ctx: TracePlotContext<MapScatterCalc>) {
    this.update(ctx);
  }

  update(ctx: TracePlotContext<MapScatterCalc>, plan?: TraceUpdatePlan) {
    this.#ctx = ctx;
    const id = mapOf(ctx.trace);
    const layout = readMapLayout(ctx.fullLayout[id]);
    if (!ctx.plotArea || !ctx.subplotViewport) return;
    const rect = domainRect(ctx.plotArea, layout.domain.x, layout.domain.y);
    const viewport = ctx.subplotViewport(id, { kind: '2d', rect });
    if (viewport !== this.#viewport) {
      if (this.#markers) ctx.remove(this.#markers);
      if (this.#line) ctx.remove(this.#line);
      if (this.#fill) ctx.remove(this.#fill);
      this.#markers = this.#line = this.#fill = undefined;
      this.#viewport = viewport;
    }
    const { calc, trace } = ctx;
    calc.view = { rect, viewport, height: ctx.viewport.rect.height };
    if (trace['below'] && !warnedBelow.has(viewport)) {
      warnedBelow.add(viewport);
      console.warn('[holochart] Map traces draw above the basemap. The below setting is ignored.');
    }
    const mode = String(trace['mode'] ?? 'markers').split('+');
    const order = ctx.index * 3;
    const opacity = number(trace['opacity'], 1);
    const line = trace['line'] as Record<string, unknown> | undefined;
    const marker = trace['marker'] as Record<string, unknown> | undefined;
    if (calc.fill) {
      const inherited =
        (mode.includes('lines') && line?.['color']) ||
        (mode.includes('markers') && marker?.['color']);
      const [r, g, b] = color(inherited);
      const fillColor =
        typeof trace['fillcolor'] === 'string'
          ? color(trace['fillcolor'])
          : ([r, g, b, 0.5] as const);
      const data = { ...calc.fill, color: fillColor, opacity };
      if (!this.#fill) {
        this.#fill = createLazyFillPrimitive(ctx.primitives, data);
        ctx.add(this.#fill, viewport);
      } else this.#fill.update(data);
      this.#fill.object.renderOrder = order;
    } else if (this.#fill) {
      ctx.remove(this.#fill);
      this.#fill = undefined;
    }
    if (mode.includes('lines')) {
      const data = {
        x: calc.x,
        y: calc.y,
        starts: calc.starts,
        connectGaps: trace['connectgaps'] === true,
        opacity,
        color: color(line?.['color']),
        width: number(line?.['width'], 2),
      };
      if (!this.#line) {
        this.#line = new LinePrimitive(ctx.primitives, data);
        ctx.add(this.#line, viewport);
      } else this.#line.update(data);
      this.#line.object.renderOrder = order + 1;
    } else if (this.#line) {
      ctx.remove(this.#line);
      this.#line = undefined;
    }
    const drawMarkers = mode.includes('markers');
    if (drawMarkers && marker?.['aggregate']) {
      const densityInput: MapDensityInput = {
        scatter: calc,
        mapViewport: viewport,
        showMarkers: (visible: boolean) => {
          if (visible) scatterMapDensityMode.delete(calc);
          else scatterMapDensityMode.add(calc);
          this.#drawMarkers(visible);
        },
      };
      const densityCtx = { ...ctx, calc: densityInput };
      if (!this.#density) {
        densityInput.showMarkers(false);
        this.#density = mapDensity.create(densityCtx);
      } else if (plan) this.#density.update(densityCtx, plan);
    } else {
      this.dispose();
      this.#drawMarkers(drawMarkers);
    }
  }

  #drawMarkers(visible: boolean) {
    const viewport = this.#viewport!;
    const ctx = this.#ctx;
    const { calc, trace } = ctx;
    const marker = trace['marker'] as Record<string, unknown> | undefined;
    const opacity = number(trace['opacity'], 1);
    const clustered =
      visible && (trace['cluster'] as { enabled?: boolean } | undefined)?.enabled === true;
    if (!clustered) calc.shown = undefined;
    let size: MarkerData['size'] | undefined;
    if (visible) {
      const o = marker?.['opacity'];
      const data = {
        x: calc.shown ?? calc.x,
        y: calc.y,
        color: markerColors(marker, ctx.fullLayout),
        size: markerSizes(marker),
        opacity: isArrayLike(o)
          ? Float32Array.from(o, (n) => opacity * number(n, 1))
          : opacity * number(o, 1),
      };
      if (ctx.selectedPoints)
        styleSelection(data, trace, ctx.selectedPoints, calc.x.length, opacity);
      size = data.size;
      if (!this.#markers) {
        this.#markers = new MarkerSet(ctx.primitives, data);
        ctx.add(this.#markers, viewport);
      } else this.#markers.update(data);
      this.#markers.object.renderOrder = ctx.index * 3 + 2;
    } else if (this.#markers) {
      ctx.remove(this.#markers);
      this.#markers = undefined;
    }
    const symbol = this.#markers && marker?.['symbol'];
    const labels =
      clustered ||
      (String(trace['mode']).includes('text') && (trace['text'] || trace['texttemplate']))
        ? ctx.subplotViewport?.(mapOf(trace) + '-labels', { kind: '2d', rect: viewport.rect })
        : undefined;
    if (this.#details || labels || (symbol && symbol !== 'circle')) {
      const input = {
        ctx,
        viewport,
        labels,
        marker: this.#markers,
        symbol,
        size,
        opacity,
        clustered,
      };
      if (this.#details) this.#details.update(input);
      else ctx.add((this.#details = new LazyMapScatterDetails(input)));
    }
  }

  dispose() {
    this.#density?.dispose?.();
    this.#density = undefined;
    scatterMapDensityMode.delete(this.#ctx.calc);
  }

  hoverPointAt(index: number) {
    const { calc, trace } = this.#ctx;
    const at = sampleAnchor(calc, index);
    return at && samplePoint(calc, trace, index, ...at);
  }
}

export const scatterMapRenderer: TraceRenderer<MapScatterCalc> = {
  create: (ctx) => new ScatterMapView(ctx),
};
