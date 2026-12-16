/**
 * In-page side of the comparison benchmark (`cli.ts`). Served as a classic script with its types
 * stripped, before the library's own scripts, so it can see every WebGL context a library
 * creates. Installs `window.__compare`:
 *
 * - `mount(request)` generates the scenario's data (seeded, the same for every library), builds
 *   the chart with the library, and times the first draw.
 * - `startFrames()` / `stopFrames()` record animation-frame intervals while the Node side drives
 *   real mouse input (Playwright), so every library is moved by the same events a user makes.
 * - `settle()` waits after the last input until 500 ms pass with no long frame.
 * - `stream(ms)` appends points every animation frame and times the library's append call.
 * - `scroll(ms)` scrolls the page from top to bottom at a constant speed (dashboards).
 *
 * Holochart and plotly.js receive the same figure object: Holochart reads Plotly's format. The
 * d3 charts are written the way their docs and gallery write them; see `scenarios.ts`.
 */
import type {
  ChartSpec,
  FrameStats,
  LibraryId,
  MountRequest,
  MountResult,
  Stats,
  StreamResult,
} from './types.ts';
import type { Chart } from '../../../../packages/runtime/src/chart.ts';

type Fig = {
  data: Record<string, unknown>[];
  layout: Record<string, unknown>;
  config: object;
  datasets?: object;
};
type PlotFn = (
  el: HTMLElement,
  data: unknown,
  layout?: unknown,
  config?: unknown,
) => Promise<unknown>;
type ExtendFn = (el: HTMLElement, update: unknown, indices: number[], max?: number) => unknown;

/** The parts of `window.Holochart` and `window.Plotly` used here: the same names in both. */
interface PlotlyLike {
  newPlot: PlotFn;
  extendTraces: ExtendFn;
}

