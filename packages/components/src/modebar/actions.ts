/**
 * What modebar buttons do (plan E5.8). Everything goes through the public chart API
 * (`chart.relayout`), so modebar actions emit the same events and follow the same update path
 * as programmatic edits. The range math and update builders are pure and unit-tested.
 */
import { isPlainObject } from '@mk7s/holochart-core';

/** Zoom factor of the "Zoom in" button (half the span); "Zoom out" doubles it. @internal */
export const MODEBAR_ZOOM_IN_FACTOR = 0.5;
/** Zoom factor of the "Zoom out" button. @internal */
export const MODEBAR_ZOOM_OUT_FACTOR = 2;

/** The parts of a cartesian axis (`AxisInfo`) the modebar actions use. @internal */
export interface ModebarAxisLike {
  /** Layout key: `'xaxis'`, `'yaxis2'`, … */
  readonly name: string;
  /** The defaulted axis (read for `fixedrange` and `showspikes`). */
  readonly full?: unknown;
  readonly scale: {
    /** Range in use, linear coordinates (`range[0] > range[1]` when reversed). */
    readonly range: readonly [number, number];
    /** Linear → range value (numbers; ISO strings on date axes). */
    l2r(l: number): unknown;
  };
}

/** A layout update (attribute string → value), as passed to `chart.relayout`. @internal */
export type ModebarLayoutUpdate = Record<string, unknown>;

/** What {@link recordModebarResetState} remembers of one axis' input. @internal */
export interface ModebarAxisResetEntry {
  readonly range?: readonly unknown[];
  readonly autorange?: unknown;
}

/** The initial axis ranges "Reset axes" returns to, by layout key (`'xaxis2'`). @internal */
export type ModebarResetState = ReadonlyMap<string, ModebarAxisResetEntry>;

const AXIS_KEY = /^[xy]axis([2-9]|[1-9]\d+)?$/;

function fullRecord(axis: ModebarAxisLike): Readonly<Record<string, unknown>> | undefined {
  const full = axis.full;
  return typeof full === 'object' && full !== null ? (full as Record<string, unknown>) : undefined;
}

function fullField(axis: ModebarAxisLike, key: string): unknown {
  return fullRecord(axis)?.[key];
}

/**
 * Whether the axis may not be zoomed (`fixedrange: true`). Read defensively: `full` is untyped
 * here.
 * @internal
 */
export function modebarAxisFixed(axis: ModebarAxisLike): boolean {
  return fullField(axis, 'fixedrange') === true;
}

/**
 * Scale a linear range about its center: `factor` 0.5 halves the span (zoom in), 2 doubles it
 * (zoom out). Reversed ranges stay reversed. `undefined` for non-finite input.
 * @internal
 */
export function modebarZoomRange(
  range: readonly [number, number],
  factor: number,
): [number, number] | undefined {
  const [r0, r1] = range;
  if (!Number.isFinite(r0) || !Number.isFinite(r1) || !(factor > 0)) return undefined;
  const center = (r0 + r1) / 2;
  const half = ((r1 - r0) / 2) * factor;
  return [center - half, center + half];
}

/**
 * The relayout update for "Zoom in"/"Zoom out": every non-fixed axis' range scaled about its
 * center in linear space, converted back to range values (`l2r`: exponents on log axes, ISO
 * strings on date axes), as `'<axis>.range': [a, b]`.
 * @internal
 */
export function modebarZoomUpdate(
  axes: Iterable<ModebarAxisLike>,
  factor: number,
): ModebarLayoutUpdate {
  const out: ModebarLayoutUpdate = {};
  for (const axis of axes) {
    if (modebarAxisFixed(axis)) continue;
    const range = modebarZoomRange(axis.scale.range, factor);
    if (!range) continue;
    out[`${axis.name}.range`] = [axis.scale.l2r(range[0]), axis.scale.l2r(range[1])];
  }
  return out;
}

/**
 * The relayout update for "Autoscale": `'<axis>.autorange': true` on every non-fixed axis.
 * @internal
 */
export function modebarAutoscaleUpdate(axes: Iterable<ModebarAxisLike>): ModebarLayoutUpdate {
  const out: ModebarLayoutUpdate = {};
  for (const axis of axes) if (!modebarAxisFixed(axis)) out[`${axis.name}.autorange`] = true;
  return out;
}

/**
 * Remember the axis ranges of the user's input layout (`chart.layout`), for "Reset axes". Only
 * axes whose input has a `range` array or an `autorange` are recorded; the others reset to
 * autorange. Arrays are copied, so later edits of the input do not leak in.
 * @internal
 */
export function recordModebarResetState(
  layout: Readonly<Record<string, unknown>>,
): ModebarResetState {
  const state = new Map<string, ModebarAxisResetEntry>();
  for (const [key, value] of Object.entries(layout)) {
    if (!AXIS_KEY.test(key) || !isPlainObject(value)) continue;
    const range = Array.isArray(value['range']) ? [...(value['range'] as unknown[])] : undefined;
    const autorange = value['autorange'];
    if (range === undefined && autorange === undefined) continue;
    state.set(key, {
      ...(range !== undefined && { range }),
      ...(autorange !== undefined && { autorange }),
    });
  }
  return state;
}

