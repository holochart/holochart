/// <reference types="vite/client" />
import * as duckdb from '@duckdb/duckdb-wasm';
import workerUrl from '@duckdb/duckdb-wasm/dist/duckdb-browser-mvp.worker.js?url';
import { createChart } from '@mk7s/holochart';
import { unpackDuckdbEngine } from '../_lib/duckdb-engine.ts';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

declare const __HOLOCHART_DOCS_PARQUET_ENGINE__: string | undefined;

export const meta: ExampleMeta = {
  title: 'Scatter: Parquet through DuckDB-Wasm',
  description: 'Query a Parquet file in a browser worker and chart the Arrow result directly.',
  tags: ['scatter', 'density', 'parquet', 'no-visual-test'],
};

export function run(el: HTMLElement): ExampleHandle {
  const worker = new Worker(workerUrl);
  const db = new duckdb.AsyncDuckDB(new duckdb.VoidLogger(), worker);
  const abort = new AbortController();
  let chart: ReturnType<typeof createChart> | undefined;
  let moduleUrl: string | undefined;
  let terminated = false;
  async function closeDB() {
    if (terminated) return;
    terminated = true;
    try {
      await db.terminate();
    } finally {
      if (moduleUrl) URL.revokeObjectURL(moduleUrl);
    }
  }

  const ready = (async () => {
    try {
      const engine =
        typeof __HOLOCHART_DOCS_PARQUET_ENGINE__ === 'string'
          ? (moduleUrl = await unpackDuckdbEngine(__HOLOCHART_DOCS_PARQUET_ENGINE__, abort.signal))
          : (await import('@duckdb/duckdb-wasm/dist/duckdb-mvp.wasm?url')).default;
      if (abort.signal.aborted) return;
      await db.instantiate(engine);
      if (abort.signal.aborted) return;
      // A reproducible local fixture generated in DuckDB. For your own file, replace COPY with
      // db.registerFileBuffer('points.parquet', new Uint8Array(await response.arrayBuffer())).
      const conn = await db.connect();
      if (abort.signal.aborted) return;
      if (typeof __HOLOCHART_DOCS_PARQUET_ENGINE__ === 'string') {
        const engineUrl = new URL(__HOLOCHART_DOCS_PARQUET_ENGINE__, el.ownerDocument.baseURI);
        const extensions = new URL('.', engineUrl).href.replace(/\/$/, '').replaceAll("'", "''");
        await conn.query(`SET custom_extension_repository = '${extensions}'`);
      }
      if (abort.signal.aborted) return;
      await conn.query(`
        COPY (
          SELECT 4 * sin(i * 0.03) + sin(i * 2.8) AS x,
                 2 * cos(i * 0.03) + cos(i * 3.2) AS y
          FROM range(16000) AS t(i)
        ) TO 'points.parquet' (FORMAT PARQUET)
      `);
      if (abort.signal.aborted) return;
      const points = await conn.query(`SELECT x, y FROM read_parquet('points.parquet')`);
      if (abort.signal.aborted) return;
      await conn.close();
      if (abort.signal.aborted) return;
      chart = createChart(el, {
        datasets: { points },
        data: [
          {
            type: 'scatter',
            dataset: 'points',
            x: '@x',
            y: '@y',
            mode: 'markers',
            marker: { aggregate: 'density', colorscale: 'Viridis' },
          },
        ],
        layout: { title: { text: '16,000 Parquet points' } },
        config: { responsive: true, scrollZoom: true },
      });
    } catch (error) {
      if (!abort.signal.aborted) throw error;
    } finally {
      await closeDB();
    }
    await chart?.ready;
  })();
  return {
    ready,
    get renderer() {
      return chart?.three.renderer;
    },
    dispose() {
      abort.abort();
      // Let in-flight worker requests settle before terminating. DuckDB's terminate does not
      // reject outstanding RPCs, so closing the worker here would leave `ready` pending forever.
      chart?.destroy();
    },
  };
}
