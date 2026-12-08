import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { test, type Page } from '@playwright/test';
import { TEST_CONTAINER_ID } from '../../../apps/sandbox/src/test-protocol.ts';
import { listExampleIds } from '../../../tests/visual/examples.ts';
import { openExample } from '../../../tests/visual/harness.ts';
import { EXAMPLES_DIR, PUBLIC_DIR, isInternalExample } from './manifest.ts';

/**
 * The gallery as figure JSON (backlogv3 V3-AG7, first step): open every example as the gallery
 * spec does, and write each chart it draws as `chartToJSON(chart)` with its `describe()` output to
 * `apps/docs/public/gallery/figures/<id>.json` (gitignored build output).
 *
 * Feeds the core profile of the figure JSON Schema (`tools/schema-gen/src/core-profile-gen.ts`),
 * the schema's tests, and later the example search of the MCP server.
 *
 *   pnpm exec playwright test -c tools/gallery-gen/playwright.figures.config.ts
 *
 * With `FIGURES_RESUME=1`, examples that already have a file are skipped (finish a run that was
 * interrupted).
 */
export const FIGURES_DIR = path.join(PUBLIC_DIR, 'gallery/figures');

const resume = process.env['FIGURES_RESUME'] === '1';
const exampleIds = listExampleIds(EXAMPLES_DIR).filter(
  (id) => !isInternalExample(id) && !(resume && existsSync(path.join(FIGURES_DIR, `${id}.json`))),
);

export interface CapturedChart {
  /** `chartToJSON(chart)`: JSON-safe, typed arrays as `{ dtype, bdata }` specs. */
  readonly figure: Record<string, unknown>;
  /** Warnings `chartToJSON` reported (style functions it evaluated or dropped). */
  readonly warnings: readonly string[];
  readonly description?: {
    readonly label: string;
    readonly summary: string;
    readonly overview: string;
    readonly traces: readonly string[];
  };
}

/** Every chart inside the example container, through the runtime module the example loaded. */
function captureCharts(page: Page): Promise<CapturedChart[]> {
  return page.evaluate(async (containerId) => {
    const url = performance
      .getEntriesByType('resource')
      .map((e) => e.name)
      .find((name) => /\/packages\/runtime\/src\/index\.ts(\?|$)/.test(name));
    if (!url) return [];
    type Chart = {
      describe(): Promise<
        { label: string; summary: string; overview: string; traces: string[] } | undefined
      >;
    };
    type Runtime = {
      getChart(el: HTMLElement): Chart | undefined;
      chartToJSON(
        chart: Chart,
        options: { onWarning(w: { path: string; message: string }): void },
      ): unknown;
    };
    const runtime = (await import(/* @vite-ignore */ url)) as Runtime;
    const root = document.getElementById(containerId);
    if (!root) return [];
    const out: CapturedChart[] = [];
    const seen = new Set<Chart>();
    for (const el of [root, ...root.querySelectorAll<HTMLElement>('*')]) {
      const chart = runtime.getChart(el);
      if (!chart || seen.has(chart)) continue;
      seen.add(chart);
      const warnings: string[] = [];
      const figure = runtime.chartToJSON(chart, {
        onWarning: (w) => warnings.push(`${w.path}: ${w.message}`),
      }) as Record<string, unknown>;
      const d = await chart.describe();
      out.push({
        figure,
        warnings,
        ...(d
          ? {
              description: {
                label: d.label,
                summary: d.summary,
                overview: d.overview,
                traces: [...d.traces],
              },
            }
          : {}),
      });
    }
    return out;
  }, TEST_CONTAINER_ID);
}

for (const id of exampleIds) {
  test(id, async ({ page }) => {
    await openExample(page, id);
    const charts = await captureCharts(page);
    const file = path.join(FIGURES_DIR, `${id}.json`);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, `${JSON.stringify({ id, charts })}\n`);
  });
}
