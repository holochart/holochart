import { createChart, streamTrace, type Chart, type TraceStream } from '@mk7s/holochart';
import { contextBudget } from '@mk7s/holochart-render';
import { gaussian, rng } from '../_lib/rng.ts';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

/**
 * Two hundred live charts on one page (V3-S4). Each card is a small line chart of a simulated
 * price, and ten cards take a new price every 100 ms, so every chart updates once every 2 s.
 *
 * The page stays within the WebGL context budget (ADR-023): the first four charts get a context
 * of their own and the other 196 draw through one shared renderer. Charts scrolled out of view
 * draw no frames (`config.offscreen`, default `'release'`): their updates wait until they scroll
 * back, and after 10 s out of view their GPU buffers are freed. The status line counts the charts
 * that drew in the last 5 seconds; scroll the grid to see it follow what is on screen.
 */
export const meta: ExampleMeta = {
  title: 'Dashboard: 200 live charts on one page',
  description:
    'Two hundred streaming line charts in a scrolling grid, within the WebGL context budget; charts out of view hold their frames.',
  tags: ['dashboard', 'streaming', 'live', 'performance', 'shared-renderer', 'no-visual-test'],
  size: { width: 960, height: 640 },
};

const CHARTS = 200;
/** Points per chart, the window that `streamTrace` keeps. */
const POINTS = 300;
/** Charts updated per tick, and the tick. */
const PER_TICK = 10;
const TICK_MS = 100;

export function run(el: HTMLElement): ExampleHandle {
  el.style.display = 'flex';
  el.style.flexDirection = 'column';
  el.style.font = '13px system-ui, sans-serif';

  const status = el.ownerDocument.createElement('p');
  status.style.margin = '0 0 6px';
  status.setAttribute('aria-live', 'off');
  el.appendChild(status);

  const grid = el.ownerDocument.createElement('div');
  grid.style.cssText =
    'flex:1;min-height:0;overflow:auto;display:grid;gap:8px;' +
    'grid-template-columns:repeat(auto-fill,minmax(220px,1fr));align-content:start';
  el.appendChild(grid);

  const normal = gaussian(rng(7));
  const charts: Chart[] = [];
  const streams: TraceStream[] = [];
  const prices: number[] = [];
  /** When each chart last drew, by index. */
  const lastDraw = new Float64Array(CHARTS).fill(-Infinity);

  for (let i = 0; i < CHARTS; i++) {
    const cell = el.ownerDocument.createElement('div');
    cell.style.height = '140px';
    grid.appendChild(cell);
    let price = 100;
    const x = new Float64Array(POINTS);
    const y = new Float64Array(POINTS);
    for (let k = 0; k < POINTS; k++) {
      price *= 1 + normal() * 0.004;
      x[k] = k;
      y[k] = price;
    }
    prices.push(price);
    const chart = createChart(
      cell,
      {
        data: [{ type: 'scatter', mode: 'lines', x, y, line: { width: 1.5 }, hoverinfo: 'y' }],
        layout: {
          title: { text: `Ticker ${String(i + 1).padStart(3, '0')}`, font: { size: 12 } },
          margin: { l: 36, r: 8, t: 26, b: 20 },
          showlegend: false,
          xaxis: { showticklabels: false },
          yaxis: { tickfont: { size: 9 } },
        },
        config: { responsive: true, displayModeBar: false },
      },
    );
    chart.on('afterrender', () => (lastDraw[i] = performance.now()));
    charts.push(chart);
    streams.push(streamTrace(chart, 0, { maxPoints: POINTS }));
  }

  let next = 0;
  let tick = POINTS;
  const timer = setInterval(() => {
    for (let n = 0; n < PER_TICK; n++) {
      const i = next;
      next = (next + 1) % CHARTS;
      prices[i]! *= 1 + normal() * 0.004;
      streams[i]!.push({ x: tick, y: prices[i]! });
    }
    tick++;
  }, TICK_MS);

  const report = setInterval(() => {
    const budget = contextBudget();
    const since = performance.now() - 5000;
    const drawing = lastDraw.reduce((n, t) => (t > since ? n + 1 : n), 0);
    status.textContent =
      `${CHARTS} charts · ${budget.total} WebGL contexts (${budget.chart} own, ${budget.shared} shared) · ` +
      `${drawing} drew in the last 5 s`;
  }, 1000);

  return {
    ready: Promise.all(charts.map((c) => c.ready)).then(() => undefined),
    renderer: charts[0]!.three.renderer,
    dispose: () => {
      clearInterval(timer);
      clearInterval(report);
      for (const s of streams) s.close();
      for (const c of charts) c.destroy();
      el.replaceChildren();
    },
  };
}
