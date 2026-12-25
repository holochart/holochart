/**
 * One ternary subplot as laid out for drawing (CHART-3): the (a, b, c) → px mapping shared by the
 * traces, the axes and the interactions, following plotly.js `plots/ternary/ternary.js`
 * (`adjustLayout`).
 *
 * The subplot is an equilateral triangle, as large as its domain allows, with `a` at the top, `b` at
 * the bottom left and `c` at the bottom right. Each axis has a minimum (`min`); the maximum is what
 * the other two minimums leave of `sum`. In geometric px (y up) the origin is the triangle's
 * centroid, so its outline is the "circle" of a three-category polar subplot and clipping, fills and
 * the scatter views work as on polar subplots (`polar/planar.ts`).
 *
 * A subplot is rebuilt after every layout pass. Drags change its minimums in place
 * ({@link TernarySubplot.setView}) and commit them with a relayout when they end.
 */
import {
  computeTicks,
  createScale,
  createTickFormatter,
  type FullAxis,
  type FullLayout,
  type Scale,
  type Tick,
} from '@mk7s/holochart-core';
import type { ViewportRect } from '@mk7s/holochart-render';
import { regionTester, TAU, type PolarRegion, type RegionTester } from '../polar/geometry.ts';
import { ViewListeners, type PlanarSubplot } from '../polar/planar.ts';
import { domainRect } from '../polar/subplot.ts';

type Container = Record<string, unknown>;

/** The components, in drawing order: top, bottom left, bottom right. */
export const COMPONENTS = ['a', 'b', 'c'] as const;
export type Component = (typeof COMPONENTS)[number];
export type Abc = Record<Component, number>;

/** The points of a trace, scaled so that `a + b + c` is the subplot's `sum`. */
export interface TernaryCoordinates {
  readonly a: Float64Array;
  readonly b: Float64Array;
  readonly c: Float64Array;
  readonly length: number;
}

/** Width of the triangle over its height. */
const ASPECT = Math.sqrt(4 / 3);

/** A ternary subplot laid out (see the module comment). @experimental */
export class TernarySubplot implements PlanarSubplot<TernaryCoordinates> {
  readonly id: string;
  /** The subplot's defaulted layout container (`fullLayout.ternaryN`) of the build. */
  readonly layout: Container;
  /** Centroid of the triangle, container px. */
  readonly cx: number;
  readonly cy: number;
  /** Sides of the triangle's box, px. */
  readonly width: number;
  readonly height: number;
  /** The triangle's box, container px. */
  readonly box: ViewportRect;
  readonly sum: number;
  readonly region: PolarRegion;
  readonly tester: RegionTester;
  version = 0;
  #min: Abc;
  readonly #locale: FullLayout['_locale'];
  readonly #listeners = new ViewListeners();
  #labelers: Partial<Record<Component, (v: number) => string>> = {};

  /** `top`: px kept free above the triangle, inside its domain. */
  constructor(fullLayout: FullLayout, id: string, plotArea: Readonly<ViewportRect>, top = 0) {
    const layout = (fullLayout[id] ?? {}) as Container;
    this.id = id;
    this.layout = layout;
    this.#locale = fullLayout._locale;
    const rect = domainRect(layout, plotArea);
    const room = rect.height - top;
    const height = Math.max(0, Math.min(room, rect.width / ASPECT));
    const width = height * ASPECT;
    this.width = width;
    this.height = height;
    const x = rect.x + (rect.width - width) / 2;
    const y = rect.y + top + (room - height) / 2;
    this.box = { x, y, width, height };
    this.cx = x + width / 2;
    this.cy = y + (height * 2) / 3;
    this.sum = typeof layout['sum'] === 'number' && layout['sum'] > 0 ? layout['sum'] : 1;
    const min = (k: Component): number => Number(this.axis(k)['min']) || 0;
    this.#min = { a: min('a'), b: min('b'), c: min('c') };
    this.region = {
      r0: 0,
      r1: (height * 2) / 3,
      sector: [0, TAU],
      vangles: [TAU / 4, (TAU * 7) / 12, (TAU * 11) / 12],
    };
    this.tester = { ...regionTester(this.region), convex: true };
  }

  /** The defaulted container of an axis. */
  axis(k: Component): Container {
    return (this.layout[`${k}axis`] ?? {}) as Container;
  }

  /** The minimum of each axis in use. */
  get min(): Readonly<Abc> {
    return this.#min;
  }

  /** What each axis spans: from its minimum to its maximum. */
  get span(): number {
    return this.sum - this.#min.a - this.#min.b - this.#min.c;
  }

  /** Geometric px of the point at the given fractions of the axes' span. */
  at(fa: number, fc: number): [number, number] {
    return [this.width * (fc - (1 - fa) / 2), this.height * (fa - 1 / 3)];
  }

  /** The fractions of the axes' span at a point in geometric px. */
  fractions(x: number, y: number): Abc {
    const a = y / this.height + 1 / 3;
    const c = x / this.width + (1 - a) / 2;
    return { a, b: 1 - a - c, c };
  }

  place({ a, c }: TernaryCoordinates, x: Float64Array, y: Float64Array): void {
    const { span } = this;
    const { a: a0, c: c0 } = this.#min;
    for (let i = 0; i < x.length; i++) {
      [x[i], y[i]] = this.at((a[i]! - a0) / span, (c[i]! - c0) / span);
    }
  }

  inside(x: number, y: number): boolean {
    return this.tester.inside(x, y);
  }

  /** Container px → geometric px. */
  toGeometric(x: number, y: number): [number, number] {
    return [x - this.cx, this.cy - y];
  }

  /** Change the minimums (drags). Every listener is notified. */
  setView(min: Readonly<Abc>): void {
    this.#min = { ...min };
    this.#labelers = {};
    this.version++;
    this.#listeners.notify();
  }

  onChange(fn: () => void): () => void {
    return this.#listeners.add(fn);
  }

  /** The scale and options an axis' ticks are computed with: a horizontal or vertical axis. */
  #ticksOf(k: Component): [Scale, FullAxis] {
    const min = this.#min[k];
    const range: [number, number] = [min, min + this.span];
    const scale = createScale({
      type: 'linear',
      range: k === 'a' ? range : [range[1], range[0]],
      length: Math.max(1, this.width),
    });
    const axis = { ...this.axis(k), _id: k === 'b' ? 'x' : 'y', _locale: this.#locale };
    return [scale, axis as unknown as FullAxis];
  }

  /** The ticks of an axis, each with its fraction of the span. */
  ticks(k: Component): (Tick & { readonly at: number })[] {
    return computeTicks(...this.#ticksOf(k))
      .filter((t) => !t.minor && !t.noTick)
      .map((t) => ({ ...t, at: (t.l - this.#min[k]) / this.span }))
      .filter((t) => t.at > -1e-4 && t.at < 1 + 1e-4);
  }

  /** Hover text of a value on an axis (Plotly's `formatLabels`). */
  label(k: Component, v: number): string {
    if (!Number.isFinite(v)) return '';
    let labeler = this.#labelers[k];
    if (!labeler) {
      const format = createTickFormatter(...this.#ticksOf(k));
      this.#labelers[k] = labeler = (value) => format.label(value, true).text;
    }
    return labeler(v);
  }
}
