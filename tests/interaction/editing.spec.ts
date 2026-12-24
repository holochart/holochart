import { expect, test, type Page } from '@playwright/test';
import type { Chart } from '../../packages/runtime/src/chart.ts';
import { dragBetween, openInteraction, waitForEvent, type LoggedEvent } from './helpers.ts';

function configure(page: Page, config: Record<string, unknown>) {
  return page.evaluate(
    (config) =>
      (window as unknown as { __interaction: { chart: Chart } }).__interaction.chart
        .update({
          config,
        })
        .then(() => undefined),
    config,
  );
}

function relayout(page: Page, patch: Record<string, unknown>) {
  return page.evaluate(async (patch) => {
    const { chart } = (window as unknown as { __interaction: { chart: Chart } }).__interaction;
    await chart.relayout(patch);
  }, patch);
}

function figureValues(page: Page, names: readonly string[]) {
  return page.evaluate((names) => {
    const { chart } = (window as unknown as { __interaction: { chart: Chart } }).__interaction;
    return names.map((name) => chart.layout[name]);
  }, names);
}

test.beforeEach(async ({ page }) => {
  await openInteraction(page, '_dev/a11y-description');
});

test('edit the chart title in place and update the accessible figure name', async ({ page }) => {
  await configure(page, { edits: { titleText: true } });
  const target = page.getByRole('button', { name: 'Edit chart title' });
  await expect(target).toHaveCount(1);
  const box = (await target.boundingBox())!;
  await page.mouse.dblclick(box.x + box.width / 2, box.y + box.height / 2);
  const input = page.getByRole('textbox', { name: 'Edit chart title' });
  await expect(input).toBeFocused();
  await expect(input).toHaveValue('Revenue and costs, H1 2024');

  await page.evaluate(() => {
    const hook = (window as unknown as { __interaction: { chart: Chart; events: LoggedEvent[] } })
      .__interaction;
    hook.chart.on('relayout', (payload) => {
      hook.events.push({ name: 'relayout', payload });
    });
  });
  await input.fill('Quarterly revenue');
  await input.press('Enter');
  expect((await waitForEvent(page, 'relayout')).payload['title.text']).toBe('Quarterly revenue');
  await expect(page.getByRole('figure', { name: /^Quarterly revenue\./ })).toHaveCount(1);
  await expect(target).toBeFocused();
});

test('the keyboard editor can cancel and an explicit false overrides editable', async ({
  page,
}) => {
  const target = page.getByRole('button', { name: 'Edit chart title' });
  await expect(target).toHaveCount(0);
  await configure(page, { editable: true });
  await target.focus();
  await target.press('Enter');
  const input = page.getByRole('textbox', { name: 'Edit chart title' });
  await expect(input).toBeFocused();
  await input.fill('Canceled');
  await input.press('Escape');
  await expect(input).toHaveCount(0);
  await expect(target).toBeFocused();
  await expect(page.getByRole('figure', { name: /^Revenue and costs, H1 2024\./ })).toHaveCount(1);

  await configure(page, { editable: true, edits: { titleText: false } });
  await expect(target).toHaveCount(0);
});

test('edit a rotated axis title and update the axis description', async ({ page }) => {
  await configure(page, { edits: { axisTitleText: true } });
  const target = page.getByRole('button', { name: 'Edit axis title y' });
  await target.focus();
  await target.press('Enter');
  const input = page.getByRole('textbox', { name: 'Edit axis title y' });
  await expect(input).toHaveValue('k$');
  await input.fill('USD thousands');
  await input.press('Enter');
  const axes = page.getByRole('list', { name: 'Axes' });
  await expect(axes.getByRole('listitem').nth(1)).toHaveText(/^Y axis "USD thousands":/);
});

