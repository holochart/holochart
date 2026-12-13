/** This process runs inside the network-disabled D3 grading container. */
import { text } from 'node:stream/consumers';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)(
  '/playwright-core',
) as typeof import('@playwright/test');
const origin = 'https://d3-eval.invalid';
const pageUrl = `${origin}/`;
const libraryUrl = `${origin}/d3.js`;
const scriptUrl = `${origin}/answer.js`;
const csp =
  `sandbox allow-scripts; default-src 'none'; script-src ${libraryUrl} ${scriptUrl}; ` +
  "style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'";
const html = `<!doctype html><meta charset="utf-8"><div id="chart"></div>
<script src="${libraryUrl}"></script><script src="${scriptUrl}"></script>`;

function observe() {
  const root = document.querySelector('#chart');
  function visible(element: Element) {
    for (let node: Element | null = element; node; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (style.display === 'none' || style.visibility !== 'visible' || Number(style.opacity) <= 0)
        return false;
    }
    return true;
  }
  function stroked(style: CSSStyleDeclaration): boolean {
    return (
      style.stroke !== 'none' &&
      Number(style.strokeOpacity) > 0 &&
      Number.parseFloat(style.strokeWidth) > 0
    );
  }
  function painted(element: Element): boolean {
    const style = getComputedStyle(element);
    return (style.fill !== 'none' && Number(style.fillOpacity) > 0) || stroked(style);
  }
  const lines = Array.from(
    root?.querySelectorAll<SVGPathElement>('svg path[data-mark="line"]') ?? [],
  ).filter(visible);
  const bars = Array.from(
    root?.querySelectorAll<SVGRectElement>('svg rect[data-mark="bar"]') ?? [],
  ).filter(visible);
  const legendKeys = Array.from(
    root?.querySelectorAll<SVGRectElement>('svg rect[data-mark="legend-key"]') ?? [],
  ).filter(visible);
  const points = Array.from(
    root?.querySelectorAll<SVGCircleElement>('svg circle[data-mark="point"]') ?? [],
  ).filter(visible);
  const errors = Array.from(
    root?.querySelectorAll<SVGLineElement>('svg line[data-mark="error"]') ?? [],
  ).filter((line) => visible(line) && stroked(getComputedStyle(line)));
  const labels = Array.from(root?.querySelectorAll<SVGTextElement>('svg text') ?? [])
    .filter(visible)
    .slice(0, 100)
    .map((label) => {
      const { x, y, width, height } = label.getBoundingClientRect();
      return {
        text: label.textContent?.trim().slice(0, 100) ?? '',
        x: x + width / 2,
        y: y + height / 2,
      };
    });
  return {
    lineCount: lines.length,
    barCount: bars.length,
    pointCount: points.length,
    errorCount: errors.length,
    lines: lines.slice(0, 1).map((line) => {
      const style = getComputedStyle(line);
      const matrix = line.getScreenCTM();
      const length = line.getTotalLength();
      const points =
        matrix && length > 0
          ? Array.from({ length: 1025 }, (_, i) => {
              const projected = line.getPointAtLength((length * i) / 1024).matrixTransform(matrix);
              return { x: projected.x, y: projected.y };
            })
          : [];
      return {
        points,
        stroked: stroked(style),
        strokeWidth: Number.parseFloat(style.strokeWidth),
        dashed:
          style.strokeDasharray !== 'none' &&
          style.strokeDasharray
            .split(/[, ]+/)
            .filter(Boolean)
            .every((value) => Number.parseFloat(value) > 0),
      };
    }),
    bars: bars.slice(0, 16).map((bar) => {
      const { x, y, width, height } = bar.getBoundingClientRect();
      return { x, y, width, height, painted: painted(bar), fill: getComputedStyle(bar).fill };
    }),
    points: points.slice(0, 16).map((point) => {
      const { x, y, width, height } = point.getBoundingClientRect();
      return {
        x: x + width / 2,
        y: y + height / 2,
        painted: width >= 2 && height >= 2 && painted(point),
      };
    }),
    errors: errors.slice(0, 16).flatMap((line) => {
      const matrix = line.getScreenCTM();
      if (!matrix) return [];
      const project = (x: SVGAnimatedLength, y: SVGAnimatedLength) => {
        const point = new DOMPoint(x.baseVal.value, y.baseVal.value).matrixTransform(matrix);
        return { x: point.x, y: point.y };
      };
      return [{ start: project(line.x1, line.y1), end: project(line.x2, line.y2) }];
    }),
    legendKeys: legendKeys.slice(0, 16).map((key) => {
      const { x, y, width, height } = key.getBoundingClientRect();
      return {
        x: x + width / 2,
        y: y + height / 2,
        painted: width >= 2 && height >= 2 && painted(key),
        fill: getComputedStyle(key).fill,
      };
    }),
    labels,
  };
}

export type D3Geometry = ReturnType<typeof observe>;
export type D3Observation = { geometry: D3Geometry; error?: never } | { error: string };

async function render(code: string): Promise<D3Observation> {
  const library = await readFile('/d3.js');
  const browser = await chromium.launch({ chromiumSandbox: true, timeout: 8_000 });
  try {
    const context = await browser.newContext({
      serviceWorkers: 'block',
      acceptDownloads: false,
      viewport: { width: 800, height: 500 },
    });
    await context.routeWebSocket('**/*', (socket) => socket.close());
    await context.route('**/*', (route) => {
      if (route.request().method() !== 'GET') return route.abort();
      switch (route.request().url()) {
        case pageUrl:
          return route.fulfill({
            contentType: 'text/html',
            headers: { 'content-security-policy': csp },
            body: html,
          });
        case libraryUrl:
          return route.fulfill({ contentType: 'text/javascript', body: library });
        case scriptUrl:
          return route.fulfill({ contentType: 'text/javascript', body: code });
        default:
          return route.abort();
      }
    });
    const page = await context.newPage();
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message.slice(0, 400)));
    await page.goto(pageUrl, { waitUntil: 'load', timeout: 8_000 });
    if (errors.length) return { error: errors[0]! };
    // Inspect the DOM using browser methods from a separate JavaScript world.
    const cdp = await context.newCDPSession(page);
    const { frameTree } = await cdp.send('Page.getFrameTree');
    const { executionContextId } = await cdp.send('Page.createIsolatedWorld', {
      frameId: frameTree.frame.id,
      worldName: 'd3-grading',
    });
    const result = await cdp.send('Runtime.evaluate', {
      expression: `(${observe.toString()})()`,
      contextId: executionContextId,
      returnByValue: true,
    });
    if (result.exceptionDetails || !result.result.value) return { error: 'Could not read the SVG' };
    await page.screenshot({ timeout: 4_000 });
    return { geometry: result.result.value as D3Geometry };
  } finally {
    await browser.close();
  }
}

const timeout = setTimeout(() => {
  console.error('D3 rendering exceeded 18 seconds');
  process.exit(124);
}, 18_000);
try {
  const { code } = JSON.parse(await text(process.stdin)) as { code: string };
  console.log(JSON.stringify(await render(code)));
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  console.log(JSON.stringify({ error: message.slice(0, 400) }));
} finally {
  clearTimeout(timeout);
}
