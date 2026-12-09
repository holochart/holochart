import { expect, test } from '@playwright/test';

test.use({ javaScriptEnabled: false });
test.skip(
  process.env['DOCS_RENDER_SERVER'] !== 'preview',
  'Static HTML is generated only by the VitePress production build.',
);

test('docs with JavaScript disabled retain both gallery and docs-only posters', async ({
  page,
}) => {
  const ids = ['line/gaps', 'scatter/parquet-duckdb'];
  await page.goto('fundamentals/data-formats');
  for (const [index, id] of ids.entries()) {
    const example = page.locator(`figure[data-example-id="${id}"]`);
    const poster = example.locator('img[data-holochart-poster]');
    await expect(poster).toBeVisible();
    await expect(poster).toHaveAttribute(
      'src',
      new RegExp(`/gallery/${index === 0 ? 'thumbs' : 'posters'}/${id}\\.webp$`),
    );
    await expect(poster).toHaveAttribute('alt', /\w/);
    expect(await poster.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
    await expect(example.getByText('Loading example…')).toHaveCount(0);
  }
});