test('edit one annotation without changing its position or other annotation text', async ({
  page,
}) => {
  await page.evaluate(async () => {
    const { chart } = (window as unknown as { __interaction: { chart: Chart } }).__interaction;
    await chart.relayout({
      annotations: [
        { text: 'First', x: 0.25, y: 0.7, xref: 'paper', yref: 'paper', showarrow: false },
        { text: 'Forecast', x: 0.5, y: 0.5, xref: 'paper', yref: 'paper', showarrow: false },
      ],
    });
  });
  await configure(page, { edits: { annotationText: true } });
  const target = page.getByRole('button', { name: 'Edit annotation 2' });
  await expect(target).toHaveCount(1);
  const box = (await target.boundingBox())!;
  await page.mouse.dblclick(box.x + box.width / 2, box.y + box.height / 2);
  const input = page.getByRole('textbox', { name: 'Edit annotation 2' });
  await expect(input).toHaveValue('Forecast');
  await input.fill('Revised forecast');
  await input.press('Enter');
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          (window as unknown as { __interaction: { chart: Chart } }).__interaction.chart.layout[
            'annotations'
          ],
      ),
    )
    .toMatchObject([
      { text: 'First', x: 0.25, y: 0.7 },
      { text: 'Revised forecast', x: 0.5, y: 0.5 },
    ]);
});

