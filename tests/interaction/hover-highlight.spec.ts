import { expect, test, type Page } from '@playwright/test';
import { openInteraction, toPage } from './helpers.ts';
import { at } from './hierarchy.ts';
import { labels, press, tabIntoChart } from './keyboard-helpers.ts';

interface TraceObject {
  geometry?: { attributes: Record<string, { array?: ArrayLike<number> }> };
  children?: readonly TraceObject[];
}

interface Hook {
  __interaction: {
    chart: {
      getTraceObjects(index: number): readonly TraceObject[];
      hover(points: readonly { curveNumber: number; pointNumber: number; kind?: string }[]): void;
      unhover(): void;
      restyle(edits: Record<string, unknown>): Promise<unknown>;
    };
  };
}

/** Read the actual outline and color buffers, leaving out DOM hover labels. */
function colors(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const { chart } = (window as unknown as Hook).__interaction;
    const rows: string[] = [];
    const visit = (object: TraceObject) => {
      for (const [key, attribute] of Object.entries(object.geometry?.attributes ?? {})) {
        if (!/color|fill|style/i.test(key) || !attribute.array) continue;
        let hash = 0;
        for (const value of Array.from(attribute.array)) {
          hash = (Math.imul(hash, 31) + Math.round(value * 1e6)) | 0;
        }
        rows.push(`${key}:${attribute.array.length}:${hash}`);
      }
      object.children?.forEach(visit);
    };
    chart.getTraceObjects(0).forEach(visit);
    return rows;
  });
}

const cases = [
  {
    name: 'treemap',
    id: '_dev/interaction-treemap',
    xy: [395, 250],
    keys: ['ArrowRight', 'ArrowDown', 'ArrowRight'],
    label: 'Cain',
    point: 2,
  },
  {
    name: 'icicle',
    id: '_dev/interaction-icicle',
    xy: [320, 260],
    keys: ['ArrowRight', 'ArrowDown', 'ArrowRight'],
    label: 'Cain',
    point: 2,
  },
  {
    name: 'Sankey link',
    id: '_dev/sankey-drag',
    xy: [195, 294],
    keys: ['ArrowRight', 'ArrowRight', 'ArrowDown'],
    label: 'b to c',
    point: 1,
    kind: 'link',
  },
  {
    name: 'graph node',
    id: '_dev/keyboard-graph',
    xy: [0, 0],
    keys: ['ArrowRight'],
    label: 'Links in: 0, out: 2',
    point: 0,
  },
] as const;

for (const entry of cases) {
  test(`${entry.name}: the keyboard and API match pointer highlighting`, async ({ page }) => {
    await openInteraction(page, entry.id);
    await expect.poll(() => colors(page)).not.toEqual([]);
    const neutral = await colors(page);
    const [x, y] = entry.xy;
    const coords = entry.name === 'graph node' ? await toPage(page, x, y) : await at(page, x, y);
    await page.mouse.move(coords.x, coords.y);
    await expect(labels(page)).toContainText(entry.label);
    await expect.poll(() => colors(page)).not.toEqual(neutral);
    const highlighted = await colors(page);
    await page.mouse.move(0, 0);
    await expect.poll(() => colors(page)).toEqual(neutral);

    await tabIntoChart(page);
    for (const key of entry.keys) await press(page, key);
    await expect(labels(page)).toContainText(entry.label);
    await expect.poll(() => colors(page)).toEqual(highlighted);
    await page.keyboard.press('Escape');
    await expect.poll(() => colors(page)).toEqual(neutral);

    await page.evaluate(
      ({ point, kind }) => {
        const { chart } = (window as unknown as Hook).__interaction;
        chart.hover([{ curveNumber: 0, pointNumber: point, ...(kind ? { kind } : {}) }]);
      },
      { point: entry.point, kind: 'kind' in entry ? entry.kind : undefined },
    );
    await expect(labels(page)).toContainText(entry.label);
    await expect.poll(() => colors(page)).toEqual(highlighted);
    await page.evaluate(() => (window as unknown as Hook).__interaction.chart.unhover());
    await expect.poll(() => colors(page)).toEqual(neutral);
  });
}

test('chord: Down from a target-only node follows its incoming ribbon', async ({ page }) => {
  await openInteraction(page, '_dev/interaction-chord');
  await page.evaluate(async () => {
    const { chart } = (window as unknown as Hook).__interaction;
    await chart.restyle({
      'link.source': [[0]],
      'link.target': [[1]],
      'link.value': [[3]],
      'link.label': [['a to b']],
    });
  });
  await tabIntoChart(page);
  await press(page, 'ArrowRight');
  expect(await press(page, 'ArrowRight')).toMatch(/^trace 0: B, .*Down: A → B\.$/);
  expect(await press(page, 'ArrowDown')).toMatch(/^trace 0: a to b, .*Down: B\.$/);
});
