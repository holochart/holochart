import { expect, test } from '@playwright/test';
import { writeFile } from 'node:fs/promises';
import { heap, instrument } from './leak-probe.ts';

test('C8: fifty mixed-dashboard cycles return to warmed heap and context baseline', async ({
  page,
  browserName,
}) => {
  test.skip(
    process.env.MIXED_LEAK_CHECK !== '1',
    'Fifty-cycle acceptance runs in its own nightly job.',
  );
  test.setTimeout(1_800_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await instrument(page);
  await page.goto('/?example=_dev/interaction-leak&size=meta');
  await page.waitForFunction(() => Boolean(window.__leak));
  await page.evaluate(async () => {
    const chart = await window.__leak!.anchor();
    window.__prototypes = {
      ...window.__leak!.prototypes,
      chart: Object.getPrototypeOf(chart) as object,
      renderer: Object.getPrototypeOf(chart.three.renderer) as object,
    };
    window.__leak!.release();
  });
  const measure = async () => {
    // Sweep instrumentation after collection, then collect its discarded bookkeeping too.
    if (browserName === 'chromium') await heap(page);
    const resources = await page.evaluate(async () => {
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const probe = window.__probe!;
      return {
        contexts: probe.liveContexts(),
        dom: document.getElementsByTagName('*').length,
        listeners: probe.listeners(),
        observers: probe.observers(),
      };
    });
    return { resources, heap: browserName === 'chromium' ? await heap(page) : undefined };
  };
  const cycle = async (round: number) => {
    const result = await page.evaluate((i) => window.__leak!.mixedCycle(i), round);
    expect(result.families).toEqual([
      'cartesian',
      'density',
      'hierarchy',
      'scene',
      'fields',
      'volumes',
    ]);
    expect(result.mounted).toEqual({ chart: 4, shared: 1, map: 2, total: 7, limit: 7 });
    expect(result.shared).toEqual([false, false, false, false, true, true]);
    expect(result.lost).toBe(false);
    expect(result.retired).toEqual({ chart: 0, shared: 0, map: 0, total: 0, limit: 7 });
    expect(result.held).toEqual({ contexts: 0, geometries: 0, textures: 0, programs: 0 });
    return result;
  };
  // A measured warm-up envelope, not a per-cycle byte allowance. Exercise both variants and
  // teardown orders before recording ten post-GC baseline samples of the same workload.
  for (let i = 0; i < 4; i++) await cycle(i);
  const baseline = [];
  for (let i = 0; i < 10; i++) {
    await cycle(i + 4);
    baseline.push(await measure());
  }
  const after = [];
  for (let i = 0; i < 50; i++) {
    await cycle(i + 14);
    if ((i + 1) % 5 === 0) after.push({ cycles: i + 1, ...(await measure()) });
  }
  const report = { browser: browserName, cycles: 50, baseline, after, errors };
  const reportPath = test.info().outputPath('mixed-dashboard-baseline.json');
  await writeFile(reportPath, JSON.stringify(report, null, 2));
  await test.info().attach('Mixed dashboard baseline', {
    path: reportPath,
    contentType: 'application/json',
  });
  expect(errors).toEqual([]);
  for (const sample of after) {
    expect(sample.resources).toEqual(baseline.at(-1)!.resources);
    if (sample.heap) {
      expect(sample.heap.census).toEqual(baseline.at(-1)!.heap!.census);
    }
  }
  // C8 asks for return after fifty cycles. Keep intermediate heap samples in the report:
  // compiler/cache fluctuations before that endpoint are not a per-cycle byte allowance.
  const finalHeap = after.at(-1)!.heap;
  if (finalHeap) {
    expect(finalHeap.used, 'post-GC bytes after fifty cycles').toBeLessThanOrEqual(
      baseline.at(-1)!.heap!.used,
    );
  }
});
