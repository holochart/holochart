import { createHash, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { readFile, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from '@playwright/test';
import type { FigureObject } from '../../../packages/export/src/agent.ts';
import { VENDOR_DIR } from '../../bench/src/compare/libraries.ts';
import { PLOTLY_STRICT, plotlyScript } from '../../mock-runner/reference.ts';
import { checkFigureStructure, type CheckResult } from './checks.ts';
import type { EvalTask } from './tasks.ts';

/** References verified in both renderers with the same structural checks and no insight grade. */
export const PLOTLY_TASK_IDS: ReadonlySet<string> = new Set([
  'funnel-pipeline',
  'scatter-bubbles',
  'histogram-ages',
  'histogram-horizontal-scores',
  'treemap-org',
  'sunburst-org',
  'heatmap-correlations',
  'contour-elevation',
  'scatter3d-points',
  'surface-elevation',
  'mesh3d-tetrahedron',
  'waterfall-cashflow',
  'scattergeo-capitals',
  'linegeo-route',
  'icicle-warehouse-headcount',
  'funnelarea-paid-conversions',
  'histogram2dcontour-return-locations',
  'parcoords-latency-brush',
  'histogram-freight-tonnes-per-depot',
  'polar-wind-direction-counts',
  'polar-antenna-gain',
  'polar-product-scores',
  'parallel-load-test-metrics',
  'parallel-categories-renewal',
  'scatter-matrix-material-tests',
  'flow-depot-shipments',
  'flow-repair-orders',
  'flow-budget-allocations',
  'table-stock-reorder',
  'table-conference-schedule',
  'table-network-speeds',
  'cone-wind-probes',
  'streamtube-duct-inlets',
  'isosurface-resin-thresholds',
  'surface-roof-thermal-scan',
  'line-pressure-decimation',
  'line-pressure-every-vertex',
  'scatter-signal-log-distance',
  'scatter-deposits-reversed-depth',
  'bar-depots-primary-labels',
  'line-valve-hold-steps',
  'line-valve-spline',
  'line-valve-dashes',
  'area-valve-solid-color',
  'area-valve-horizontal-gradient',
  'area-valve-hatching',
  'scatter-air-symmetric-error',
  'scatter-air-asymmetric-error',
  'line-device-log-throughput',
  'bar-queue-explicit-order',
  'line-capacity-range-slider',
  'line-capacity-range-shortcuts',
  'line-capacity-vertical-crosshair',
  'line-quality-percent-format',
  'line-valve-labelled-ticks',
  'scatter-air-mirrored-axis',
  'line-capacity-zero-baseline',
  'scatter-air-default-lasso',
  'scatter-air-preselect-samples',
  'line-quality-annotate-dip',
  'line-valve-review-window',
  'bar-queue-horizontal-legend',
  'histogram-clinic-waits-percent',
  'histogram-clinic-waits-density',
  'histogram-clinic-longer-waits',
  'histogram-shift-maximum-duration',
  'histogram-shift-horizontal-average',
  'histogram-clinic-auto-bin-limit',
  'histogram2d-pickup-probability-density',
  'box-shift-horizontal',
  'box-shift-inclusive-quartiles',
  'box-shift-suspected-outliers',
  'box-shift-mean-standard-deviation',
  'box-shift-all-samples',
  'violin-shift-positive-side',
  'violin-shift-manual-horizontal-span',
  'violin-shift-mean-line',
  'violin-shift-count-scaled-width',
  'heatmap-air-quality-transposed',
  'heatmap-air-quality-spacing',
  'heatmap-air-quality-cell-labels',
  'contour-air-quality-intervals',
  'contour-air-quality-horizontal-scale',
  'contour-air-quality-below-threshold',
  'sunburst-office-remainder',
  'sunburst-office-two-levels',
  'sunburst-office-radial-text',
  'treemap-office-binary-padding',
  'treemap-office-hidden-pathbar',
  'treemap-office-occupancy-color',
  'icicle-office-bottom-up',
  'icicle-office-input-order',
  'pie-subscriptions-pulled-tier',
  'pie-subscriptions-counterclockwise',
  'donut-subscriptions-right-panel',
  'sankey-repair-vertical-flow',
  'sankey-repair-fixed-positions',
  'sankey-repair-route-colors',
  'sankey-repair-node-spacing',
  'sankey-repair-arrowheads',
  'table-inventory-compact-height',
  'table-inventory-number-alignment',
  'table-inventory-reorder-columns',
  'table-inventory-relative-widths',
  'table-inventory-header-colors',
  'table-inventory-number-format',
  'table-inventory-branch-stripes',
  'scattergeo-west-coast-hover-names',
  'scattergeo-pacific-track-flat',
  'scattergeo-ports-orthographic',
  'choropleth-housing-fixed-rate-scale',
  'choropleth-housing-horizontal-legend',
  'choropleth-housing-white-boundaries',
  'scattergeo-ports-vessel-area',
  'scatterpolar-signal-filled-radar',
  'scatterpolar-signal-radians',
  'barpolar-signal-angular-width',
  'scatterpolar-signal-log-radius',
  'barpolar-signal-half-circle',
  'barpolar-signal-background-offset',
  'scatterpolar-signal-right-panel',
  'scatterpolar-signal-reversed-radius',
  'scatter3d-scanner-orthographic',
  'scatter3d-scanner-data-aspect',
  'line3d-scanner-readings',
  'mesh3d-housing-temperature',
  'surface-test-grid-projected-contours',
  'surface-test-grid-contours-only',
  'cone-velocity-tip-anchor',
  'scatter3d-scanner-manual-aspect',
  'candlestick-prices-direction-colors',
  'candlestick-prices-wide-whiskers',
  'candlestick-prices-no-slider',
  'ohlc-prices-compact-ticks',
  'ohlc-prices-date-hover',
  'indicator-quarter-bullet',
  'indicator-quarter-threshold-line',
  'waterfall-cashflow-explicit-measures',
  'waterfall-cashflow-spanning-line',
  'waterfall-cashflow-horizontal',
  'candlestick-prices-and-volume',
  'scatter-work-plotly-typed-trace',
  'parcoords-work-reverse-backlog',
  'parcats-subscriber-weighted-paths',
  'splom-support-lower-triangle',
  'line-work-named-frames',
]);

const PAGE_URL = 'https://plotly-eval.invalid/';
const PLOTLY_URL = `${PAGE_URL}plotly.js`;
const BASEMAP_URL = `${PAGE_URL}topojson/world_110m.json`;
const PAGE = `<!doctype html>
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; connect-src 'self'; style-src 'unsafe-inline'; img-src data: blob:; worker-src blob:; base-uri 'none'; form-action 'none'">
<div id="chart"></div><script src="/plotly.js"></script>`;

interface PlotlyApi {
  validate(data: unknown[], layout: object): readonly { msg: string }[] | undefined;
  newPlot(host: HTMLElement, data: unknown[], layout: object, config: object): Promise<unknown>;
  addFrames(host: HTMLElement, frames: unknown[]): Promise<unknown>;
  toImage(host: HTMLElement, options: object): Promise<string>;
}

/** Cache the basemap shipped with Plotly.js v4.1.1 before starting its offline browser. */
async function worldBasemap(): Promise<Buffer> {
  const file = path.join(VENDOR_DIR, `plotly-${PLOTLY_STRICT.version}-world_110m.json`);
  const digest = 'e1bf51740ad28396265e52123ea7315d692f112664ab2cb0f1ea76a96fe1bb0a';
  const cached = await readFile(file).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== 'ENOENT') throw error;
    return undefined;
  });
  if (cached && createHash('sha256').update(cached).digest('hex') === digest) return cached;
  const source =
    'https://raw.githubusercontent.com/plotly/plotly.js/0aabc3c5cc4f1d91fd6dd3846c5353de1beb0885/dist/topojson/world_110m.json';
  const response = await fetch(source, { signal: AbortSignal.timeout(15_000) });
  if (!response.ok) throw new Error(`Plotly world basemap download returned ${response.status}`);
  const data = Buffer.from(await response.arrayBuffer());
  if (createHash('sha256').update(data).digest('hex') !== digest)
    throw new Error('Plotly world basemap does not match the pinned digest');
  const temp = `${file}.${randomUUID()}`;
  try {
    await writeFile(temp, data);
    await rename(temp, file);
  } finally {
    await rm(temp, { force: true });
  }
  return data;
}