/** d3 is used through a loose handle: its types are not a dependency of the repository. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type D3 = any;

interface CompareApi {
  mount(request: MountRequest): Promise<MountResult>;
  hoverProbes(): [number, number][];
  startFrames(): void;
  stopFrames(): FrameStats;
  settle(): Promise<number>;
  stream(durationMs: number): Promise<StreamResult>;
  scroll(durationMs: number): Promise<FrameStats>;
}

declare global {
  interface Window {
    __compare?: CompareApi;
    Holochart?: PlotlyLike & { getChart(el: HTMLElement): Chart | undefined };
    Plotly?: PlotlyLike;
    d3?: D3;
    gc?: () => void;
  }
}

(() => {
  // --- WebGL contexts the libraries create -------------------------------------------------

  const glContexts: (WebGLRenderingContext | WebGL2RenderingContext)[] = [];
  let contextsLost = 0;
  const originalGetContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (
    this: HTMLCanvasElement,
    type: string,
    options?: unknown,
  ) {
    const ctx = (originalGetContext as (t: string, o?: unknown) => RenderingContext | null).call(
      this,
      type,
      options,
    );
    if (
      ctx &&
      (type === 'webgl' || type === 'webgl2' || type === 'experimental-webgl') &&
      !glContexts.includes(ctx as WebGLRenderingContext)
    ) {
      glContexts.push(ctx as WebGLRenderingContext);
    }
    return ctx;
  } as typeof HTMLCanvasElement.prototype.getContext;
  document.addEventListener('webglcontextlost', () => contextsLost++, true);

  // --- Input timestamps (capture phase: before any library handler) ------------------------

  let lastInput = 0;
  for (const type of ['pointermove', 'pointerup', 'mouseup', 'wheel']) {
    window.addEventListener(type, () => (lastInput = performance.now()), {
      capture: true,
      passive: true,
    });
  }

  const nextFrame = (): Promise<number> => new Promise((resolve) => requestAnimationFrame(resolve));

  function stats(values: readonly number[]): Stats {
    if (values.length === 0) return { mean: NaN, p50: NaN, p95: NaN, max: NaN };
    const sorted = [...values].sort((a, b) => a - b);
    const at = (q: number): number =>
      sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] as number;
    const sum = sorted.reduce((a, b) => a + b, 0);
    return { mean: sum / sorted.length, p50: at(0.5), p95: at(0.95), max: sorted.at(-1) as number };
  }

  function frameStats(times: readonly number[]): FrameStats {
    const intervals: number[] = [];
    for (let i = 1; i < times.length; i++)
      intervals.push((times[i] as number) - (times[i - 1] as number));
    const duration = intervals.reduce((a, b) => a + b, 0);
    return {
      frames: intervals.length,
      durationMs: duration,
      fps: duration > 0 ? (intervals.length * 1000) / duration : 0,
      frameMs: stats(intervals),
      longFrames: intervals.filter((ms) => ms > 50).length,
    };
  }

  function heapMB(): number | null {
    window.gc?.();
    const memory = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
    return memory ? memory.usedJSHeapSize / 1e6 : null;
  }

  function finishGL(): void {
    for (const gl of glContexts) if (!gl.isContextLost()) gl.finish();
  }

  // --- Seeded data -------------------------------------------------------------------------

  function random(seed: number): () => number {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function gaussian(rand: () => number): () => number {
    return () => {
      const u = 1 - rand();
      const v = rand();
      return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    };
  }

  interface Points {
    x: Float64Array;
    y: Float64Array;
    z: Float64Array;
    c: Float64Array;
  }

  /** Eight Gaussian clusters; `c` is the cluster plus noise, for a colour scale. */
  function clusters(n: number, dims: 2 | 3, seed = 1): Points {
    const rand = random(seed);
    const norm = gaussian(rand);
    const centres = Array.from({ length: 8 }, () => [rand() * 10, rand() * 10, rand() * 10]);
    const x = new Float64Array(n);
    const y = new Float64Array(n);
    const z = new Float64Array(dims === 3 ? n : 0);
    const c = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const k = i % 8;
      const centre = centres[k] as number[];
      x[i] = (centre[0] as number) + norm();
      y[i] = (centre[1] as number) + norm();
      if (dims === 3) z[i] = (centre[2] as number) + norm();
      c[i] = k + rand();
    }
    return { x, y, z, c };
  }

  function walk(n: number, seed = 2): { x: Float64Array; y: Float64Array } {
    const norm = gaussian(random(seed));
    const x = new Float64Array(n);
    const y = new Float64Array(n);
    let v = 0;
    for (let i = 0; i < n; i++) {
      v += norm();
      x[i] = i;
      y[i] = v;
    }
    return { x, y };
  }

  /** Ordered by X, as a column store could return it. No unused per-point color column. */
  function sortedPoints(n: number): Points {
    const rand = random(11);
    const x = new Float64Array(n);
    const y = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const t = i / n;
      x[i] = t;
      y[i] = 0.35 * Math.sin(8 * Math.PI * t) + (rand() - 0.5) * 0.18;
    }
    return { x, y, z: new Float64Array(0), c: new Float64Array(0) };
  }

  /** A smooth field with noise, row-major. */
  function grid(columns: number, rows: number, seed = 3): Float64Array {
    const rand = random(seed);
    const z = new Float64Array(columns * rows);
    for (let r = 0; r < rows; r++) {
      for (let col = 0; col < columns; col++) {
        const u = (col / columns) * 6;
        const v = (r / rows) * 6;
        z[r * columns + col] = Math.sin(u) * Math.cos(v) + 0.2 * Math.sin(3 * u + v) + 0.1 * rand();
      }
    }
    return z;
  }

  function rowsOf(z: Float64Array, columns: number, rows: number): number[][] {
    return Array.from({ length: rows }, (_, r) =>
      Array.from(z.subarray(r * columns, (r + 1) * columns)),
    );
  }

  function ohlc(n: number, seed = 4) {
    const rand = random(seed);
    const norm = gaussian(rand);
    const x = new Float64Array(n);
    const open = new Float64Array(n);
    const high = new Float64Array(n);
    const low = new Float64Array(n);
    const close = new Float64Array(n);
    let price = 100;
    for (let i = 0; i < n; i++) {
      const o = price;
      const cl = Math.max(1, o + norm());
      x[i] = i;
      open[i] = o;
      close[i] = cl;
      high[i] = Math.max(o, cl) + rand();
      low[i] = Math.min(o, cl) - rand();
      price = cl;
    }
    return { x, open, high, low, close };
  }

  // --- Plotly-format figures (Holochart and plotly.js) ------------------------------------

  const MARGIN = { l: 50, r: 20, t: 20, b: 40 };
  const CONFIG = { scrollZoom: true, displayModeBar: false, responsive: false };

  function layout2D(width: number, height: number, extra: Record<string, unknown> = {}) {
    return { width, height, margin: MARGIN, showlegend: false, dragmode: 'pan', ...extra };
  }

  function layout3D(width: number, height: number) {
    return { width, height, margin: { l: 0, r: 0, t: 0, b: 0 }, showlegend: false };
  }

  /** The figure of `chart` for Holochart or plotly.js; `gl` picks Plotly's WebGL trace type. */
  function figure(
    chart: ChartSpec,
    data: GeneratedData,
    width: number,
    height: number,
    gl: boolean,
  ): Fig {
    const scatterType = gl ? 'scattergl' : 'scatter';
    switch (chart.kind) {
      case 'scatter':
      case 'dashboard': {
        const p = data.points as Points;
        const paged = chart.kind === 'scatter' && chart.paged;
        return {
          data: [
            {
              type: scatterType,
              mode: 'markers',
              ...(paged ? { dataset: 'points', x: '@x', y: '@y' } : { x: p.x, y: p.y }),
              marker: {
                size: 3,
                color: paged ? '#2a6fdb' : p.c,
                colorscale: 'Viridis',
                ...(chart.kind === 'scatter' && chart.aggregate ? { aggregate: 'auto' } : {}),
              },
            },
          ],
          layout: layout2D(width, height),
          config: CONFIG,
          ...(paged ? { datasets: { points: { x: p.x, y: p.y } } } : {}),
        };
      }
      case 'line':
      case 'stream': {
        const w = data.walk as { x: Float64Array; y: Float64Array };
        return {
          data: [
            {
              type: scatterType,
              mode: 'lines',
              x: Array.from(w.x),
              y: Array.from(w.y),
              line: { width: 1 },
            },
          ],
          layout: layout2D(width, height),
          config: CONFIG,
        };
      }
      case 'heatmap':
        return {
          data: [{ type: 'heatmap', z: data.rows, colorscale: 'Viridis', showscale: false }],
          layout: layout2D(width, height),
          config: CONFIG,
        };
      case 'candlestick':
        return {
          data: [{ type: 'candlestick', ...(data.ohlc as object) }],
          // At 50,000 bars a candle is narrower than a screen pixel. Both libraries select by X.
          layout: layout2D(width, height, {
            hovermode: 'x',
            xaxis: { rangeslider: { visible: false } },
          }),
          config: CONFIG,
        };
      case 'scatter3d': {
        const p = data.points as Points;
        return {
          data: [
            {
              type: 'scatter3d',
              mode: 'markers',
              x: p.x,
              y: p.y,
              z: p.z,
              marker: { size: 2, color: p.c, colorscale: 'Viridis' },
            },
          ],
          layout: layout3D(width, height),
          config: CONFIG,
        };
      }
      case 'surface':
        return {
          data: [{ type: 'surface', z: data.rows, colorscale: 'Viridis', showscale: false }],
          layout: layout3D(width, height),
          config: CONFIG,
        };
    }
  }

  interface GeneratedData {
    points?: Points;
    walk?: { x: Float64Array; y: Float64Array };
    flat?: Float64Array;
    rows?: number[][];
    ohlc?: ReturnType<typeof ohlc>;
  }

  function generate(chart: ChartSpec): GeneratedData {
    switch (chart.kind) {
      case 'scatter':
        return { points: chart.paged ? sortedPoints(chart.points) : clusters(chart.points, 2) };
      case 'dashboard':
        return { points: clusters(chart.points, 2) };
      case 'line':
        return { walk: walk(chart.points) };
      case 'stream':
        return { walk: walk(chart.window) };
      case 'heatmap': {
        const flat = grid(chart.columns, chart.rows);
        return { flat, rows: rowsOf(flat, chart.columns, chart.rows) };
      }
      case 'candlestick':
        return { ohlc: ohlc(chart.bars) };
      case 'scatter3d':
        return { points: clusters(chart.points, 3) };
      case 'surface': {
        const flat = grid(chart.size, chart.size);
        return { flat, rows: rowsOf(flat, chart.size, chart.size) };
      }
    }
  }

  // --- d3 charts ---------------------------------------------------------------------------

  /** What a d3 fixture exposes to the stream and hover measurements. */
  interface D3Chart {
    append?(xs: Float64Array, ys: Float64Array): void;
    hoverProbes?(): [number, number][];
  }

  const VIRIDIS_BINS = 16;

  /** Up to twelve evenly spaced rows, without requiring a particular screen-space distribution. */
  function samplePoints(
    xs: ArrayLike<number>,
    yAt: (sample: number) => number,
  ): [number, number][] {
    const count = Math.min(12, xs.length);
    return Array.from({ length: count }, (_, i) => {
      const sample = Math.floor(((i + 0.5) * xs.length) / count);
      return [xs[sample]!, yAt(sample)];
    });
  }

  /** Index scatter points in unzoomed plot pixels. A zoom therefore reuses the same index. */
  function scatterGrid(
    size: number,
    width: number,
    height: number,
    pointX: (index: number) => number,
    pointY: (index: number) => number,
  ): (px: number, py: number, radius: number) => number | undefined {
    const tile = 8;
    const cols = Math.ceil(width / tile);
    const rows = Math.ceil(height / tile);
    const head = new Uint32Array(cols * rows);
    const next = new Uint32Array(size);
    const colAt = (px: number) => Math.max(0, Math.min(cols - 1, Math.floor(px / tile)));
    const rowAt = (py: number) => Math.max(0, Math.min(rows - 1, Math.floor(py / tile)));
    for (let i = 0; i < size; i++) {
      const cell = rowAt(pointY(i)) * cols + colAt(pointX(i));
      next[i] = head[cell]!;
      head[cell] = i + 1;
    }
    return (px, py, radius) => {
      let hit: number | undefined;
      let best = radius * radius;
      const lastCol = colAt(px + radius);
      const lastRow = rowAt(py + radius);
      for (let row = rowAt(py - radius); row <= lastRow; row++) {
        for (let col = colAt(px - radius); col <= lastCol; col++) {
          for (let entry = head[row * cols + col]!; entry; entry = next[entry - 1]!) {
            const i = entry - 1;
            const dx = px - pointX(i);
            const dy = py - pointY(i);
            const distance = dx * dx + dy * dy;
            if (distance <= best) {
              hit = i;
              best = distance;
            }
          }
        }
      }
      return hit;
    };
  }

  function d3Chart(
    el: HTMLElement,
    variant: 'svg' | 'canvas',
    chart: ChartSpec,
    data: GeneratedData,
    width: number,
    height: number,
  ): D3Chart {
    const d3 = window.d3 as D3;
    if (!d3) throw new Error('d3 did not load.');
    const innerW = width - MARGIN.l - MARGIN.r;
    const innerH = height - MARGIN.t - MARGIN.b;
    el.style.position = 'relative';

    const svg = d3
      .select(el)
      .append('svg')
      .attr('width', width)
      .attr('height', height)
      .style('position', 'absolute')
      .style('left', 0)
      .style('top', 0);
    const gx = svg.append('g').attr('transform', `translate(${MARGIN.l},${MARGIN.t + innerH})`);
    const gy = svg.append('g').attr('transform', `translate(${MARGIN.l},${MARGIN.t})`);

    let xs: ArrayLike<number>;
    let ys: ArrayLike<number>;
    if (chart.kind === 'heatmap') {
      xs = Float64Array.of(0, chart.columns);
      ys = Float64Array.of(0, chart.rows);
    } else if (data.points) {
      xs = data.points.x;
      ys = data.points.y;
    } else {
      xs = (data.walk as { x: Float64Array }).x;
      ys = (data.walk as { y: Float64Array }).y;
    }
    const x = d3.scaleLinear().domain(d3.extent(xs)).nice().range([0, innerW]);
    const y = d3.scaleLinear().domain(d3.extent(ys)).nice().range([innerH, 0]);
    const xAxis = d3.axisBottom(x);
    const yAxis = d3.axisLeft(y);
    gx.call(xAxis);
    gy.call(yAxis);

    const color = d3.scaleSequential(d3.interpolateViridis);
    const zoom = d3.zoom().scaleExtent([0.05, 5000]);
    let transform = d3.zoomIdentity;

    function plotSurface(): D3 {
      return svg
        .append('rect')
        .attr('x', MARGIN.l)
        .attr('y', MARGIN.t)
        .attr('width', innerW)
        .attr('height', innerH)
        .style('fill', 'none')
        .style('pointer-events', 'all');
    }

    function addHover(surface: SVGRectElement): D3Chart {
      const pointX = (i: number): number => x(xs[i]);
      const pointY = (i: number): number => y(ys[i]);
      let nearestScatter: ReturnType<typeof scatterGrid> | undefined;
      const lineHit = (px: number, py: number, radius: number): number | undefined => {
        const first: number = d3.bisectLeft(xs, x.invert(px - radius));
        const end: number = d3.bisectRight(xs, x.invert(px + radius));
        let hit: number | undefined;
        let best = radius * radius;
        for (let i = first; i < end; i++) {
          const distance = (px - pointX(i)) ** 2 + (py - pointY(i)) ** 2;
          if (distance <= best) {
            hit = i;
            best = distance;
          }
        }
        return hit;
      };
      surface.addEventListener('pointermove', (event) => {
        if (event.buttons !== 0) return;
        const [sx, sy] = d3.pointer(event, svg.node()) as [number, number];
        const [px, py] = transform.invert([sx - MARGIN.l, sy - MARGIN.t]) as [number, number];
        const radius = 5 / transform.k;
        let hit: number | undefined;
        if (chart.kind === 'heatmap') {
          const col = Math.floor(x.invert(px));
          const row = Math.floor(y.invert(py));
          if (col >= 0 && col < chart.columns && row >= 0 && row < chart.rows) {
            hit = row * chart.columns + col;
          }
        } else if (chart.kind === 'scatter') {
          nearestScatter ??= scatterGrid(xs.length, innerW, innerH, pointX, pointY);
          hit = nearestScatter(px, py, radius);
        } else if (chart.kind === 'line' || chart.kind === 'stream') {
          hit = lineHit(px, py, radius);
        }
        if (hit !== undefined) el.dispatchEvent(new CustomEvent('d3-hover', { detail: hit }));
      });
      return {
        hoverProbes() {
          const { left, top } = el.getBoundingClientRect();
          const points: [number, number][] =
            chart.kind === 'heatmap'
              ? Array.from({ length: 12 }, (_, i) => [
                  Math.floor(chart.columns * (0.35 + i * 0.025)) + 0.5,
                  Math.floor(chart.rows * (i % 2 === 0 ? 0.45 : 0.55)) + 0.5,
                ])
              : samplePoints(xs, (i) => ys[i]!);
          return points.map(([dataX, dataY]) => [
            left + MARGIN.l + transform.applyX(x(dataX)),
            top + MARGIN.t + transform.applyY(y(dataY)),
          ]);
        },
      };
    }

    if (variant === 'svg') {
      svg
        .append('defs')
        .append('clipPath')
        .attr('id', 'clip')
        .append('rect')
        .attr('width', innerW)
        .attr('height', innerH);
      const clipped = svg
        .append('g')
        .attr('clip-path', 'url(#clip)')
        .attr('transform', `translate(${MARGIN.l},${MARGIN.t})`);
      const plot = clipped.append('g');
      // The zoom surface covers the plot area, behind nothing: marks get no pointer events.
      const surface = plotSurface();

      if (data.points) {
        const p = data.points;
        color.domain(d3.extent(p.c));
        const index = d3.range(p.x.length);
        plot
          .selectAll('circle')
          .data(index)
          .join('circle')
          .attr('cx', (i: number) => x(p.x[i]))
          .attr('cy', (i: number) => y(p.y[i]))
          .attr('r', 1.5)
          .attr('fill', (i: number) => color(p.c[i]));
      } else {
        const w = data.walk as { x: Float64Array; y: Float64Array };
        const line = d3
          .line()
          .x((i: number) => x(w.x[i]))
          .y((i: number) => y(w.y[i]));
        const path = plot
          .append('path')
          .attr('fill', 'none')
          .attr('stroke', 'steelblue')
          .attr('stroke-width', 1)
          .attr('vector-effect', 'non-scaling-stroke')
          .attr('d', line(d3.range(w.x.length)));
        if (chart.kind === 'stream') {
          const wx = Array.from(w.x);
          const wy = Array.from(w.y);
          return {
            ...addHover(surface.node()),
            append(nx, ny) {
              wx.push(...nx);
              wy.push(...ny);
              wx.splice(0, nx.length);
              wy.splice(0, ny.length);
              xs = wx;
              ys = wy;
              x.domain([wx[0], wx.at(-1)]);
              y.domain(d3.extent(wy)).nice();
              line.x((i: number) => x(wx[i])).y((i: number) => y(wy[i]));
              path.attr('d', line(d3.range(wx.length)));
              gx.call(xAxis);
              gy.call(yAxis);
            },
          };
        }
      }
      zoom.on('zoom', (event: { transform: D3 }) => {
        transform = event.transform;
        plot.attr('transform', transform);
        gx.call(xAxis.scale(transform.rescaleX(x)));
        gy.call(yAxis.scale(transform.rescaleY(y)));
      });
      surface.call(zoom);
      return addHover(surface.node());
    }

    // Canvas 2D: marks on a canvas under the axes, redrawn once per frame while zooming.
    const canvas = document.createElement('canvas');
    canvas.width = innerW;
    canvas.height = innerH;
    Object.assign(canvas.style, {
      position: 'absolute',
      left: `${MARGIN.l}px`,
      top: `${MARGIN.t}px`,
    });
    el.insertBefore(canvas, el.firstChild);
    const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
    let draw: () => void;

    if (chart.kind === 'heatmap') {
      const flat = data.flat as Float64Array;
      const [lo, hi] = d3.extent(flat) as [number, number];
      const image = new ImageData(chart.columns, chart.rows);
      for (let i = 0; i < flat.length; i++) {
        const rgb = d3.rgb(d3.interpolateViridis(((flat[i] as number) - lo) / (hi - lo)));
        const row = chart.rows - 1 - Math.floor(i / chart.columns);
        const o = (row * chart.columns + (i % chart.columns)) * 4;
        image.data[o] = rgb.r;
        image.data[o + 1] = rgb.g;
        image.data[o + 2] = rgb.b;
        image.data[o + 3] = 255;
      }
      const offscreen = document.createElement('canvas');
      offscreen.width = chart.columns;
      offscreen.height = chart.rows;
      (offscreen.getContext('2d') as CanvasRenderingContext2D).putImageData(image, 0, 0);
      draw = () => {
        const zx = transform.rescaleX(x);
        const zy = transform.rescaleY(y);
        ctx.clearRect(0, 0, innerW, innerH);
        ctx.imageSmoothingEnabled = false;
        const left = zx(0);
        const top = zy(chart.rows);
        ctx.drawImage(offscreen, left, top, zx(chart.columns) - left, zy(0) - top);
      };
    } else if (data.points) {
      const p = data.points;
      const [lo, hi] = d3.extent(p.c) as [number, number];
      // Points grouped by colour bin: one fillStyle change per bin, not per point.
      const bins: number[][] = Array.from({ length: VIRIDIS_BINS }, () => []);
      for (let i = 0; i < p.c.length; i++) {
        const b = Math.min(
          VIRIDIS_BINS - 1,
          Math.floor((((p.c[i] as number) - lo) / (hi - lo)) * VIRIDIS_BINS),
        );
        (bins[b] as number[]).push(i);
      }
      const binIndex = bins.map((b) => Uint32Array.from(b));
      const binColor = bins.map((_, b) => d3.interpolateViridis((b + 0.5) / VIRIDIS_BINS));
      draw = () => {
        const [dx0, dx1] = transform.rescaleX(x).domain() as [number, number];
        const [dy0, dy1] = transform.rescaleY(y).domain() as [number, number];
        const kx = innerW / (dx1 - dx0);
        const ky = innerH / (dy1 - dy0);
        ctx.clearRect(0, 0, innerW, innerH);
        for (let b = 0; b < VIRIDIS_BINS; b++) {
          ctx.fillStyle = binColor[b];
          const idx = binIndex[b] as Uint32Array;
          for (let j = 0; j < idx.length; j++) {
            const i = idx[j] as number;
            const px = ((p.x[i] as number) - dx0) * kx;
            const py = innerH - ((p.y[i] as number) - dy0) * ky;
            if (px < -2 || py < -2 || px > innerW + 2 || py > innerH + 2) continue;
            ctx.fillRect(px - 1.5, py - 1.5, 3, 3);
          }
        }
      };
    } else {
      const w = data.walk as { x: Float64Array; y: Float64Array };
      let wx: Float64Array = w.x;
      let wy: Float64Array = w.y;
      draw = () => {
        const [dx0, dx1] = transform.rescaleX(x).domain() as [number, number];
        const [dy0, dy1] = transform.rescaleY(y).domain() as [number, number];
        const kx = innerW / (dx1 - dx0);
        const ky = innerH / (dy1 - dy0);
        ctx.clearRect(0, 0, innerW, innerH);
        ctx.strokeStyle = 'steelblue';
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let i = 0; i < wx.length; i++) {
          const px = ((wx[i] as number) - dx0) * kx;
          const py = innerH - ((wy[i] as number) - dy0) * ky;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
      };
      if (chart.kind === 'stream') {
        draw();
        return {
          ...addHover(plotSurface().node()),
          append(nx, ny) {
            const n = nx.length;
            const next = new Float64Array(wx.length);
            next.set(wx.subarray(n));
            next.set(nx, wx.length - n);
            const nextY = new Float64Array(wy.length);
            nextY.set(wy.subarray(n));
            nextY.set(ny, wy.length - n);
            wx = next;
            wy = nextY;
            xs = wx;
            ys = wy;
            x.domain([wx[0], wx.at(-1)]);
            y.domain(d3.extent(wy)).nice();
            gx.call(xAxis);
            gy.call(yAxis);
            draw();
          },
        };
      }
    }

    let scheduled = false;
    const surface = plotSurface();
    zoom.on('zoom', (event: { transform: D3 }) => {
      transform = event.transform;
      gx.call(xAxis.scale(transform.rescaleX(x)));
      gy.call(yAxis.scale(transform.rescaleY(y)));
      if (scheduled) return;
      scheduled = true;
      requestAnimationFrame(() => {
        scheduled = false;
        draw();
      });
    });
    surface.call(zoom);
    draw();
    return addHover(surface.node());
  }

  // --- Mount and measure -------------------------------------------------------------------

  let current: {
    library: LibraryId;
    el: HTMLElement;
    chart: ChartSpec;
    d3?: D3Chart;
    walk?: GeneratedData['walk'];
    hoverData?: [number, number][];
  } | null = null;

  function container(width: number, height: number): HTMLElement {
    const el = document.createElement('div');
    el.style.width = `${width}px`;
    el.style.height = `${height}px`;
    el.style.display = 'inline-block';
    el.style.verticalAlign = 'top';
    (document.getElementById('charts') as HTMLElement).appendChild(el);
    return el;
  }

  function plotlyLike(library: LibraryId): PlotlyLike {
    const lib = library === 'holochart' ? window.Holochart : window.Plotly;
    if (!lib) throw new Error(`${library} did not load.`);
    return lib;
  }

  async function mount(request: MountRequest): Promise<MountResult> {
    const { library, chart, width, height } = request;
    await nextFrame();
    const before = heapMB();
    const g0 = performance.now();
    const data = generate(chart);
    const generateMs = performance.now() - g0;
    await nextFrame();

    const t0 = performance.now();
    if (library === 'd3-svg' || library === 'd3-canvas') {
      const el = container(width, height);
      const d3c = d3Chart(el, library === 'd3-svg' ? 'svg' : 'canvas', chart, data, width, height);
      current = { library, el, chart, d3: d3c, walk: data.walk };
    } else {
      const lib = plotlyLike(library);
      const gl = library === 'plotly-gl';
      if (chart.kind === 'dashboard') {
        for (let i = 0; i < chart.charts; i++) {
          const el = container(width, height);
          const fig = figure(chart, data, width, height, gl);
          await lib.newPlot(el, fig.data, fig.layout, fig.config);
          if (i === 0) current = { library, el, chart };
        }
      } else {
        const el = container(width, height);
        const fig = figure(chart, data, width, height, gl);
        if (fig.datasets) await lib.newPlot(el, fig);
        else await lib.newPlot(el, fig.data, fig.layout, fig.config);
        current = { library, el, chart, walk: data.walk };
      }
    }
    await nextFrame();
    await nextFrame();
    finishGL();
    const firstDrawMs = performance.now() - t0;
    await nextFrame();
    const after = heapMB();
    if (
      current &&
      (library === 'holochart' || library.startsWith('plotly')) &&
      (chart.kind === 'line' ||
        chart.kind === 'stream' ||
        chart.kind === 'dashboard' ||
        chart.kind === 'scatter')
    ) {
      const { x, y } = (
        chart.kind === 'line' || chart.kind === 'stream' ? data.walk : data.points
      )!;
      current.hoverData = samplePoints(x, (i) => y[i]!);
    }
    if (current && chart.kind === 'candlestick' && data.ohlc) {
      const { x, open, close } = data.ohlc;
      current.hoverData = samplePoints(x, (i) => (open[i]! + close[i]!) / 2);
    }
    return {
      generateMs,
      firstDrawMs,
      heapMB: before !== null && after !== null ? after - before : null,
      contextsLost,
      webglCanvases: glContexts.filter((gl) => !gl.isContextLost()).length,
    };
  }

  /** Real data positions in the initial plot rather than empty screen positions on sparse traces. */
  function hoverProbes(): [number, number][] {
    if (!current) return [];
    const { library, el, chart, hoverData } = current;
    if (library === 'd3-svg' || library === 'd3-canvas') return current.d3?.hoverProbes?.() ?? [];
    const { left, top, width, height } = el.getBoundingClientRect();
    if (chart.kind === 'heatmap')
      return Array.from({ length: 12 }, (_, i) => [
        left + width * (0.35 + i * 0.025),
        top + height * (i % 2 === 0 ? 0.45 : 0.55),
      ]);
    if (!hoverData) return [];
    if (library === 'holochart') {
      const subplot = window.Holochart?.getChart(el)?.subplots.get('xy');
      if (!subplot) throw new Error('The Holochart subplot is missing.');
      const { rect, transform } = subplot;
      return hoverData.map(([x, y]) => [
        left + rect.x + transform.offsetX + transform.scaleX * x,
        top + rect.y + rect.height - (transform.offsetY + transform.scaleY * y),
      ]);
    }
    // The pinned Plotly runner has no public data-to-pixel helper. Its live linear axes account
    // for autorange and margins, so these probes use the same data rows as Holochart.
    type Axis = { _offset: number; l2p(value: number): number };
    const axes = (el as HTMLElement & { _fullLayout?: { xaxis: Axis; yaxis: Axis } })._fullLayout;
    if (!axes) throw new Error('The Plotly subplot is missing.');
    return hoverData.map(([x, y]) => [
      left + axes.xaxis._offset + axes.xaxis.l2p(x),
      top + axes.yaxis._offset + axes.yaxis.l2p(y),
    ]);
  }

  let frameTimes: number[] = [];
  let recording = false;

  function startFrames(): void {
    frameTimes = [];
    recording = true;
    const tick = (now: number): void => {
      if (!recording) return;
      frameTimes.push(now);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  function stopFrames(): FrameStats {
    recording = false;
    return frameStats(frameTimes);
  }

  /** Milliseconds from the last input until the start of 500 ms without a frame over 25 ms. */
  async function settle(): Promise<number> {
    const QUIET_MS = 500;
    const LONG_MS = 25;
    const TIMEOUT_MS = 20_000;
    const input = lastInput;
    let streakStart = await nextFrame();
    let previous = streakStart;
    const deadline = performance.now() + TIMEOUT_MS;
    while (performance.now() < deadline) {
      const now = await nextFrame();
      if (now - previous > LONG_MS) streakStart = now;
      previous = now;
      if (now - streakStart >= QUIET_MS) return Math.max(0, streakStart - input);
    }
    return TIMEOUT_MS;
  }

  async function stream(durationMs: number): Promise<StreamResult> {
    if (!current || current.chart.kind !== 'stream') throw new Error('No streaming chart mounted.');
    const { chart, library, el, d3 } = current;
    const norm = gaussian(random(5));
    const w = current.walk as { x: Float64Array; y: Float64Array };
    let nextX = (w.x.at(-1) as number) + 1;
    let level = w.y.at(-1) as number;
    const windowSize = w.x.length;
    const appendTimes: number[] = [];
    const times: number[] = [];
    const lib = library === 'd3-svg' || library === 'd3-canvas' ? null : plotlyLike(library);
    const start = performance.now();
    let elapsed: number;
    let samples = 0;
    let lastAppend: unknown;
    do {
      const now = await nextFrame();
      times.push(now);
      elapsed = Math.max(0, now - start);
      // A missed frame delays the samples due since the last one. The final frame delivers
      // the rest up to the deadline, so slower renderers receive the same input sequence.
      const count =
        'perSecond' in chart
          ? Math.floor((Math.min(elapsed, durationMs) * chart.perSecond) / 1000) - samples
          : elapsed < durationMs
            ? chart.perFrame
            : 0;
      if (count === 0) continue;
      const xs = new Float64Array(count);
      const ys = new Float64Array(count);
      for (let i = 0; i < count; i++) {
        level += norm();
        xs[i] = nextX++;
        ys[i] = level;
      }
      const t = performance.now();
      if (lib) {
        lastAppend = lib.extendTraces(
          el,
          { x: [Array.from(xs)], y: [Array.from(ys)] },
          [0],
          windowSize,
        );
      } else {
        d3?.append?.(xs, ys);
      }
      appendTimes.push(performance.now() - t);
      samples += count;
    } while (elapsed < durationMs);
    await lastAppend;
    return { frames: frameStats(times), appendMs: stats(appendTimes), samples };
  }

  /** Scroll the page from top to bottom at a constant speed over `durationMs`, then back up. */
  async function scroll(durationMs: number): Promise<FrameStats> {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    window.scrollTo(0, 0);
    await nextFrame();
    const times: number[] = [];
    const start = performance.now();
    await new Promise<void>((resolve) => {
      const tick = (now: number): void => {
        times.push(now);
        const t = Math.min(1, (now - start) / durationMs);
        window.scrollTo(0, Math.round(t * max));
        if (t >= 1) resolve();
        else requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    window.scrollTo(0, 0);
    return frameStats(times);
  }

  window.__compare = { mount, hoverProbes, startFrames, stopFrames, settle, stream, scroll };
})();
