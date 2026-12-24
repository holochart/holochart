import { expect, test } from '@playwright/test';
import type * as Holochart from '../../packages/holochart/src/index.ts';
import { BUNDLE, ORIGIN, fontRequests, requireBuilt, servePage } from './iife-page.ts';

const base = "default-src 'self'; style-src 'self' 'unsafe-inline'; object-src 'none'";
const cases = [
  {
    resource: 'text worker',
    label: 'Sales',
    csp: `${base}; script-src 'self'; worker-src 'self'`,
    directive: 'worker-src',
  },
  {
    resource: 'font file of an extended label',
    label: 'Café', // not in the embedded subset
    csp: `${base}; script-src 'self' blob:; worker-src blob:; font-src 'none'; connect-src 'none'`,
    directive: 'font-src',
  },
];

test.beforeAll(() => requireBuilt(BUNDLE));

const noFonts = "font-src 'none'; connect-src 'none'";
for (const { name, csp, useWorker } of [
  { name: 'on the main thread', csp: `${base}; ${noFonts}`, useWorker: false },
  {
    name: 'in the worker',
    csp: `${base}; ${noFonts}; script-src 'self' blob:; worker-src blob:`,
    useWorker: true,
  },
]) {
  test(`draws the embedded font with no request when a policy blocks fonts, ${name}`, async ({
    page,
  }) => {
    const { errors, requests } = await servePage(page, [BUNDLE], csp);
    await page.goto(ORIGIN);
    const result = await page.evaluate(async (useWorker) => {
      const h = (window as unknown as { Holochart: typeof Holochart }).Holochart;
      h.render.configureText({ useWorker });
      const chart = h.createChart(document.getElementById('root')!, {
        data: [{ type: 'bar', y: [1, 3, 2] }],
        layout: { title: { text: 'Shipped font' }, width: 500, height: 360 },
      });
      await chart.ready;
      const labels: { font: string; ready: boolean }[] = [];
      for (const viewport of chart.three.viewports) {
        viewport.scene.traverse((object) => {
          if (object.name !== 'holochart:text-batch') return;
          const batch = object as unknown as {
            _members: Map<{ text: string; font: string; textRenderInfo: unknown }, unknown>;
          };
          for (const text of batch._members.keys())
            if (text.text === 'Shipped font')
              labels.push({ font: text.font, ready: Boolean(text.textRenderInfo) });
        });
      }
      const metricsFace = Array.from(document.fonts as unknown as Iterable<FontFace>).find(
        (face) => face.family.replaceAll('"', '') === 'holochart-builtin-default',
      );
      chart.destroy();
      return { labels, fontStatus: metricsFace?.status };
    }, useWorker);
    expect(result.fontStatus).toBe('loaded');
    expect(result.labels).toEqual([
      { font: expect.stringMatching(/^holochart:font-/), ready: true },
    ]);
    expect(fontRequests(requests)).toEqual([]);
    expect(errors).toEqual([]); // no policy violation is reported either
  });
}

for (const { resource, csp, directive, label } of cases) {
  test(`newPlot and react settle when CSP blocks the ${resource}`, async ({ page }) => {
    const { warnings } = await servePage(page, [BUNDLE], csp);
    await page.goto(ORIGIN);

    const result = await page.evaluate(async (label) => {
      const h = (window as unknown as { Holochart: typeof Holochart }).Holochart;
      const root = document.getElementById('root')!;
      const blocked: string[] = [];
      document.addEventListener('securitypolicyviolation', (event) =>
        blocked.push(event.effectiveDirective),
      );

      const chart = await h.newPlot(root, [{ type: 'bar', y: [1, 3, 2], name: 'Sales' }], {
        title: { text: `${label} before` },
        width: 500,
        height: 360,
      });
      const updated = await h.react(root, [{ type: 'bar', y: [3, 2, 4], name: 'Sales' }], {
        title: { text: `${label} after` },
        width: 500,
        height: 360,
      });
      const drawn = {
        sameChart: updated === chart && h.getChart(root) === chart,
        canvas: root.querySelector('canvas') !== null,
        bars: updated.data[0]?.['y'],
        title: updated.layout.title,
      };
      h.purge(root);
      return { ...drawn, blocked, purged: h.getChart(root) === undefined };
    }, label);

    expect(result.blocked).toContain(directive);
    expect(result).toMatchObject({
      sameChart: true,
      canvas: true,
      bars: [3, 2, 4],
      title: { text: `${label} after` },
      purged: true,
    });
    // Once: a blocked worker stalls (`was not typeset within`); since troika 0.54 a blocked font
    // fails (`could not be typeset`).
    expect(
      warnings.filter((message) => /text (was not|could not be) typeset/.test(message)),
    ).toHaveLength(1);
  });
}
