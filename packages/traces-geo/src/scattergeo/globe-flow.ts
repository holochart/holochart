/**
 * Flow particles on a 3D globe (backlog V3-C2, a Holochart extra): `line.flow` streams particles
 * with fading trails along every run of a `scattergeo` line (each part between gaps, from its
 * first point to its last), over the arcs `buildArcs` lifts above the surface. A flow map is one
 * trace of NaN-separated origin–destination pairs.
 *
 * ## Drawing
 *
 * Every particle and trail dot of a trace is one instance of one `Markers3D` (a single draw call),
 * parented under the globe like the line, so turning or zooming the globe moves nothing here, and
 * depth-tested against the globe's body: a particle passes behind the globe with its arc.
 * Particles move at a constant speed in degrees of arc: each run's polyline is measured once
 * (cumulative chord lengths, in globe radii), and a frame places each particle by a binary search
 * on its run and a linear step between two vertices — O(particles × log vertices) on the CPU, and
 * one upload of their positions and opacities. Particles fade in and out at the ends of their run.
 *
 * Phases follow the golden-ratio sequence per run, so particles are evenly spread for any count
 * and runs do not pulse in step.
 *
 * ## Time
 *
 * As sankey's `link.flow`: the clock runs while some particle is drawn, the canvas is on screen
 * (an `IntersectionObserver`) and motion is allowed (`prefers-reduced-motion`, or
 * `config.a11y.reducedMotion`); `line.flow.time` freezes it for exports and visual tests.
 */
import type { FullTrace } from '@mk7s/holochart-core';
import { presentedCanvas, type Markers3D, type RGBA, type Viewport } from '@mk7s/holochart-render';
import type { TracePlotContext } from '@mk7s/holochart-runtime';
import type { ScattergeoCalc } from './calc.ts';

/** The polylines a flow follows (`buildArcs`' layout). */
export interface FlowRuns {
  readonly x: Float32Array;
  readonly y: Float32Array;
  readonly z: Float32Array;
  /** The start vertex of every polyline after the first. */
  readonly starts: Uint32Array;
}

/** `line.flow`, defaulted. */
export interface FlowStyle {
  readonly count: number;
  /** Degrees of arc per second. */
  readonly speed: number;
  readonly size: number;
  readonly trail: number;
  readonly color: RGBA;
  readonly opacity: number;
  /** Frozen clock (s), or undefined to animate. */
  readonly time: number | undefined;
  readonly reducedMotion: 'auto' | boolean | undefined;
}

const GOLDEN = 0.6180339887498949;
const QUERY = '(prefers-reduced-motion: reduce)';
/** Seconds between two trail dots. */
const TRAIL_STEP = 0.018;

/** Measured runs: vertex ranges and cumulative lengths (globe radii). */
export interface MeasuredRuns {
  readonly begin: Uint32Array;
  readonly end: Uint32Array;
  /** Length along the run up to each vertex. */
  readonly along: Float64Array;
  readonly length: Float64Array;
}

export function measureRuns(runs: FlowRuns): MeasuredRuns {
  const n = runs.x.length;
  const count = n === 0 ? 0 : runs.starts.length + 1;
  const begin = new Uint32Array(count);
  const end = new Uint32Array(count);
  const length = new Float64Array(count);
  const along = new Float64Array(n);
  for (let r = 0; r < count; r++) {
    const b = r === 0 ? 0 : runs.starts[r - 1]!;
    const e = r === count - 1 ? n : runs.starts[r]!;
    begin[r] = b;
    end[r] = e;
    let total = 0;
    along[b] = 0;
    for (let i = b + 1; i < e; i++) {
      total += Math.hypot(
        runs.x[i]! - runs.x[i - 1]!,
        runs.y[i]! - runs.y[i - 1]!,
        runs.z[i]! - runs.z[i - 1]!,
      );
      along[i] = total;
    }
    length[r] = total;
  }
  return { begin, end, along, length };
}