/** Render JSON in the strict Plotly browser bundle with network access blocked. */
export async function createPlotlyGrader(withBasemap = false) {
  const bundle = readFileSync(plotlyScript(PLOTLY_STRICT));
  const basemap = withBasemap ? await worldBasemap() : undefined;
  const browser = await chromium.launch({
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  return {
    close: () => browser.close(),
    async grade(task: EvalTask, answer: unknown): Promise<CheckResult[]> {
      const figure = answer as FigureObject | undefined;
      if (!figure || !Array.isArray(figure.data)) {
        return [
          { name: 'answer', pass: false, detail: 'expected Plotly figure JSON with a data array' },
        ];
      }
      const structure = checkFigureStructure(task, figure);
      const context = await browser.newContext({ serviceWorkers: 'block' });
      const timeout = setTimeout(() => {
        void context.close({ reason: 'Plotly rendering exceeded 30 seconds' }).catch(() => {});
      }, 30_000);
      try {
        await context.routeWebSocket('**/*', (socket) => socket.close());
        await context.route('**/*', (route) => {
          if (route.request().method() !== 'GET') return route.abort();
          const url = route.request().url();
          if (url === PAGE_URL) return route.fulfill({ contentType: 'text/html', body: PAGE });
          if (url === PLOTLY_URL)
            return route.fulfill({ contentType: 'text/javascript', body: bundle });
          if (url === BASEMAP_URL && basemap)
            return route.fulfill({ contentType: 'application/json', body: basemap });
          return route.abort();
        });
        const page = await context.newPage();
        const errors: string[] = [];
        page.on('pageerror', (error) => errors.push(error.message));
        await page.goto(PAGE_URL);
        const result = await page.evaluate(async ({ data, layout, frames }) => {
          const { Plotly } = globalThis as typeof globalThis & { Plotly: PlotlyApi };
          const host = document.querySelector<HTMLElement>('#chart')!;
          const layoutOptions = layout && typeof layout === 'object' ? layout : {};
          const diagnostics = Plotly.validate(data, layoutOptions)?.map(({ msg }) => msg) ?? [];
          try {
            await Plotly.newPlot(
              host,
              data,
              { ...layoutOptions, width: 640, height: 380 },
              {
                staticPlot: true,
                responsive: false,
                topojsonURL: '/topojson/',
              },
            );
            if (Array.isArray(frames) && frames.length) await Plotly.addFrames(host, frames);
            const png = await Plotly.toImage(host, { format: 'png', width: 640, height: 380 });
            const rendered = png.startsWith('data:image/png;base64,');
            return {
              diagnostics,
              rendered,
              detail: rendered ? 'exported a Plotly PNG' : 'Plotly produced no PNG',
            };
          } catch (error) {
            return { diagnostics, rendered: false, detail: String(error) };
          }
        }, figure);
        return [
          {
            name: 'valid',
            pass: result.diagnostics.length === 0,
            detail: result.diagnostics.slice(0, 3).join(' | ') || 'no Plotly diagnostics',
          },
          ...structure,
          {
            name: 'renders',
            pass: result.rendered && errors.length === 0,
            detail: errors[0] ?? result.detail,
          },
        ];
      } catch (error) {
        return [...structure, { name: 'renders', pass: false, detail: String(error) }];
      } finally {
        clearTimeout(timeout);
        await context.close();
      }
    },
  };
}
