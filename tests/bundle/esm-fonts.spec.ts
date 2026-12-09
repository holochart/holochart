import { expect, test } from '@playwright/test';
import { bundleApp, ORIGIN, serveApp } from './esm-app.ts';

declare const Holochart: typeof import('../../packages/holochart/src/index.ts');

const drawnLabels = (): { text: string; font: string; typeset: boolean }[] => {
  const root = document.querySelector<HTMLElement>('#root')!;
  const chart = Holochart.getChart(root)!;
  const labels: { text: string; font: string; typeset: boolean }[] = [];
  for (const viewport of chart.three.viewports) {
    viewport.scene.traverse((object) => {
      if (object.name !== 'holochart:text-batch') return;
      const batch = object as unknown as {
        _members: Map<{ text: string; font: string; textRenderInfo?: unknown }, unknown>;
      };
      for (const text of batch._members.keys())
        labels.push({ text: text.text, font: text.font, typeset: Boolean(text.textRenderInfo) });
    });
  }
  return labels;
};

/**
 * The built-in default font through an app bundler (plan E2.18): `@mk7s/holochart`'s ESM build is
 * bundled with code splitting (rolldown, the bundler behind Vite 8, as an app would), and the page
 * must draw regular Latin text from the text runtime's embedded face and load additional
 * faces only when needed. Needs the packages built (`pnpm build`).
 */

test('ESM: regular Latin text needs no font chunk and italic loads its own subset', async ({
  page,
}) => {
  test.setTimeout(60_000);
  const chunks = await bundleApp();
  const fontChunks = [...chunks.keys()].filter((name) => name.startsWith('texgyreheros-'));
  expect(fontChunks).toHaveLength(4);
  const starterChunk = [...chunks]
    .filter(
      ([name, code]) =>
        !/^(?:texgyreheros|holochart-latin)-/.test(name) && code.includes('data:font/otf;base64,'),
    )
    .map(([name]) => name);
  expect(starterChunk).toHaveLength(1);

  const { errors, requests } = await serveApp(page, chunks);

  await page.goto(`${ORIGIN}/`);
  await page.waitForFunction(() => 'Holochart' in window);
  expect(requests).not.toContain(`${ORIGIN}/${starterChunk[0]}`);
  const loadedChunks = () =>
    requests
      .filter((url) => /\/(?:texgyreheros|holochart-latin)-/.test(url))
      .map((url) => new URL(url).pathname);

  await page.evaluate(async () => {
    const chart = Holochart.createChart(document.querySelector<HTMLElement>('#root')!, {
      data: [{ x: [1, 2, 3], y: [2, 1, 3], name: 'Revenue' }],
      layout: {
        width: 400,
        height: 300,
        font: { family: "'Helvetica Neue', Helvetica, Arial, sans-serif" },
        title: { text: 'Quarterly revenue' },
      },
    });
    await chart.ready;
  });
  expect(await page.evaluate(drawnLabels)).toEqual(
    expect.arrayContaining([expect.objectContaining({ text: 'Quarterly revenue', typeset: true })]),
  );
  expect(loadedChunks()).toEqual([]);
  expect(requests).toContain(`${ORIGIN}/${starterChunk[0]}`);

  await page.evaluate(async () => {
    const chart = Holochart.getChart(document.querySelector<HTMLElement>('#root')!)!;
    const family = "'Helvetica Neue', Helvetica, Arial, sans-serif";
    await Holochart.render.preloadTextFont({
      family,
      style: 'italic',
      characters: 'Quarterly revenue',
    });
    await chart.relayout({ 'title.font.style': 'italic' });
  });
  const styled = await page.evaluate(drawnLabels);
  const title = styled.filter((l) => l.text === 'Quarterly revenue');
  const others = styled.filter((l) => l.text !== 'Quarterly revenue');
  expect(title).toHaveLength(1);
  expect(others.length).toBeGreaterThan(2);
  expect(title[0]).toMatchObject({ font: expect.stringMatching(/^blob:/), typeset: true });
  for (const label of others) {
    expect(label).toMatchObject({ font: expect.stringMatching(/^blob:/), typeset: true });
  }
  expect(new Set(others.map((l) => l.font)).size).toBe(1);
  expect(others[0]!.font).not.toBe(title[0]!.font);
  expect(loadedChunks()).toEqual([expect.stringMatching(/^\/holochart-latin-italic-/)]);
  expect(requests.filter((url) => !url.startsWith(`${ORIGIN}/`))).toEqual([]);
  expect(errors).toEqual([]);
});

test('ESM: an extended label does not hold the first frame on its full font', async ({ page }) => {
  test.setTimeout(60_000);
  const chunks = await bundleApp();
  const { errors, requests } = await serveApp(page, chunks);
  const fontRequest = '**/texgyreheros-regular-*.js';
  let release!: () => void;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(fontRequest, async (route) => {
    await held;
    await route.fallback();
  });
  await page.goto(`${ORIGIN}/`);
  await page.waitForFunction(() => 'Holochart' in window);
  try {
    await Promise.all([
      page.waitForRequest(fontRequest),
      page.evaluate(async () => {
        const chart = Holochart.createChart(document.querySelector<HTMLElement>('#root')!, {
          data: [{ type: 'bar', y: [1, 2, 3] }],
          layout: { width: 400, height: 300, title: { text: 'Café' } },
        });
        await chart.ready;
      }),
    ]);
    const firstFrame = await page.evaluate(drawnLabels);
    expect(firstFrame.some(({ text, typeset }) => text === 'Café' && typeset)).toBe(false);
    expect(firstFrame.some(({ text, typeset }) => /^\d+$/.test(text) && typeset)).toBe(true);
  } finally {
    release();
  }
  await expect
    .poll(async () =>
      (await page.evaluate(drawnLabels)).some(({ text, typeset }) => text === 'Café' && typeset),
    )
    .toBe(true);
  expect(requests.filter((url) => /\/texgyreheros-regular-/.test(url))).toHaveLength(1);
  expect(errors).toEqual([]);
});