/** The point `s` along run `r` (0 ≤ s ≤ its length) into `out` at `o`. */
export function pointAlong(
  runs: FlowRuns,
  m: MeasuredRuns,
  r: number,
  s: number,
  out: Float32Array[],
  o: number,
): void {
  let lo = m.begin[r]!;
  let hi = m.end[r]! - 1;
  if (hi <= lo) {
    out[0]![o] = runs.x[lo]!;
    out[1]![o] = runs.y[lo]!;
    out[2]![o] = runs.z[lo]!;
    return;
  }
  // The last vertex at or before `s`.
  while (hi - lo > 1) {
    const mid = (lo + hi) >>> 1;
    if (m.along[mid]! <= s) lo = mid;
    else hi = mid;
  }
  const span = m.along[hi]! - m.along[lo]!;
  const f = span > 0 ? Math.min(1, Math.max(0, (s - m.along[lo]!) / span)) : 0;
  out[0]![o] = runs.x[lo]! + (runs.x[hi]! - runs.x[lo]!) * f;
  out[1]![o] = runs.y[lo]! + (runs.y[hi]! - runs.y[lo]!) * f;
  out[2]![o] = runs.z[lo]! + (runs.z[hi]! - runs.z[lo]!) * f;
}

/** `line.flow` of a trace, or undefined when it is off. */
export function flowStyle(
  trace: FullTrace,
  reducedMotion: 'auto' | boolean | undefined,
  toColor: (v: unknown) => RGBA,
): FlowStyle | undefined {
  const flow = (trace['line'] as { flow?: Record<string, unknown> } | undefined)?.flow;
  if (!flow || typeof flow !== 'object') return undefined;
  const num = (v: unknown, d: number): number =>
    typeof v === 'number' && Number.isFinite(v) ? v : d;
  const count = Math.round(num(flow['count'], 3));
  if (count <= 0) return undefined;
  return {
    count,
    speed: num(flow['speed'], 30),
    size: num(flow['size'], 4),
    trail: Math.round(num(flow['trail'], 6)),
    color: toColor(flow['color']),
    opacity: num(flow['opacity'], 1),
    time:
      typeof flow['time'] === 'number' && Number.isFinite(flow['time']) ? flow['time'] : undefined,
    reducedMotion,
  };
}

/** What a frame needs, besides the clock. */
interface FlowModel {
  readonly runs: FlowRuns;
  readonly measured: MeasuredRuns;
  readonly style: FlowStyle;
  /** Particles × (1 + trail) instances. */
  readonly instances: number;
  readonly x: Float32Array;
  readonly y: Float32Array;
  readonly z: Float32Array;
  readonly alpha: Float32Array;
  readonly size: Float32Array;
}

export class GlobeFlow {
  #markers: Markers3D | undefined;
  #model: FlowModel | undefined;
  #invalidate: () => void = () => {};
  /** Clock: seconds counted until `#since` (a `performance.now()`, −1 while stopped). */
  #clock = 0;
  #since = -1;
  #frame = 0;
  #onScreen = true;
  #observer: IntersectionObserver | undefined;
  #query: MediaQueryList | undefined;
  #disposed = false;

  /**
   * Draw `style` along `runs` (`undefined`: remove). `create` makes the marker set the first
   * time (the 3D module is loaded by then); `attach` parents it under the globe once the runtime
   * has added it to the viewport.
   */
  sync(
    ctx: TracePlotContext<ScattergeoCalc>,
    viewport: Viewport,
    runs: FlowRuns | undefined,
    style: FlowStyle | undefined,
    create: () => Markers3D,
    attach: (markers: Markers3D) => void,
    renderOrder: number,
  ): void {
    this.#invalidate = () => ctx.invalidate();
    if (!runs || !style || runs.x.length < 2) {
      this.clear(ctx);
      return;
    }
    const measured = this.#model?.runs === runs ? this.#model.measured : measureRuns(runs);
    const particles = measured.length.length * style.count;
    const instances = particles * (1 + Math.max(0, style.trail));
    const same = this.#model && this.#model.instances === instances;
    const old = this.#model;
    this.#model = {
      runs,
      measured,
      style,
      instances,
      x: same ? old!.x : new Float32Array(instances),
      y: same ? old!.y : new Float32Array(instances),
      z: same ? old!.z : new Float32Array(instances),
      alpha: same ? old!.alpha : new Float32Array(instances),
      size: same ? old!.size : new Float32Array(instances),
    };
    if (!this.#markers) {
      this.#markers = create();
      ctx.add(this.#markers, viewport);
      attach(this.#markers);
      this.#markers.object.onBeforeRender = (renderer) => {
        this.#observe(presentedCanvas(renderer as unknown as { domElement: HTMLCanvasElement }));
      };
      try {
        this.#query = globalThis.matchMedia?.(QUERY);
        this.#query?.addEventListener?.('change', this.#sync);
      } catch {
        this.#query = undefined;
      }
    }
    this.#markers.object.renderOrder = renderOrder;
    this.#place();
    this.#markers.update({ color: style.color, lineWidth: 0, symbol: 'circle' });
    this.#sync();
  }

