import { expect, test } from '@playwright/test';

test('the Parquet example queries in DuckDB-Wasm and renders the Arrow result', async ({
  page,
}) => {
  // DuckDB downloads its signed Parquet extension on first use. The data and SQL stay in the tab.
  await page.route('**/*', (route) => {
    const { hostname, protocol } = new URL(route.request().url());
    return protocol === 'blob:' || hostname === '127.0.0.1' || hostname === 'extensions.duckdb.org'
      ? route.continue()
      : route.abort();
  });
  await page.goto('/?example=scatter/parquet-duckdb&size=meta');
  await expect(page.locator('.stage canvas')).toBeVisible({ timeout: 40_000 });
  await expect(page.locator('.stage .error')).toHaveCount(0);
  await page.getByTitle('Example', { exact: true }).selectOption('');
  await expect(page.locator('.stage canvas')).toHaveCount(0);
});