test('a legend double-click edits its trace name without toggling visibility', async ({ page }) => {
  await configure(page, { edits: { legendText: true } });
  const target = page.getByRole('button', { name: 'Edit legend name Revenue' });
  await expect(target).toHaveCount(1);
  const box = (await target.boundingBox())!;
  await page.mouse.dblclick(box.x + box.width / 2, box.y + box.height / 2);
  const input = page.getByRole('textbox', { name: 'Edit legend name Revenue' });
  await expect(input).toHaveValue('Revenue');
  await input.fill('Sales');
  await input.press('Enter');
  await expect(page.getByRole('button', { name: 'Sales', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(page.getByRole('list', { name: 'Traces' }).getByRole('listitem').first()).toHaveText(
    /^Line "Sales":/,
  );
});

test('trace and shared-axis colorbar titles edit their respective figure fields', async ({
  page,
}) => {
  await page.evaluate(async () => {
    const { chart } = (window as unknown as { __interaction: { chart: Chart } }).__interaction;
    await chart.react({
      data: [
        {
          type: 'heatmap',
          z: [[1, 2]],
          colorbar: { x: 0.15, title: { text: 'Temperature' } },
        },
        { type: 'heatmap', z: [[3, 4]], coloraxis: 'coloraxis' },
      ],
      layout: { coloraxis: { colorbar: { title: { text: 'Precipitation' } } } },
      config: { edits: { colorbarTitleText: true } },
    });
  });
  for (const [key, before, after] of [
    ['trace0', 'Temperature', 'Surface temperature'],
    ['coloraxis', 'Precipitation', 'Daily rain'],
  ] as const) {
    const name = `Edit colorbar title ${key}`;
    const target = page.getByRole('button', { name });
    await target.focus();
    await target.press('Enter');
    const input = page.getByRole('textbox', { name });
    await expect(input).toHaveValue(before);
    await input.fill(after);
    await input.press('Enter');
  }
  await expect
    .poll(() =>
      page.evaluate(() => {
        const { chart } = (window as unknown as { __interaction: { chart: Chart } }).__interaction;
        return [chart.data[0], chart.layout['coloraxis']];
      }),
    )
    .toMatchObject([
      { colorbar: { title: { text: 'Surface temperature' } } },
      { colorbar: { title: { text: 'Daily rain' } } },
    ]);
});

test('move the legend with a pointer drag and keyboard nudges', async ({ page }) => {
  await relayout(page, {
    'legend.x': 0.1,
    'legend.y': 0.8,
    'legend.xref': 'container',
    'legend.yref': 'container',
    'legend.xanchor': 'left',
    'legend.yanchor': 'top',
  });
  await configure(page, { edits: { legendPosition: true } });
  const target = page.getByRole('button', { name: 'Move legend', exact: true });
  await expect(target).toHaveCount(1);
  const { x, y, width, height } = (await target.boundingBox())!;
  const from = { x: x + width / 2, y: y + height / 2 };
  await dragBetween(page, from, { x: from.x + 64, y: from.y + 40 });
  await expect
    .poll(async () => {
      const [legend] = (await figureValues(page, ['legend'])) as { x: number; y: number }[];
      return [Number(legend?.x.toFixed(3)), Number(legend?.y.toFixed(3))];
    })
    .toEqual([0.2, 0.7]);
  await target.focus();
  await target.press('Shift+ArrowLeft');
  await target.press('Shift+ArrowUp');
  await expect
    .poll(async () => {
      const [legend] = (await figureValues(page, ['legend'])) as { x: number; y: number }[];
      return [Number(legend?.x.toFixed(3)), Number(legend?.y.toFixed(3))];
    })
    .toEqual([0.184, 0.725]);
});

test('a legend with automatic anchors lands where it is dropped', async ({ page }) => {
  await relayout(page, {
    'legend.x': 0.05,
    'legend.y': 0.95,
    'legend.xanchor': 'auto',
    'legend.yanchor': 'auto',
  });
  await configure(page, { edits: { legendPosition: true } });
  const target = page.getByRole('button', { name: 'Move legend', exact: true });
  await expect(target).toHaveCount(1);
  const before = (await target.boundingBox())!;
  const from = { x: before.x + before.width / 2, y: before.y + before.height / 2 };
  // From the top left third of the plot area to its bottom third.
  await dragBetween(page, from, { x: from.x + 20, y: from.y + 170 });
  await expect
    .poll(async () => {
      const after = (await target.boundingBox())!;
      return [Math.round(after.x - before.x), Math.round(after.y - before.y)];
    })
    .toEqual([20, 170]);
});

test('drag a shared colorbar and move it with the arrow keys', async ({ page }) => {
  await page.evaluate(async () => {
    const { chart } = (window as unknown as { __interaction: { chart: Chart } }).__interaction;
    await chart.react({
      data: [{ type: 'heatmap', z: [[1, 2]], coloraxis: 'coloraxis' }],
      layout: {
        coloraxis: {
          colorbar: { x: 0.7, y: 0.6, xref: 'container', yref: 'container', len: 0.45 },
        },
      },
      config: { edits: { colorbarPosition: true } },
    });
  });
  const target = page.getByRole('button', { name: 'Move colorbar coloraxis' });
  await expect(target).toHaveCount(1);
  const { x, y, width, height } = (await target.boundingBox())!;
  const from = { x: x + width / 2, y: y + height / 2 };
  await dragBetween(page, from, { x: from.x - 64, y: from.y + 40 });
  const position = async () => {
    const [axis] = (await figureValues(page, ['coloraxis'])) as {
      colorbar: { x: number; y: number };
    }[];
    return [Number(axis?.colorbar.x.toFixed(3)), Number(axis?.colorbar.y.toFixed(3))];
  };
  await expect.poll(position).toEqual([0.6, 0.5]);
  await target.focus();
  await target.press('Shift+ArrowRight');
  await expect.poll(position).toEqual([0.616, 0.5]);
});

test('move annotation anchors and tails and resize shapes with the keyboard', async ({ page }) => {
  await relayout(page, {
    annotations: [
      {
        text: 'Measure',
        x: 0.45,
        y: 0.5,
        xref: 'paper',
        yref: 'paper',
        showarrow: true,
        ax: 25,
        ay: -30,
      },
    ],
    shapes: [{ type: 'rect', x0: 0.25, x1: 0.55, y0: 0.2, y1: 0.65, xref: 'paper', yref: 'paper' }],
  });
  await configure(page, {
    edits: { annotationPosition: true, annotationTail: true, shapePosition: true },
  });
  await page
    .getByRole('button', { name: 'Move annotation 1', exact: true })
    .press('Shift+ArrowRight');
  await page.getByRole('button', { name: 'Move annotation arrow tail 1' }).press('Shift+ArrowDown');
  await page
    .getByRole('button', { name: 'Resize shape from bottom right 1' })
    .press('Shift+ArrowRight');
  await page.getByRole('button', { name: 'Move shape 1', exact: true }).press('Shift+ArrowUp');
  await expect
    .poll(async () => {
      const [notes, shapes] = (await figureValues(page, ['annotations', 'shapes'])) as [
        { x: number; y: number; ax: number; ay: number }[],
        { x0: number; x1: number; y0: number; y1: number }[],
      ];
      return [
        notes[0]!.x > 0.45,
        notes[0]!.ax,
        notes[0]!.ay,
        shapes[0]!.x0,
        shapes[0]!.x1 > 0.55,
        shapes[0]!.y0 > 0.2,
        shapes[0]!.y1 > 0.65,
      ];
    })
    .toEqual([true, 25, -20, 0.25, true, true, true]);
});