/**
 * The relayout update for "Reset axes": each non-fixed axis goes back to its recorded input range
 * (with its recorded `autorange`, if any); axes without a recorded range autorange (keeping a
 * recorded non-`false` `autorange` such as `'reversed'`). A range the user's current input holds
 * is cleared (`null`) when autoranging, so the input returns to its original shape.
 *
 * @param layout - The current input layout (`chart.layout`), to know which ranges to clear.
 * @internal
 */
export function modebarResetUpdate(
  axes: Iterable<ModebarAxisLike>,
  state: ModebarResetState,
  layout: Readonly<Record<string, unknown>> = {},
): ModebarLayoutUpdate {
  const out: ModebarLayoutUpdate = {};
  for (const axis of axes) {
    if (modebarAxisFixed(axis)) continue;
    const entry = state.get(axis.name);
    if (entry?.range !== undefined) {
      out[`${axis.name}.range`] = [...entry.range];
      if (entry.autorange !== undefined) out[`${axis.name}.autorange`] = entry.autorange;
      continue;
    }
    const auto = entry?.autorange;
    out[`${axis.name}.autorange`] = auto !== undefined && auto !== false ? auto : true;
    const current = layout[axis.name];
    if (isPlainObject(current) && Array.isArray(current['range'])) {
      out[`${axis.name}.range`] = null;
    }
  }
  return out;
}

/**
 * Whether any axis shows spike lines, and whether any axis carries a defaulted `showspikes`.
 * @internal
 */
export function modebarSpikelinesState(axes: Iterable<ModebarAxisLike>): {
  readonly supported: boolean;
  readonly on: boolean;
} {
  let supported = false;
  let on = false;
  for (const axis of axes) {
    const full = fullRecord(axis);
    if (full !== undefined && 'showspikes' in full) supported = true;
    if (fullField(axis, 'showspikes') === true) on = true;
  }
  return { supported, on };
}

/**
 * The relayout update for "Toggle Spike Lines": `'<axis>.showspikes'` on every axis, flipped from
 * the current state. Every defaulted cartesian axis has `showspikes`, so the update is empty only
 * when there are no cartesian axes (a pie-only chart) or the axes carry no defaulted attributes.
 * @internal
 */
export function modebarSpikelinesUpdate(axes: Iterable<ModebarAxisLike>): ModebarLayoutUpdate {
  const list = [...axes];
  const { supported, on } = modebarSpikelinesState(list);
  const out: ModebarLayoutUpdate = {};
  if (!supported) return out;
  for (const axis of list) out[`${axis.name}.showspikes`] = !on;
  return out;
}

/** `config.toImageButtonOptions` as the modebar reads it (Plotly's). @internal */
export interface ModebarImageOptions {
  readonly format?: unknown;
  readonly filename?: unknown;
  readonly width?: unknown;
  readonly height?: unknown;
  readonly scale?: unknown;
}

/** What {@link modebarDownloadImage} passes to `chart.downloadImage`. @internal */
export interface ModebarDownloadRequest {
  format?: 'png' | 'jpeg' | 'webp' | 'svg' | 'pdf';
  filename?: string;
  width?: number;
  height?: number;
  scale?: number;
}

/** The parts of a chart {@link modebarDownloadImage} uses. @internal */
export interface ModebarImageSource {
  readonly fullConfig: { readonly toImageButtonOptions?: ModebarImageOptions } | undefined;
  /** The chart's image export: renders offscreen and saves the file. */
  downloadImage(options: ModebarDownloadRequest): Promise<unknown>;
}

/**
 * The download request of `config.toImageButtonOptions` (unset fields: the export defaults).
 * @internal
 */
export function modebarImageRequest(
  options: ModebarImageOptions | undefined,
): ModebarDownloadRequest {
  const out: ModebarDownloadRequest = {};
  const o = options ?? {};
  if (
    o.format === 'png' ||
    o.format === 'jpeg' ||
    o.format === 'webp' ||
    o.format === 'svg' ||
    o.format === 'pdf'
  ) {
    out.format = o.format;
  }
  if (typeof o.filename === 'string' && o.filename !== '') out.filename = o.filename;
  const positive = (v: unknown): v is number =>
    typeof v === 'number' && Number.isFinite(v) && v > 0;
  if (positive(o.width)) out.width = o.width;
  if (positive(o.height)) out.height = o.height;
  if (positive(o.scale)) out.scale = o.scale;
  return out;
}

/**
 * The camera button: export the chart with `chart.downloadImage` (plan E18.1) as
 * `config.toImageButtonOptions` says — `format` (default png), `filename` (default `newplot`),
 * `width` / `height` (default: the chart's size) and `scale` (default 1). The image is drawn
 * offscreen at that size, so it never contains the modebar or hover labels. Failures are logged,
 * not thrown (a click handler has no one to report to).
 * @internal
 */
export function modebarDownloadImage(chart: ModebarImageSource): Promise<void> {
  const request = modebarImageRequest(chart.fullConfig?.toImageButtonOptions);
  return chart.downloadImage(request).then(
    () => undefined,
    (error: unknown) => {
      console.error('holochart: image export failed', error);
    },
  );
}