  /** Seconds into the animation now. */
  time(now = performance.now()): number {
    const frozen = this.#model?.style.time;
    if (frozen !== undefined) return frozen;
    return this.#since >= 0 ? this.#clock + (now - this.#since) / 1000 : this.#clock;
  }

  /** Place every particle and trail dot for the current time, and upload. */
  #place(): void {
    const model = this.#model;
    const markers = this.#markers;
    if (!model || !markers) return;
    const { runs, measured, style } = model;
    const t = this.time();
    const speed = (style.speed * Math.PI) / 180;
    const out = [model.x, model.y, model.z];
    const per = 1 + Math.max(0, style.trail);
    let i = 0;
    for (let r = 0; r < measured.length.length; r++) {
      const len = measured.length[r]!;
      // Fade over the particle's own length, about its size on a 300 px globe.
      const fade = Math.max(len * 0.08, 1e-6);
      for (let p = 0; p < style.count; p++) {
        const phase = (p / style.count + r * GOLDEN) % 1;
        for (let k = 0; k < per; k++, i++) {
          const tk = t - k * TRAIL_STEP;
          const u = len > 0 ? (((phase + (tk * speed) / len) % 1) + 1) % 1 : 0;
          const s = u * len;
          pointAlong(runs, measured, r, s, out, i);
          const edge = Math.min(1, s / fade, (len - s) / fade);
          const tail = 1 - k / per;
          model.alpha[i] = style.opacity * Math.max(0, edge) * tail * tail;
          model.size[i] = style.size * (k === 0 ? 1 : 0.55 + 0.45 * tail);
        }
      }
    }
    markers.update({ x: model.x, y: model.y, z: model.z, opacity: model.alpha, size: model.size });
  }

  #observe(canvas: HTMLCanvasElement): void {
    if (this.#observer || this.#disposed || typeof IntersectionObserver !== 'function') return;
    this.#observer = new IntersectionObserver((entries) => {
      const last = entries[entries.length - 1];
      if (!last) return;
      this.#onScreen = last.isIntersecting;
      this.#sync();
    });
    try {
      this.#observer.observe(canvas);
    } catch {
      // Not an element (an `OffscreenCanvas`): taken as on screen.
    }
  }

  /** Start or stop the clock as the conditions for motion change. */
  readonly #sync = (): void => {
    const style = this.#model?.style;
    const setting = style?.reducedMotion;
    const reduced = typeof setting === 'boolean' ? setting : this.#query?.matches === true;
    const run =
      !this.#disposed &&
      !!style &&
      style.time === undefined &&
      style.speed > 0 &&
      this.#onScreen &&
      !reduced &&
      typeof requestAnimationFrame === 'function';
    if (run === this.#since >= 0) return;
    const now = performance.now();
    if (run) {
      this.#since = now;
      this.#frame = requestAnimationFrame(this.#tick);
    } else {
      this.#clock = this.time(now);
      this.#since = -1;
      if (this.#frame) cancelAnimationFrame(this.#frame);
      this.#frame = 0;
    }
  };

  readonly #tick = (): void => {
    this.#frame = 0;
    if (this.#since < 0) return;
    this.#place();
    this.#invalidate();
    this.#frame = requestAnimationFrame(this.#tick);
  };

  clear(ctx: TracePlotContext<ScattergeoCalc>): void {
    if (this.#frame) cancelAnimationFrame(this.#frame);
    this.#frame = 0;
    this.#clock = this.time();
    this.#since = -1;
    if (this.#markers) ctx.remove(this.#markers);
    this.#markers = undefined;
    this.#model = undefined;
    this.#observer?.disconnect();
    this.#observer = undefined;
    this.#query?.removeEventListener?.('change', this.#sync);
    this.#query = undefined;
  }

  dispose(ctx: TracePlotContext<ScattergeoCalc>): void {
    this.clear(ctx);
    this.#disposed = true;
  }
}
