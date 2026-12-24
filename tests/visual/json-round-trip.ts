import type { Page } from '@playwright/test';
import { TEST_CONTAINER_ID } from '../../apps/sandbox/src/test-protocol.ts';

/** What saving the charts of an example as JSON and loading them back showed. */
export interface RoundTripResult {
  /** Charts found in the example. */
  readonly charts: number;
  /** Values JSON cannot hold, by path (functions, mostly): such a chart is not compared. */
  readonly unserializable: readonly string[];
  /** The first difference of each chart that did not survive. */
  readonly problems: readonly string[];
}

/**
 * Saves every chart of the open example with `chartToJSON`, loads the text back with
 * `figureFromJSON`, and compares the two figures after defaults: `fullData`, `fullLayout`,
 * `fullConfig`, frames and datasets have to be equal, which is what the chart is drawn from. The
 * loaded figure also has to save to the same text again.
 *
 * Differences JSON always makes are not problems: a typed array may come back as another list
 * with the same numbers, a `Date` comes back as its ISO string, and a gap (`NaN`, `undefined`) as
 * `null`.
 */
export function jsonRoundTrip(page: Page): Promise<RoundTripResult> {
  return page.evaluate(async (containerId) => {
    type Registry = { core: unknown };
    type Chart = {
      data: unknown;
      layout: unknown;
      config: unknown;
      frames: unknown;
      datasets: unknown;
      registry: Registry;
    };
    type Figure = Record<string, unknown>;
    type Warning = { path: string; message: string };
    type Runtime = {
      getChart(el: Element): Chart | undefined;
      chartToJSON(chart: unknown, options: { onWarning(w: Warning): void }): unknown;
      figureFromJSON(json: string): Figure;
    };
    type Core = {
      supplyDefaults(
        figure: Figure,
        registry: unknown,
        options: { validate: boolean },
      ): Record<'fullData' | 'fullLayout' | 'fullConfig', unknown>;
    };

    // The modules the example itself loaded: another copy would not know its charts.
    const load = async <T>(name: string): Promise<T | undefined> => {
      const url = performance
        .getEntriesByType('resource')
        .map((e) => e.name)
        .find((u) => new RegExp(`/packages/${name}/src/index\\.ts(\\?|$)`).test(u));
      return url === undefined ? undefined : ((await import(/* @vite-ignore */ url)) as T);
    };
    const runtime = await load<Runtime>('runtime');
    const core = await load<Core>('core');
    const root = document.getElementById(containerId);
    if (!runtime || !core || !root) return { charts: 0, unserializable: [], problems: [] };

    const isGap = (v: unknown): boolean =>
      v === null || v === undefined || (typeof v === 'number' && Number.isNaN(v));
    const isList = (v: unknown): v is ArrayLike<unknown> =>
      Array.isArray(v) || (ArrayBuffer.isView(v) && !(v instanceof DataView));
    const show = (v: unknown): string =>
      isList(v) ? `a list of ${v.length}` : (JSON.stringify(v)?.slice(0, 80) ?? String(v));

    /** The first difference between two values, or `undefined`. */
    const differ = (a: unknown, b: unknown, path: string): string | undefined => {
      const x = a instanceof Date ? (Number.isNaN(+a) ? null : a.toISOString()) : a;
      if (Object.is(x, b) || (isGap(x) && isGap(b)) || x === b) return undefined;
      if (isList(x) && isList(b)) {
        if (x.length !== b.length) return `${path}: ${x.length} items became ${b.length}`;
        for (let i = 0; i < x.length; i++) {
          if (x[i] === b[i]) continue; // Most of millions of points: no path to build.
          const found = differ(x[i], b[i], `${path}[${i}]`);
          if (found) return found;
        }
        return undefined;
      }
      if (typeof x === 'object' && typeof b === 'object' && x && b && !isList(x) && !isList(b)) {
        const [p, q] = [x as Figure, b as Figure];
        for (const key of new Set([...Object.keys(p), ...Object.keys(q)])) {
          // `_…` is the defaults step's own bookkeeping: the input itself, the trace module.
          if (key.startsWith('_')) continue;
          const found = differ(p[key], q[key], path ? `${path}.${key}` : key);
          if (found) return found;
        }
        return undefined;
      }
      return `${path}: ${show(x)} became ${show(b)}`;
    };

    const charts = new Set<Chart>();
    for (const el of [root, ...root.querySelectorAll('*')]) {
      const chart = runtime.getChart(el);
      if (chart) charts.add(chart);
    }
    const unserializable: string[] = [];
    const problems: string[] = [];
    for (const chart of charts) {
      const lost: string[] = [];
      const save = (source: unknown): string =>
        JSON.stringify(
          runtime.chartToJSON(source, { onWarning: (w) => lost.push(`${w.path}: ${w.message}`) }),
        );
      const text = save(chart);
      if (lost.length > 0) {
        unserializable.push(...lost);
        continue;
      }
      const { registry, data, layout, config, frames, datasets } = chart;
      const before: Figure = { data, layout, config, frames, datasets };
      const after = runtime.figureFromJSON(text);
      const full = (figure: Figure): Figure => ({
        ...core.supplyDefaults(figure, registry.core, { validate: false }),
        frames: figure['frames'],
        datasets: figure['datasets'],
      });
      const problem =
        differ(full(before), full(after), '') ??
        (save({ ...after, registry }) === text ? undefined : 'saved again, the text differs');
      if (problem) problems.push(problem);
    }
    return { charts: charts.size, unserializable, problems };
  }, TEST_CONTAINER_ID);
}
