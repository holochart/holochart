import { readFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import type { FigureObject } from '../../../packages/export/src/agent.ts';
import { PLOTLY_STRICT, plotlyScript } from '../../mock-runner/reference.ts';
import { checkFigureStructure, type CheckResult } from './checks.ts';
import type { EvalTask } from './tasks.ts';

/** References verified in both renderers with the same structural checks and no insight grade. */
export const PLOTLY_TASK_IDS: ReadonlySet<string> = new Set([
  'line-valve-hold-steps',
  'line-valve-spline',
  'bar-queue-explicit-order',
  'scatter-air-symmetric-error',
  'box-shift-horizontal',
  'histogram-freight-tonnes-per-depot',
  'heatmap-air-quality-spacing',
  'funnelarea-paid-conversions',
  'candlestick-prices-direction-colors',
  'table-inventory-number-alignment',
  'sunburst-office-radial-text',
  'barpolar-signal-angular-width',
  'scatter3d-scanner-orthographic',
]);

const PAGE_URL = 'https://plotly-eval.invalid/';
const PLOTLY_URL = `${PAGE_URL}plotly.js`;
const PAGE = `<!doctype html>
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; img-src data: blob:; worker-src blob:; base-uri 'none'; form-action 'none'">
<div id="chart"></div><script src="/plotly.js"></script>`;

interface PlotlyApi {
  validate(data: unknown[], layout: object): readonly { msg: string }[] | undefined;
  newPlot(host: HTMLElement, data: unknown[], layout: object, config: object): Promise<unknown>;
  toImage(host: HTMLElement, options: object): Promise<string>;
}

/** Render JSON in the strict Plotly browser bundle with network access blocked. */
export async function createPlotlyGrader() {
  const bundle = readFileSync(plotlyScript(PLOTLY_STRICT));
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
          const url = route.request().url();
          if (url === PAGE_URL) return route.fulfill({ contentType: 'text/html', body: PAGE });
          if (url === PLOTLY_URL)
            return route.fulfill({ contentType: 'text/javascript', body: bundle });
          return route.abort();
        });
        const page = await context.newPage();
        const errors: string[] = [];
        page.on('pageerror', (error) => errors.push(error.message));
        await page.goto(PAGE_URL);
        const result = await page.evaluate(async ({ data, layout, config }) => {
          const { Plotly } = globalThis as typeof globalThis & { Plotly: PlotlyApi };
          const host = document.querySelector<HTMLElement>('#chart')!;
          const layoutOptions = layout && typeof layout === 'object' ? layout : {};
          const configOptions = config && typeof config === 'object' ? config : {};
          const diagnostics = Plotly.validate(data, layoutOptions)?.map(({ msg }) => msg) ?? [];
          try {
            await Plotly.newPlot(
              host,
              data,
              { ...layoutOptions, width: 640, height: 380 },
              {
                ...configOptions,
                staticPlot: true,
                responsive: false,
              },
            );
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
