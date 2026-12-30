/**
 * One Smith chart as laid out for drawing (CHART-11): the (real, imaginary) → px mapping shared by the
 * traces, the axes and the interactions, following plotly.js `plots/smith/helpers.js`.
 *
 * A normalized impedance `z` is drawn at its reflection coefficient, `(z - 1) / (z + 1)`, in a
 * circle of radius 1 as large as its domain allows. In geometric px (y up) the origin is the
 * center, where `z = 1`. Impedances with a negative real part fall outside the circle.
 */
import {
  createScale,
  createTickFormatter,
  isArrayLike,
  type FullAxis,
  type FullLayout,
} from '@mk7s/holochart-core';
import type { ViewportRect } from '@mk7s/holochart-render';
import { regionTester, TAU, type PolarRegion, type RegionTester } from '../polar/geometry.ts';
import type { PlanarSubplot } from '../polar/planar.ts';
import { domainRect } from '../polar/subplot.ts';

type Container = Record<string, unknown>;

/** The points of a trace: the parts of each impedance. */
export interface SmithCoordinates {
  readonly real: Float64Array;
  readonly imag: Float64Array;
  readonly length: number;
}

/** The two axes of a Smith chart, by the data they are for. */
export const AXES = { real: 'realaxis', imag: 'imaginaryaxis' } as const;
export type Part = keyof typeof AXES;

/** The reflection coefficient of `real + i·imag`; an infinite impedance is at the right end. */
export function reflection(real: number, imag: number): [number, number] {
  if (Math.abs(real) === Infinity || Math.abs(imag) === Infinity) return [1, 0];
  const d = (real + 1) ** 2 + imag ** 2;
  return [(real ** 2 + imag ** 2 - 1) / d, (2 * imag) / d];
}

/** A Smith chart laid out (see the module comment). @experimental */
export class SmithSubplot implements PlanarSubplot<SmithCoordinates> {
  readonly id: string;
  readonly cx: number;
  readonly cy: number;
  readonly radius: number;
  /** The circle's box, container px. */
  readonly box: ViewportRect;
  readonly region: PolarRegion;
  readonly tester: RegionTester;
  /** The view never changes: Smith charts have no zoom. */
  readonly version = 0;
  readonly #layout: Container;
  readonly #locale: FullLayout['_locale'];

  constructor(fullLayout: FullLayout, id: string, plotArea: Readonly<ViewportRect>) {
    this.id = id;
    this.#layout = (fullLayout[id] ?? {}) as Container;
    this.#locale = fullLayout._locale;
    const rect = domainRect(this.#layout, plotArea);
    const radius = Math.max(0, Math.min(rect.width, rect.height) / 2);
    this.radius = radius;
    this.cx = rect.x + rect.width / 2;
    this.cy = rect.y + rect.height / 2;
    this.box = {
      x: this.cx - radius,
      y: this.cy - radius,
      width: 2 * radius,
      height: 2 * radius,
    };
    this.region = { r0: 0, r1: radius, sector: [0, TAU], vangles: null };
    this.tester = regionTester(this.region);
  }

  /** The defaulted container of an axis. */
  axis(part: Part): Container {
    return (this.#layout[AXES[part]] ?? {}) as Container;
  }

  /** Geometric px of an impedance. */
  at(real: number, imag: number): [number, number] {
    const [x, y] = reflection(real, imag);
    return [x * this.radius, y * this.radius];
  }

  /** The impedance at a point in geometric px. */
  impedance(x: number, y: number): { real: number; imag: number } {
    const u = x / this.radius;
    const v = y / this.radius;
    const d = (1 - u) ** 2 + v ** 2;
    return { real: (1 - u ** 2 - v ** 2) / d, imag: (2 * v) / d };
  }

  place({ real, imag }: SmithCoordinates, x: Float64Array, y: Float64Array): void {
    for (let i = 0; i < x.length; i++) [x[i], y[i]] = this.at(real[i]!, imag[i]!);
  }

  inside(x: number, y: number): boolean {
    return this.tester.inside(x, y);
  }

  onChange(): () => void {
    return () => undefined;
  }

  /** What formats the values of an axis, for its ticks or for hover labels. */
  #formatter(part: Part, forTicks: boolean): (v: number) => string {
    const axis = { ...this.axis(part), type: 'linear', _id: 'x', _locale: this.#locale };
    if (forTicks) delete (axis as Container)['hoverformat'];
    const scale = createScale({ type: 'linear', range: [0, 1], length: 1 });
    const format = createTickFormatter(scale, axis as unknown as FullAxis);
    return (v) => (Number.isFinite(v) ? format.label(v, true).text : '');
  }

  /** The labeled values of an axis: none below 0 on the real one, whose arcs would be outside. */
  ticks(part: Part): { readonly v: number; readonly text: string }[] {
    const values = this.axis(part)['tickvals'];
    if (!isArrayLike(values)) return [];
    const text = this.#formatter(part, true);
    return Array.from(values, Number)
      .filter((v) => Number.isFinite(v) && (part === 'imag' || v >= 0))
      .map((v) => ({ v, text: text(v) }));
  }

  /** Hover text of a value on an axis (Plotly's `formatLabels`). */
  label(part: Part, v: number): string {
    return this.#formatter(part, false)(v);
  }
}
